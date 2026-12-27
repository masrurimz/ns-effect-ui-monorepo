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
  ForbiddenReasonSchema,
  NetworkReasonSchema,
  RateLimitedReasonSchema,
  RejectedReasonSchema,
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

export interface SessionUser {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string;
}

export interface AuthClientService {
  readonly baseUrl: string;
  readonly getSessionUser: () => Effect.Effect<
    Option.Option<SessionUser>,
    AuthFailure
  >;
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
  readonly signIn: (input: AuthCredentials) => Effect.Effect<void, AuthFailure>;
  readonly signOut: () => Effect.Effect<void>;
  readonly signUp: (
    input: SignUpCredentials
  ) => Effect.Effect<void, AuthFailure>;
  readonly verifyEmail: (token: string) => Effect.Effect<void, AuthFailure>;
}

const AuthBodySchema = Schema.Struct({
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

export class AuthClient extends Context.Service<
  AuthClient,
  AuthClientService
>()("shared/AuthClient") {
  static readonly layer = Layer.effect(
    AuthClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      const httpClient = HttpClient.filterStatusOk(
        yield* HttpClient.HttpClient
      );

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

      const bearerToken = Effect.fn("shared/AuthClient.bearerToken")(
        function* getBearer() {
          const token = yield* tokenStore.get;

          return Option.isSome(token) ? Redacted.value(token.value) : undefined;
        }
      );

      return AuthClient.of({
        baseUrl,
        getSessionUser: Effect.fn("shared/AuthClient.getSessionUser")(
          function* getSessionUser() {
            const bearer = yield* bearerToken();

            if (bearer === undefined) {
              return Option.none<SessionUser>();
            }

            const response = yield* httpClient
              .execute(
                HttpClientRequest.get(`${baseUrl}/api/auth/get-session`).pipe(
                  HttpClientRequest.setHeader(
                    "authorization",
                    `Bearer ${bearer}`
                  )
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
          }
        ),
        requestPasswordReset: (email) =>
          call("/request-password-reset", { email }),
        resetPassword: (input) =>
          call("/reset-password", input).pipe(
            Effect.ensuring(tokenStore.set(Option.none()))
          ),
        sendVerificationEmail: (email) =>
          call("/send-verification-email", { email }),
        signIn: (input) =>
          authenticate("/sign-in/email", {
            email: input.email,
            password: Redacted.value(input.password),
          }),
        signOut: Effect.fn("shared/AuthClient.signOut")(function* signOut() {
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
        }),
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

  static layerTest(email = "test@example.com") {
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
          getSessionUser: Effect.fn("testGetSessionUser")(
            function* getSessionUser() {
              const token = yield* tokenStore.get;

              return Option.match(token, {
                onNone: () => Option.none<SessionUser>(),
                onSome: () =>
                  Option.some<SessionUser>({
                    email,
                    emailVerified: true,
                    name: "Test User",
                  }),
              });
            }
          ),
          requestPasswordReset: () => Effect.void,
          resetPassword: () => Effect.void,
          sendVerificationEmail: () => Effect.void,
          signIn: authenticate,
          signOut: () =>
            Effect.gen(function* clearTestStored() {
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
