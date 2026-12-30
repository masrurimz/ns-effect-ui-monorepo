import { WorkspaceSummarySchema } from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { TokenStore } from "../auth/token-store.ts";
import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { AccessClient } from "./access-client.ts";
import { AccessApiFailure } from "./access-failure.ts";
import { currentTenantIdFor } from "./workspace-retry.ts";

export const WorkspacesTag = Query.Tag("app/workspaces");

export const WorkspacesViewSchema = Schema.Struct({
  currentTenantId: Schema.NullOr(Schema.String),
  workspaces: Schema.Array(WorkspaceSummarySchema),
});

export type WorkspacesView = typeof WorkspacesViewSchema.Type;

export class WorkspacesQuery extends Query.Service<WorkspacesQuery>()(
  "app/Workspaces",
  {
    error: AccessApiFailure,
    staleTime: "30 seconds",
    success: WorkspacesViewSchema,
    tags: [WorkspacesTag, UserScopedTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const client = yield* AccessClient;
      const tokenStore = yield* TokenStore;

      return () =>
        Effect.gen(function* loadWorkspaces() {
          const workspaces = yield* client.listWorkspaces;
          const stored = yield* tokenStore.getTenant;

          const storedTenantId = Option.getOrUndefined(
            Option.map(stored, (value) => Redacted.value(value))
          );

          const currentTenantId = currentTenantIdFor(
            workspaces,
            storedTenantId
          );

          if (currentTenantId !== null && currentTenantId !== storedTenantId) {
            yield* tokenStore.setTenant(
              Option.some(Redacted.make(currentTenantId))
            );
          }

          return {
            currentTenantId,
            workspaces,
          };
        });
    })
  );
}
