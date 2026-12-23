import {
  AcceptedInviteSchema,
  InvitePreviewSchema,
  MembersViewSchema,
  PendingInviteSchema,
  WorkspaceSummarySchema,
} from "@ns-effect-ui/contracts";
import { DateTime } from "effect";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

import { TokenStore } from "../auth/token-store.ts";
import { AccessApiFailure } from "./access-failure.ts";
import { ApiBaseUrl, normalizeApiBaseUrl } from "./api-base-url.ts";

export { AccessApiFailure } from "./access-failure.ts";

const ErrorBodySchema = Schema.Struct({
  _tag: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  reason: Schema.optional(Schema.String),
  rules: Schema.optional(Schema.Array(Schema.String)),
});

const messageForStatus = (status: number, body: string): string => {
  const decoded = Schema.decodeUnknownOption(
    Schema.fromJsonString(ErrorBodySchema)
  )(body);

  const reason = Option.getOrUndefined(decoded)?.reason;
  const tag = Option.getOrUndefined(decoded)?._tag;

  if (reason === "invite-email-mismatch") {
    return "This invite was sent to a different email address.";
  }

  if (reason === "invite-expired") {
    return "This invite has expired.";
  }

  if (reason === "invite-used") {
    return "This invite was already used.";
  }

  if (reason === "invite-revoked") {
    return "This invite was revoked.";
  }

  if (reason === "already-member") {
    return "That person already has a seat in this workspace.";
  }

  if (reason === "invite-not-found") {
    return "This invite is not valid.";
  }

  if (tag === "InviteMailFailed") {
    return "Could not send the invite email. Try again.";
  }

  if (tag === "Forbidden") {
    return "You are not allowed to do that.";
  }

  if (tag === "TenantSelectionRequired") {
    return "Select a workspace first.";
  }

  if (status === 401) {
    return "Sign in again to continue.";
  }

  return "Something went wrong. Try again.";
};

export interface AccessApiService {
  readonly acceptInvite: (
    token: string
  ) => Effect.Effect<typeof AcceptedInviteSchema.Type, AccessApiFailure>;
  readonly createInvite: (input: {
    readonly email: string;
    readonly roleKey: string;
  }) => Effect.Effect<typeof PendingInviteSchema.Type, AccessApiFailure>;
  readonly listMembers: () => Effect.Effect<
    typeof MembersViewSchema.Type,
    AccessApiFailure
  >;
  readonly listPendingInvites: () => Effect.Effect<
    readonly (typeof PendingInviteSchema.Type)[],
    AccessApiFailure
  >;
  readonly listWorkspaces: () => Effect.Effect<
    readonly (typeof WorkspaceSummarySchema.Type)[],
    AccessApiFailure
  >;
  readonly previewInvite: (
    token: string
  ) => Effect.Effect<typeof InvitePreviewSchema.Type | null, AccessApiFailure>;
  readonly revokeInvite: (
    id: string
  ) => Effect.Effect<boolean, AccessApiFailure>;
}

export class AccessClient extends Context.Service<
  AccessClient,
  AccessApiService
