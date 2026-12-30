import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

import { ApiBaseUrl, normalizeApiBaseUrl } from "../api/api-base-url.ts";
import {
  AuthFailure,
  DecodeFailedReasonSchema,
  ExpiredCodeReasonSchema,
  ForbiddenReasonSchema,
  InvalidCodeReasonSchema,
  NetworkReasonSchema,
  RateLimitedReasonSchema,
  RejectedReasonSchema,
  TooManyAttemptsReasonSchema,
  UnauthorizedReasonSchema,
} from "./auth-failure.ts";
import type { AuthFailureReason } from "./auth-failure.ts";
import { TokenStore } from "./token-store.ts";

export interface AuthCredentials {
  readonly email: string;
  readonly password: Redacted.Redacted;
}

export interface SignUpCredentials extends AuthCredentials {
  readonly name: string;
}

export interface CodeSignInInput {
  readonly code: string;
  readonly email: string;
}

export interface CodeSignInResult {
  readonly needsName: boolean;
  readonly passwordRemoved: boolean;
}

export interface SessionUser {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string;
}

export interface AuthClientService {
  readonly baseUrl: string;
  readonly getSessionUser: Effect.Effect<
    Option.Option<SessionUser>,
    AuthFailure
  >;
  readonly requestCode: (input: {
    readonly email: string;
  }) => Effect.Effect<void, AuthFailure>;
  readonly requestPasswordReset: (
    email: string
  ) => Effect.Effect<void, AuthFailure>;
  readonly resetPassword: (input: {
    readonly newPassword: string;
    readonly token: string;
  }) => Effect.Effect<void, AuthFailure>;
  readonly sendVerificationEmail: (
    email: string
  ) => Effect.Effect<void, AuthFailure>;
  readonly setName: (input: {
    readonly name: string;
  }) => Effect.Effect<void, AuthFailure>;
  readonly signIn: (input: AuthCredentials) => Effect.Effect<void, AuthFailure>;
  readonly signInWithCode: (
    input: CodeSignInInput
  ) => Effect.Effect<CodeSignInResult, AuthFailure>;
  readonly signOut: Effect.Effect<void>;
  readonly signUp: (
    input: SignUpCredentials
  ) => Effect.Effect<void, AuthFailure>;
  readonly verifyEmail: (token: string) => Effect.Effect<void, AuthFailure>;
}

const AuthBodySchema = Schema.Struct({
  passwordRemoved: Schema.optional(Schema.Boolean),
  token: Schema.String,
  user: Schema.Struct({
    email: Schema.String,
    id: Schema.String,
    name: Schema.String,
  }),
});

const SessionResponseSchema = Schema.Struct({
  body: Schema.NullOr(
    Schema.Struct({
      session: Schema.Struct({
        id: Schema.String,
      }),
      user: Schema.NullOr(
        Schema.Struct({
          email: Schema.String,
          emailVerified: Schema.Boolean,
          name: Schema.String,
        })
      ),
    })
  ),
  headers: Schema.Record(Schema.String, Schema.UndefinedOr(Schema.String)),
  status: Schema.Finite,
});

const ErrorBodySchema = Schema.Struct({
  body: Schema.Struct({
    code: Schema.optional(Schema.String),
    message: Schema.optional(Schema.String),
  }),
  headers: Schema.Record(Schema.String, Schema.UndefinedOr(Schema.String)),
  status: Schema.Finite,
});

const AuthResponseSchema = Schema.Struct({
  body: AuthBodySchema,
  headers: Schema.Record(Schema.String, Schema.UndefinedOr(Schema.String)),
  status: Schema.Finite,
});

const toAuthFailureReason = (
  error: HttpClientError.HttpClientError
): AuthFailureReason => {
  const status = error.response?.status;

  if (status === 429) {
    return RateLimitedReasonSchema.make({
      message: "Too many attempts. Try again later.",
    });
  }

  if (status === 401) {
    return UnauthorizedReasonSchema.make({
      message:
        "That email and password don't match. Try again or reset your password.",
    });
  }

  if (status === 403) {
    return ForbiddenReasonSchema.make({ rules: [] });
  }

  if (status === 400) {
    return RejectedReasonSchema.make({
      message: "Use a valid email and a password of at least 8 characters.",
    });
  }

  if (status === 422) {
    return RejectedReasonSchema.make({
      message: "That email already has an account. Sign in instead.",
    });
  }

  return NetworkReasonSchema.make({ cause: error });
};

