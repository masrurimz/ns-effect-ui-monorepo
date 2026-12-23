import type { WorkspaceSummarySchema } from "@ns-effect-ui/contracts";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";

import type { TokenStoreService } from "../auth/token-store.ts";

export type WorkspaceSummary = typeof WorkspaceSummarySchema.Type;

export const pickWorkspace = (
  workspaces: readonly WorkspaceSummary[]
): WorkspaceSummary | undefined =>
  workspaces.find((workspace) => workspace.roleKey === "chair") ??
  workspaces[0];

export const storePickedWorkspace = (
  tokenStore: TokenStoreService,
  workspaces: readonly WorkspaceSummary[]
) => {
  const picked = pickWorkspace(workspaces);

  return picked === undefined
    ? Effect.void
    : tokenStore.setTenant(Option.some(Redacted.make(picked.tenantId)));
};

export const withTenantRetry = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  ensure: Effect.Effect<void>
): Effect.Effect<A, E, R> =>
  effect.pipe(
    Effect.catchCause((cause) => {
      if (Predicate.isTagged("TenantSelectionRequired")(Cause.squash(cause))) {
        return ensure.pipe(Effect.flatMap(() => effect));
      }

      return Effect.failCause(cause);
    })
  );