>()("shared/AccessClient") {
  static readonly layer = Layer.effect(
    AccessClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;
      const httpClient = yield* HttpClient.HttpClient;
      const baseUrl = normalizeApiBaseUrl(yield* ApiBaseUrl);

      const withAuth = (request: HttpClientRequest.HttpClientRequest) =>
        Effect.gen(function* addHeaders() {
          const token = yield* tokenStore.get;
          const tenant = yield* tokenStore.getTenant;
          let next = request;

          if (Option.isSome(token)) {
            next = HttpClientRequest.bearerToken(Redacted.value(token.value))(
              next
            );
          }

          if (Option.isSome(tenant)) {
            next = HttpClientRequest.setHeader(
              next,
              "x-tenant-id",
              Redacted.value(tenant.value)
            );
          }

          return next;
        });

      const call = <A, I>(
        request: HttpClientRequest.HttpClientRequest,
        schema: Schema.Codec<A, I>
      ) =>
        Effect.gen(function* runCall() {
          const authed = yield* withAuth(request);

          const response = yield* httpClient.execute(authed).pipe(
            Effect.mapError(
              () =>
                new AccessApiFailure({
                  message: "Cannot reach the server. Check your connection.",
                })
            )
          );

          if (response.status >= 200 && response.status < 300) {
            const text = yield* response.text.pipe(
              Effect.orElseSucceed(() => "")
            );

            const decoded = Schema.decodeUnknownOption(
              Schema.fromJsonString(schema)
            )(text);

            if (Option.isNone(decoded)) {
              return yield* new AccessApiFailure({
                message: "The server returned an unexpected response.",
              });
            }

            return decoded.value;
          }

          const body = yield* response.text.pipe(
            Effect.orElseSucceed(() => "")
          );

          return yield* new AccessApiFailure({
            message: messageForStatus(response.status, body),
          });
        });

      const json = <A, I>(
        method: "get" | "post" | "delete",
        path: string,
        schema: Schema.Codec<A, I>,
        payload?: Readonly<Record<string, string>>
      ) => {
        let base = HttpClientRequest.get(`${baseUrl}${path}`);

        if (method === "post") {
          base = HttpClientRequest.post(`${baseUrl}${path}`);
        }

        if (method === "delete") {
          base = HttpClientRequest.make("DELETE")(`${baseUrl}${path}`);
        }

        const request =
          payload === undefined
            ? base
            : base.pipe(HttpClientRequest.bodyJsonUnsafe(payload));

        return call(request, schema);
      };

      return AccessClient.of({
        acceptInvite: (token) =>
          json("post", "/api/access/invites/accept", AcceptedInviteSchema, {
            token,
          }),
        createInvite: (input) =>
          json("post", "/api/access/invites", PendingInviteSchema, {
            email: input.email,
            roleKey: input.roleKey,
          }),
        listMembers: () =>
          json("get", "/api/access/members", MembersViewSchema),
        listPendingInvites: () =>
          json("get", "/api/access/invites", Schema.Array(PendingInviteSchema)),
        listWorkspaces: () =>
          json(
            "get",
            "/api/access/workspaces",
            Schema.Array(WorkspaceSummarySchema)
          ),
        previewInvite: (token) =>
          json(
            "get",
            `/api/access/invites/preview?token=${encodeURIComponent(token)}`,
            Schema.NullOr(InvitePreviewSchema)
          ),
        revokeInvite: (id) =>
          json(
            "delete",
            `/api/access/invites/${encodeURIComponent(id)}`,
            Schema.Boolean
          ),
      });
    })
  );

  static readonly layerTest = (
    initial: {
      readonly members?: typeof MembersViewSchema.Type;
      readonly workspaces?: readonly (typeof WorkspaceSummarySchema.Type)[];
    } = {}
  ) =>
    Layer.succeed(
      AccessClient,
      AccessClient.of({
        acceptInvite: () =>
          Effect.succeed({
            orgId: "test-org",
            roleKey: "member",
            tenantId: "test-tenant",
          }),
        createInvite: (input) =>
          Effect.succeed({
            email: input.email,
            expiresAt: DateTime.makeUnsafe("2030-01-01T00:00:00.000Z"),
            id: "test-invite",
            roleKey: input.roleKey,
          }),
        listMembers: () =>
          Effect.succeed(
            initial.members ?? {
              assignableRoles: ["member"],
              canInvite: true,
              members: [],
              myRoleKey: "chair",
            }
          ),
        listPendingInvites: () => Effect.succeed([]),
        listWorkspaces: () => Effect.succeed(initial.workspaces ?? []),
        previewInvite: () =>
          Effect.succeed({
            email: "invitee@example.com",
            roleKey: "member",
            status: "pending" as const,
            tenantId: "test-tenant",
            workspaceName: "Test workspace",
          }),
        revokeInvite: () => Effect.succeed(true),
      })
    );
}
