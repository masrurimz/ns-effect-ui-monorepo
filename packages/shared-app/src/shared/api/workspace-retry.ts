import { WorkspaceSummarySchema } from "@ns-effect-ui/contracts";
import * as Arr from "effect/Array";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import type { HttpClient } from "effect/http";
import { HttpClientRequest } from "effect/http";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

import type { TokenStoreService } from "../auth/token-store.ts";

export type WorkspaceSummary = typeof WorkspaceSummarySchema.Type;

export const pickWorkspace = (
  workspaces: readonly WorkspaceSummary[]
): WorkspaceSummary | undefined =>
  Option.getOrUndefined(
    Arr.findFirst(workspaces, (workspace) => workspace.roleKey === "chair")
  ) ?? workspaces[0];

export const currentTenantIdFor = (
  workspaces: readonly WorkspaceSummary[],
  storedTenantId: string | undefined
): string | null => {
  if (
    storedTenantId !== undefined &&
    Arr.some(workspaces, (workspace) => workspace.tenantId === storedTenantId)
  ) {
    return storedTenantId;
  }

  return pickWorkspace(workspaces)?.tenantId ?? null;
};

export const storePickedWorkspace = (
  tokenStore: TokenStoreService,
  workspaces: readonly WorkspaceSummary[]
) => {
  const picked = pickWorkspace(workspaces);

  return picked === undefined
    ? Effect.void
    : tokenStore.setTenant(Option.some(Redacted.make(picked.tenantId)));
};

export const ensureWorkspace = (
  tokenStore: TokenStoreService,
  loadWorkspaces: Effect.Effect<readonly WorkspaceSummary[]>
) =>
  loadWorkspaces.pipe(
    Effect.orElseSucceed(() => [] as const),
    Effect.flatMap((workspaces) => storePickedWorkspace(tokenStore, workspaces))
  );

export const fetchWorkspaces = (
  tokenStore: TokenStoreService,
  httpClient: HttpClient.HttpClient,
  baseUrl: string
) =>
  Effect.gen(function* loadStoredWorkspaces() {
    const token = yield* tokenStore.get;

    const request = HttpClientRequest.get(`${baseUrl}/api/access/workspaces`);

    const authed = Option.isSome(token)
      ? HttpClientRequest.bearerToken(Redacted.value(token.value))(request)
      : request;

    return yield* httpClient.execute(authed).pipe(
      Effect.flatMap((response) => response.text),
      Effect.flatMap((text) =>
        Effect.fromOption(
          Schema.decodeOption(
            Schema.fromJsonString(Schema.Array(WorkspaceSummarySchema))
          )(text)
        )
      ),
      Effect.orElseSucceed(() => [] as const)
    );
  });

export const withTenantRetry = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  ensure: Effect.Effect<void>
): Effect.Effect<A, E, R> =>
  effect.pipe(
    Effect.catchCauseIf(
      (cause) =>
        Predicate.isTagged("TenantSelectionRequired")(Cause.squash(cause)),
      () => ensure.pipe(Effect.flatMap(() => effect))
    )
  );