const toCodeFailureReason = (
  status: number,
  code: string | undefined,
  kind: "request" | "sign-in"
): AuthFailureReason => {
  if (status >= 500) {
    return NetworkReasonSchema.make({ cause: status });
  }

  if (code === "OTP_EXPIRED") {
    return ExpiredCodeReasonSchema.make({
      message: "That code has expired. Ask for a new code.",
    });
  }

  if (code === "TOO_MANY_ATTEMPTS") {
    return TooManyAttemptsReasonSchema.make({
      message: "Too many wrong tries. Ask for a new code.",
    });
  }

  if (status === 403) {
    return NetworkReasonSchema.make({ cause: status });
  }

  if (code === "INVALID_OTP" || (kind === "sign-in" && status === 400)) {
    return InvalidCodeReasonSchema.make({
      message: "That code is not right. Check the code and try again.",
    });
  }

  if (status === 429) {
    return RateLimitedReasonSchema.make({
      message:
        kind === "request"
          ? "Too many codes requested. Wait a minute and try again."
          : "Too many tries. Wait a minute and try again.",
    });
  }

  if (kind === "request") {
    return RejectedReasonSchema.make({
      message: "Use a valid email address.",
    });
  }

  return RejectedReasonSchema.make({
    message: "That code is not right. Check the code and try again.",
  });
};

const toSetNameFailureReason = (
  error: HttpClientError.HttpClientError
): AuthFailureReason => {
  const status = error.response?.status;

  if (status === 401) {
    return UnauthorizedReasonSchema.make({
      message: "Your session has expired. Sign in again.",
    });
  }

  if (status === 400 || status === 422) {
    return RejectedReasonSchema.make({
      message: "Enter your name and try again.",
    });
  }

  return toAuthFailureReason(error);
};

export class AuthClient extends Context.Service<
  AuthClient,
  AuthClientService
