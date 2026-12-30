import * as Arr from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

import { ApiBaseUrl, normalizeApiBaseUrl } from "../api/api-base-url.ts";
import {
  AuthFailure,
  DecodeFailedReasonSchema,
  NetworkReasonSchema,
  RejectedReasonSchema,
  UnauthorizedReasonSchema,
} from "./auth-failure.ts";
import { SignedTokenHeaders, TokenStore } from "./token-store.ts";
import { deviceTitle } from "./user-agent.ts";

export const SecuritySessionSchema = Schema.Struct({
  id: Schema.String,
  isCurrent: Schema.Boolean,
  lastActiveAt: Schema.DateTimeUtc,
  title: Schema.String,
});

export type SecuritySession = typeof SecuritySessionSchema.Type;

const RawSessionSchema = Schema.Struct({
  createdAt: Schema.DateTimeUtc,
  expiresAt: Schema.DateTimeUtc,
  id: Schema.String,
  ipAddress: Schema.NullOr(Schema.String),
  isCurrent: Schema.Boolean,
  updatedAt: Schema.DateTimeUtc,
  userAgent: Schema.NullOr(Schema.String),
});

const AccountSchema = Schema.Struct({
  providerId: Schema.String,
});

const OkSchema = Schema.Struct({
  status: Schema.Boolean,
});

const ChangePasswordBodySchema = Schema.Struct({
  currentPassword: Schema.Redacted(Schema.String),
  newPassword: Schema.Redacted(Schema.String),
  revokeOtherSessions: Schema.Boolean,
});

const decodeFailure = (cause: unknown) =>
  new AuthFailure({
    cause,
    reason: DecodeFailedReasonSchema.make({ cause }),
  });

const sessionFailure = (error: HttpClientError.HttpClientError) => {
  const status = error.response?.status;

  if (status === 401) {
    return new AuthFailure({
      cause: error,
      reason: UnauthorizedReasonSchema.make({
        message: "Your session has expired. Sign in again.",
      }),
    });
  }

  if (status !== undefined && status >= 400) {
    return new AuthFailure({
      cause: error,
      reason: RejectedReasonSchema.make({
        message: "Could not update your sign-in settings. Try again.",
      }),
    });
  }

  return new AuthFailure({
    cause: error,
    reason: NetworkReasonSchema.make({ cause: error }),
  });
};

const decodeBody = <S extends Schema.Constraint>(schema: S) => {
  const decoder = HttpClientResponse.schemaBodyJson(schema);

  return (response: HttpClientResponse.HttpClientResponse) =>
    decoder(response).pipe(Effect.mapError((cause) => decodeFailure(cause)));
};

export interface SecurityClientService {
  readonly changePassword: (input: {
    readonly currentPassword: Redacted.Redacted;
    readonly newPassword: Redacted.Redacted;
  }) => Effect.Effect<void, AuthFailure>;
  readonly hasPassword: Effect.Effect<boolean, AuthFailure>;
  readonly listSessions: Effect.Effect<readonly SecuritySession[], AuthFailure>;
  readonly revokeOtherSessions: Effect.Effect<void, AuthFailure>;
  readonly revokeSession: (
    sessionId: string
  ) => Effect.Effect<void, AuthFailure>;
}

export class SecurityClient extends Context.Service<
  SecurityClient,
  SecurityClientService
