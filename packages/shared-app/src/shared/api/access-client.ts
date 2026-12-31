import { Api } from "@ns-effect-ui/contracts";
import type {
  AcceptedInviteSchema,
  InvitePreviewSchema,
  InviteRole,
  MembersViewSchema,
  PendingInviteSchema,
  WaitingInviteSchema,
} from "@ns-effect-ui/contracts";
import type { WorkspaceSummary } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Result from "effect/Result";
import * as Str from "effect/String";

import { TokenStore } from "../auth/token-store.ts";
import { AccessApiFailure } from "./access-failure.ts";
import { ApiBaseUrl, normalizeApiBaseUrl } from "./api-base-url.ts";
import {
  ensureWorkspace,
  fetchWorkspaces,
  withTenantRetry,
} from "./workspace-retry.ts";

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

  if (reason === "email-not-confirmed") {
    return "Confirm your email to invite people.";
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

const genericFailure = () =>
  new AccessApiFailure({
    code: "unknown",
    message: "Something went wrong. Try again.",
  });

export interface AccessApiService {
  readonly acceptInvite: (
    token: string
  ) => Effect.Effect<typeof AcceptedInviteSchema.Type, AccessApiFailure>;
  readonly createInvite: (input: {
    readonly email: string;
    readonly orgId: string;
    readonly roleKey: InviteRole;
  }) => Effect.Effect<typeof PendingInviteSchema.Type, AccessApiFailure>;
  readonly listMembers: Effect.Effect<
    typeof MembersViewSchema.Type,
    AccessApiFailure
  >;
  readonly listPendingInvites: Effect.Effect<
    readonly (typeof WaitingInviteSchema.Type)[],
    AccessApiFailure
  >;
  readonly listWorkspaces: Effect.Effect<
    readonly WorkspaceSummary[],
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
    Match.tag(
      "Unauthorized",
      () =>
        new AccessApiFailure({
          code: "unauthorized",
          message: "Sign in again to continue.",
        })
    ),
    Match.tag(
      "HttpClientError",
      (httpError: { readonly reason?: { readonly _tag: string } }) => {
        const tag = httpError.reason?._tag ?? "";

        return tag === "TransportError" || tag === "InvalidUrlError"
          ? networkFailure()
          : genericFailure();
      }
    ),
    Match.orElse(() => genericFailure())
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

      const retryEnsure = ensureWorkspace(
        tokenStore,
        fetchWorkspaces(tokenStore, httpClient, baseUrl)
      );

      const invoke = <A, E extends TaggedApiError>(
        make: () => Effect.Effect<A, E>
      ): Effect.Effect<A, AccessApiFailure> =>
        withTenantRetry(make(), retryEnsure).pipe(
          Effect.catchCause((cause) => {
            const failure = Cause.findErrorOption(cause);

            if (Option.isSome(failure)) {
              return Effect.fail(toFailure(failure.value));
            }

            const defect = Cause.findDefect(cause);

            if (Result.isSuccess(defect)) {
              return Predicate.isTagged("HttpClientError")(defect.success)
                ? Effect.fail(toFailure(defect.success))
                : Effect.die(defect.success);
            }

            if (Cause.hasInterruptsOnly(cause)) {
              return Effect.interrupt;
            }

            return Effect.die(Cause.squash(cause));
          })
        );

      return AccessClient.of({
        acceptInvite: (token) =>
          invoke(() => api.access.acceptInvite({ payload: { token } })),
        createInvite: (input) =>
          invoke(() =>
            api.access.createInvite({
              payload: {
                email: input.email,
                orgId: input.orgId,
                roleKey: input.roleKey,
              },
            })
          ),
        listMembers: invoke(() => api.access.members()),
        listPendingInvites: invoke(() => api.access.listInvites()),
        listWorkspaces: invoke(() => api.access.workspaces()),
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
      readonly members?: typeof MembersViewSchema.Type | undefined;
      readonly membersError?: AccessApiFailure | undefined;
      readonly pendingError?: AccessApiFailure | undefined;
      readonly pendingInvites?:
        | readonly (typeof WaitingInviteSchema.Type)[]
        | undefined;
      readonly workspaces?: readonly WorkspaceSummary[] | undefined;
      readonly workspacesByEmail?:
        | Readonly<Record<string, readonly WorkspaceSummary[]>>
        | undefined;
      readonly workspacesDelayMs?: number | undefined;
      readonly workspacesFailTimes?: number | undefined;
    } = {}
  ) => {
    let workspacesCalls = 0;

    return Layer.effect(
      AccessClient,
      Effect.gen(function* buildTest() {
        const tokenStore = yield* TokenStore;

        return AccessClient.of({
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
          listMembers:
            initial.membersError === undefined
              ? Effect.succeed(
                  initial.members ?? {
                    assignableRoles: ["member"],
                    canInvite: true,
                    invitePlaces: [
                      {
                        assignableRoles: ["member"],
                        name: "Studio",
                        orgId: "root",
                      },
                    ],
                    members: [],
                    myRoleKey: "chair",
                  }
                )
              : Effect.fail(initial.membersError),
          listPendingInvites:
            initial.pendingError === undefined
              ? Effect.succeed(initial.pendingInvites ?? [])
              : Effect.fail(initial.pendingError),
          listWorkspaces: Effect.gen(function* loadWorkspaces() {
            workspacesCalls += 1;

            if (initial.workspacesDelayMs !== undefined) {
              yield* Effect.sleep(`${initial.workspacesDelayMs} millis`);
            }

            if (
              workspacesCalls <= (initial.workspacesFailTimes ?? 0) ||
              Option.isNone(yield* tokenStore.get)
            ) {
              return yield* new AccessApiFailure({
                code: "unauthorized",
                message: "Sign in required.",
              });
            }

            const byEmail = initial.workspacesByEmail;

            const token = yield* tokenStore.get;

            const email = Option.isSome(token)
              ? Str.replace(/^test-token-/u, "")(Redacted.value(token.value))
              : "";

            return (
              (byEmail !== undefined && byEmail[email] !== undefined
                ? byEmail[email]
                : initial.workspaces) ?? []
            );
          }),
          previewInvite: () =>
            Effect.succeed({
              email: "invitee@example.com",
              roleKey: "member",
              status: "pending" as const,
              tenantId: "test-tenant",
              workspaceName: "Test workspace",
            }),
          revokeInvite: () => Effect.succeed(true),
        });
      })
    );
  };
}