>()("shared/AuthClient") {
  static readonly layer = Layer.effect(
    AuthClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      const client = yield* HttpClient.HttpClient;
      const httpClient = HttpClient.filterStatusOk(client);

      const baseUrl = normalizeApiBaseUrl(yield* ApiBaseUrl);

      const authenticate = Effect.fn("shared/AuthClient.authenticate")(
        function* authenticateWithPath(
          path: string,
          payload: Readonly<Record<string, string>>
        ) {
          const response = yield* httpClient
            .execute(
              HttpClientRequest.post(`${baseUrl}/api/auth${path}`).pipe(
                HttpClientRequest.bodyJsonUnsafe(payload)
              )
            )
            .pipe(
              Effect.mapError(
                (error) =>
                  new AuthFailure({
                    cause: error,
                    reason: toAuthFailureReason(error),
                  })
              )
            );

          const { body } = yield* HttpClientResponse.schemaJson(
            AuthResponseSchema
          )(response).pipe(
            Effect.mapError(
              (error) =>
                new AuthFailure({
                  cause: error,
                  reason: DecodeFailedReasonSchema.make({ cause: error }),
                })
            )
          );

          yield* tokenStore.set(Option.some(Redacted.make(body.token)));
        }
      );

      const call = Effect.fn("shared/AuthClient.call")(function* callWithPath(
        path: string,
        body: Readonly<Record<string, string>>,
        bearer?: string
      ) {
        const base = HttpClientRequest.post(`${baseUrl}/api/auth${path}`).pipe(
          HttpClientRequest.bodyJsonUnsafe(body)
        );

        const request =
          bearer === undefined
            ? base
            : HttpClientRequest.setHeader(
                base,
                "authorization",
                `Bearer ${bearer}`
              );

        yield* httpClient.execute(request).pipe(
          Effect.mapError(
            (error) =>
              new AuthFailure({
                cause: error,
                reason: toAuthFailureReason(error),
              })
          )
        );
      });

      const executeCode = Effect.fn("shared/AuthClient.executeCode")(
        function* executeCodeRequest(
          request: HttpClientRequest.HttpClientRequest,
          kind: "request" | "sign-in"
        ) {
          const response = yield* client.execute(request).pipe(
            Effect.mapError(
              (error) =>
                new AuthFailure({
                  cause: error,
                  reason: toAuthFailureReason(error),
                })
            )
          );

          if (response.status < 200 || response.status >= 300) {
            const parsed = yield* HttpClientResponse.schemaJson(
              ErrorBodySchema
            )(response).pipe(Effect.option);

            const errorBody = Option.getOrUndefined(parsed)?.body;

            return yield* new AuthFailure({
              cause: errorBody ?? response.status,
              reason: toCodeFailureReason(
                response.status,
                errorBody?.code,
                kind
              ),
            });
          }

          return response;
        }
      );

      const signInWithCode = Effect.fn("shared/AuthClient.signInWithCode")(
        function* signInWithCodeEffect(input: CodeSignInInput) {
          const response = yield* executeCode(
            HttpClientRequest.post(
              `${baseUrl}/api/auth/sign-in/email-otp`
            ).pipe(
              HttpClientRequest.bodyJsonUnsafe({
                email: Str.trim(input.email),
                otp: Str.trim(input.code),
              })
            ),
            "sign-in"
          );

          const { body } = yield* HttpClientResponse.schemaJson(
            AuthResponseSchema
          )(response).pipe(
            Effect.mapError(
              (error) =>
                new AuthFailure({
                  cause: error,
                  reason: DecodeFailedReasonSchema.make({ cause: error }),
                })
            )
          );

          yield* tokenStore.set(Option.some(Redacted.make(body.token)));

          return {
            needsName: Str.trim(body.user.name).length === 0,
            passwordRemoved: body.passwordRemoved ?? false,
          };
        }
      );

      const bearerToken = Effect.fn("shared/AuthClient.bearerToken")(
        function* getBearer() {
          const token = yield* tokenStore.get;

          return Option.isSome(token) ? Redacted.value(token.value) : undefined;
        }
      );

      const setName = Effect.fn("shared/AuthClient.setName")(
        function* setNameEffect(input: { readonly name: string }) {
          if (Str.trim(input.name).length === 0) {
            return yield* new AuthFailure({
              cause: "blank name",
              reason: RejectedReasonSchema.make({
                message: "Enter your name and try again.",
              }),
            });
          }

          const bearer = yield* bearerToken();

          if (bearer === undefined) {
            return yield* new AuthFailure({
              cause: "missing bearer token",
              reason: UnauthorizedReasonSchema.make({
                message: "Your session has expired. Sign in again.",
              }),
            });
          }

          yield* httpClient
            .execute(
              HttpClientRequest.post(`${baseUrl}/api/auth/update-user`).pipe(
                HttpClientRequest.bodyJsonUnsafe({
                  name: Str.trim(input.name),
                }),
                HttpClientRequest.setHeader("authorization", `Bearer ${bearer}`)
              )
            )
            .pipe(
              Effect.mapError(
                (error) =>
                  new AuthFailure({
                    cause: error,
                    reason: toSetNameFailureReason(error),
                  })
              )
            );

          return yield* Effect.void;
        }
      );

      return AuthClient.of({
        baseUrl,
        getSessionUser: Effect.gen(function* getSessionUser() {
          const bearer = yield* bearerToken();

          if (bearer === undefined) {
            return Option.none<SessionUser>();
          }

          const response = yield* httpClient
            .execute(
              HttpClientRequest.get(`${baseUrl}/api/auth/get-session`).pipe(
                HttpClientRequest.setHeader("authorization", `Bearer ${bearer}`)
              )
            )
            .pipe(
              Effect.mapError(
                (error) =>
                  new AuthFailure({
                    cause: error,
                    reason: toAuthFailureReason(error),
                  })
              )
            );

          const { body: session } = yield* HttpClientResponse.schemaJson(
            SessionResponseSchema
          )(response).pipe(
            Effect.mapError(
              (error) =>
                new AuthFailure({
                  cause: error,
                  reason: DecodeFailedReasonSchema.make({ cause: error }),
                })
            )
          );

          return session?.user === null || session === null
            ? Option.none<SessionUser>()
            : Option.some<SessionUser>({
                email: session.user.email,
                emailVerified: session.user.emailVerified,
                name: session.user.name,
              });
        }).pipe(Effect.withSpan("shared/AuthClient.getSessionUser")),
        requestCode: (input) =>
          executeCode(
            HttpClientRequest.post(
              `${baseUrl}/api/auth/email-otp/send-verification-otp`
            ).pipe(
              HttpClientRequest.bodyJsonUnsafe({
                email: Str.trim(input.email),
                type: "sign-in",
              })
            ),
            "request"
          ).pipe(Effect.asVoid),
        requestPasswordReset: (email) =>
          call("/request-password-reset", { email }),
        resetPassword: (input) =>
          call("/reset-password", input).pipe(
            Effect.ensuring(tokenStore.set(Option.none()))
          ),
        sendVerificationEmail: (email) =>
          call("/send-verification-email", { email }),
        setName,
        signIn: (input) =>
          authenticate("/sign-in/email", {
            email: input.email,
            password: Redacted.value(input.password),
          }),
        signInWithCode,
        signOut: Effect.gen(function* signOut() {
          const bearer = yield* bearerToken();

          yield* call("/sign-out", {}, bearer).pipe(
            Effect.ignore,
            Effect.ensuring(
              Effect.gen(function* clearStored() {
                yield* tokenStore.set(Option.none());
                yield* tokenStore.setTenant(Option.none());
              })
            )
          );
        }).pipe(Effect.withSpan("shared/AuthClient.signOut")),
        signUp: (input) =>
          authenticate("/sign-up/email", {
            email: input.email,
            name: Str.trim(input.name),
            password: Redacted.value(input.password),
          }),
        verifyEmail: Effect.fn("shared/AuthClient.verifyEmail")(
          function* verifyEmail(token: string) {
            yield* httpClient
              .execute(
                HttpClientRequest.get(
                  `${baseUrl}/api/auth/verify-email?token=${encodeURIComponent(token)}`
                )
              )
              .pipe(
                Effect.mapError(
                  (error) =>
                    new AuthFailure({
                      cause: error,
                      reason: toAuthFailureReason(error),
                    })
                )
              );
          }
        ),
      });
    })
  );

  static layerTest(
    email = "test@example.com",
    emailVerified = true,
    passwordRemoved = false
  ) {
    return Layer.effect(
      AuthClient,
      Effect.gen(function* buildTest() {
        const tokenStore = yield* TokenStore;

        const authenticate = (input: AuthCredentials) =>
          tokenStore.set(
            Option.some(Redacted.make(`test-token-${input.email}`))
          );

        return AuthClient.of({
          baseUrl: "test://api",
          getSessionUser: Effect.gen(function* getSessionUser() {
            const token = yield* tokenStore.get;

            return Option.match(token, {
              onNone: () => Option.none<SessionUser>(),
              onSome: () =>
                Option.some<SessionUser>({
                  email,
                  emailVerified,
                  name: "Test User",
                }),
            });
          }).pipe(Effect.withSpan("testGetSessionUser")),
          requestCode: () => Effect.void,
          requestPasswordReset: () => Effect.void,
          resetPassword: () => Effect.void,
          sendVerificationEmail: () => Effect.void,
          setName: () => Effect.void,
          signIn: authenticate,
          signInWithCode: (input) =>
            tokenStore
              .set(Option.some(Redacted.make(`test-token-${input.email}`)))
              .pipe(Effect.as({ needsName: false, passwordRemoved })),
          signOut: Effect.gen(function* clearTestStored() {
            yield* tokenStore.set(Option.none());
            yield* tokenStore.setTenant(Option.none());
          }),
          signUp: authenticate,
          verifyEmail: () => Effect.void,
        });
      })
    );
  }
}