>()("shared/SecurityClient") {
  static readonly layer = Layer.effect(
    SecurityClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;
      const baseUrl = normalizeApiBaseUrl(yield* ApiBaseUrl);

      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequestEffect((request) =>
          Effect.gen(function* addBearer() {
            const token = yield* tokenStore.get;

            return Option.match(token, {
              onNone: () => request,
              onSome: (redacted) =>
                HttpClientRequest.bearerToken(request, redacted),
            });
          })
        ),
        HttpClient.mapRequest(HttpClientRequest.prependUrl(baseUrl)),
        HttpClient.mapRequest(HttpClientRequest.acceptJson),
        HttpClient.filterStatusOk
      );

      const rawSessions = Effect.gen(function* read() {
        const response = yield* client
          .get("/api/auth/security/sessions")
          .pipe(Effect.mapError(sessionFailure));

        return yield* decodeBody(Schema.Array(RawSessionSchema))(response);
      }).pipe(Effect.withSpan("shared/SecurityClient.rawSessions"));

      const listSessions = Effect.fn("shared/SecurityClient.listSessions")(
        function* list() {
          const raw = yield* rawSessions;

          return Arr.map(raw, (session) => ({
            id: session.id,
            isCurrent: session.isCurrent,
            lastActiveAt: session.updatedAt,
            title: deviceTitle(session.userAgent),
          }));
        }
      );

      const hasPassword = Effect.fn("shared/SecurityClient.hasPassword")(
        function* check() {
          const response = yield* client
            .get("/api/auth/list-accounts")
            .pipe(Effect.mapError(sessionFailure));

          const accounts = yield* decodeBody(Schema.Array(AccountSchema))(
            response
          );

          return Arr.some(
            accounts,
            (account) => account.providerId === "credential"
          );
        }
      );

      const changePassword = Effect.fn("shared/SecurityClient.changePassword")(
        function* change(input: {
          readonly currentPassword: Redacted.Redacted;
          readonly newPassword: Redacted.Redacted;
        }) {
          const request = yield* HttpClientRequest.post(
            "/api/auth/change-password"
          ).pipe(
            HttpClientRequest.schemaBodyJson(ChangePasswordBodySchema)({
              currentPassword: input.currentPassword,
              newPassword: input.newPassword,
              revokeOtherSessions: true,
            }),
            Effect.mapError(decodeFailure)
          );

          const response = yield* client
            .execute(request)
            .pipe(Effect.mapError(sessionFailure));

          const headers = yield* HttpClientResponse.schemaHeaders(
            SignedTokenHeaders
          )(response).pipe(Effect.mapError(decodeFailure));

          yield* tokenStore.set(Option.some(headers["set-auth-token"]));
        }
      );

      const revokeSession = Effect.fn("shared/SecurityClient.revokeSession")(
        function* revoke(sessionId: string) {
          const raw = yield* rawSessions;

          const target = Option.getOrUndefined(
            Arr.findFirst(raw, (session) => session.id === sessionId)
          );

          if (target === undefined) {
            return yield* new AuthFailure({
              cause: "unknown-session",
              reason: RejectedReasonSchema.make({
                message: "That sign-in is already gone. Reload the page.",
              }),
            });
          }

          if (target.isCurrent) {
            return yield* new AuthFailure({
              cause: "current-session",
              reason: RejectedReasonSchema.make({
                message: "This device is signed in here. Use Sign out instead.",
              }),
            });
          }

          const request = yield* HttpClientRequest.post(
            "/api/auth/security/sessions/revoke"
          ).pipe(
            HttpClientRequest.schemaBodyJson(
              Schema.Struct({ sessionId: Schema.String })
            )({ sessionId }),
            Effect.mapError(decodeFailure)
          );

          const response = yield* client
            .execute(request)
            .pipe(Effect.mapError(sessionFailure));

          return yield* decodeBody(OkSchema)(response);
        }
      );

      const revokeOtherSessions = Effect.fn(
        "shared/SecurityClient.revokeOtherSessions"
      )(function* revokeOthers() {
        const response = yield* client
          .execute(HttpClientRequest.post("/api/auth/revoke-other-sessions"))
          .pipe(Effect.mapError(sessionFailure));

        yield* decodeBody(OkSchema)(response);
      });

      return SecurityClient.of({
        changePassword,
        hasPassword: hasPassword(),
        listSessions: listSessions(),
        revokeOtherSessions: revokeOtherSessions(),
        revokeSession,
      });
    })
  );

  static readonly layerTest = (
    behaviours: {
      readonly hasPassword?: boolean;
      readonly sessions?: readonly SecuritySession[];
    } = {}
  ) =>
    Layer.sync(SecurityClient, () =>
      SecurityClient.of({
        changePassword: () => Effect.void,
        hasPassword: Effect.succeed(behaviours.hasPassword ?? false),
        listSessions: Effect.succeed(behaviours.sessions ?? []),
        revokeOtherSessions: Effect.void,
        revokeSession: () => Effect.void,
      })
    );
}
