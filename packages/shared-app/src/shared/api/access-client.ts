import { Api, WorkspaceSummarySchema } from "@ns-effect-ui/contracts";
import type {
  AcceptedInviteSchema,
  InvitePreviewSchema,
  MembersViewSchema,
  PendingInviteSchema,
} from "@ns-effect-ui/contracts";
import { DateTime } from "effect";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

import { TokenStore } from "../auth/token-store.ts";
import { AccessApiFailure } from "./access-failure.ts";
import { ApiBaseUrl, normalizeApiBaseUrl } from "./api-base-url.ts";
import { storePickedWorkspace } from "./workspace-retry.ts";

export { AccessApiFailure } from "./access-failure.ts";

const messageForReason = (reason: string): string => {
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

  if (reason === "invite-not-allowed") {
    return "You are not allowed to invite that role.";
  }

  if (reason === "invite-role-unknown") {
    return "That role is not available.";
  }

  if (reason === "invite-target-missing") {
    return "That workspace is not available.";
  }

  return "This invite is not valid.";
};

const networkFailure = () =>
  new AccessApiFailure({
    code: "network",
    message: "Cannot reach the server. Check your connection.",
  });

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

interface TaggedApiError {
  readonly _tag: string;
  readonly reason?: unknown;
}

const toFailure = (error: TaggedApiError): AccessApiFailure =>
  Match.value(error).pipe(
    Match.tag(
      "InviteRejected",
      (rejected: { readonly reason: unknown }) =>
        new AccessApiFailure({
          code: "invite_rejected",
          message: messageForReason(String(rejected.reason)),
        })
    ),
    Match.tag(
      "InviteMailFailed",
      () =>
        new AccessApiFailure({
          code: "invite_mail_failed",
          message: "Could not send the invite email. Try again.",
        })
    ),
    Match.tag(
      "Forbidden",
      () =>
        new AccessApiFailure({
          code: "forbidden",
          message: "You are not allowed to do that.",
        })
    ),
    Match.tag(
      "TenantSelectionRequired",
      () =>
        new AccessApiFailure({
          code: "tenant_selection_required",
          message: "Select a workspace first.",
        })
    ),
    Match.tag(
      "NotFound",
      () =>
        new AccessApiFailure({
          code: "not_found",
          message: "This invite is not valid.",
        })
    ),
    Match.orElse(() => networkFailure())
  );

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

      const api = yield* HttpApiClient.make(Api, {
        baseUrl,
        transformClient: (client) =>
          client.pipe(
            HttpClient.mapRequestEffect((request) => withAuth(request))
          ),
      });

      const ensureWorkspace = Effect.gen(function* ensureValidWorkspace() {
        const token = yield* tokenStore.get;

        const request = HttpClientRequest.get(
          `${baseUrl}/api/access/workspaces`
        );

        const authed = Option.isSome(token)
          ? HttpClientRequest.bearerToken(Redacted.value(token.value))(request)
          : request;

        const workspaces = yield* httpClient.execute(authed).pipe(
          Effect.flatMap((response) => response.text),
          Effect.flatMap((text) =>
            Effect.fromOption(
              Schema.decodeUnknownOption(
                Schema.fromJsonString(Schema.Array(WorkspaceSummarySchema))
              )(text)
            )
          ),
          Effect.orElseSucceed(() => [] as const)
        );

        yield* storePickedWorkspace(tokenStore, workspaces);
      });

      const invoke = <A, E extends TaggedApiError>(
        make: () => Effect.Effect<A, E>
      ): Effect.Effect<A, AccessApiFailure> =>
        make().pipe(
          // oxlint-disable-next-line promise/prefer-await-to-callbacks -- an Effect catch handler is not a promise callback
          Effect.catch((error: E) =>
            Predicate.isTagged("TenantSelectionRequired")(error)
              ? ensureWorkspace.pipe(
                  Effect.flatMap(() => make()),
                  // oxlint-disable-next-line promise/prefer-await-to-callbacks, promise/no-nesting -- an Effect catch handler is not a promise callback
                  Effect.catch((retryError: E) =>
                    Effect.fail(toFailure(retryError))
                  )
                )
              : Effect.fail(toFailure(error))
          )
        );

      return AccessClient.of({
        acceptInvite: (token) =>
          invoke(() => api.access.acceptInvite({ payload: { token } })),
        createInvite: (input) =>
          invoke(() =>
            api.access.createInvite({
              payload: {
                email: input.email,
                roleKey:
                  input.roleKey === "chair" ||
                  input.roleKey === "officer" ||
                  input.roleKey === "member"
                    ? input.roleKey
                    : "member",
              },
            })
          ),
        listMembers: () => invoke(() => api.access.members()),
        listPendingInvites: () => invoke(() => api.access.listInvites()),
        listWorkspaces: () => invoke(() => api.access.workspaces()),
        previewInvite: (token) =>
          invoke(() =>
            api["invite-preview"].previewInvite({ query: { token } })
          ),
        revokeInvite: (id) =>
          invoke(() => api.access.revokeInvite({ params: { id } })),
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
