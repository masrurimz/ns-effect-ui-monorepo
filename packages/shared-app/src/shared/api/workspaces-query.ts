import { WorkspaceSummarySchema } from "@ns-effect-ui/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { TokenStore } from "../auth/token-store.ts";
import { AccessClient } from "./access-client.ts";
import { AccessApiFailure } from "./access-failure.ts";

export class WorkspacesQuery extends Query.Service<WorkspacesQuery>()(
  "app/Workspaces",
  {
    args: { cycle: Schema.Finite },
    error: AccessApiFailure,
    staleTime: "30 seconds",
    success: Schema.Array(WorkspaceSummarySchema),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const client = yield* AccessClient;
      const tokenStore = yield* TokenStore;

      return () =>
        Effect.gen(function* loadWorkspaces() {
          const workspaces = yield* client.listWorkspaces();
          const stored = yield* tokenStore.getTenant;

          const valid =
            Option.isSome(stored) &&
            workspaces.some(
              (workspace) => workspace.tenantId === Redacted.value(stored.value)
            );

          if (!valid) {
            const [first] = workspaces;

            yield* tokenStore.setTenant(
              first === undefined
                ? Option.none()
                : Option.some(Redacted.make(first.tenantId))
            );
          }

          return workspaces;
        });
    })
  );
}
