import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { TokenStore } from "../auth/token-store.ts";
import { AccessApiFailure } from "./access-failure.ts";
import { AlertsTag } from "./alerts-query.ts";
import { MembersQuery } from "./members-query.ts";
import { PendingInvitesQuery } from "./pending-invites-query.ts";
import { TasksTag } from "./tasks-query.ts";
import { WorkspacesQuery } from "./workspaces-query.ts";

export class SwitchWorkspace extends Command.Service<SwitchWorkspace>()(
  "app/SwitchWorkspace",
  {
    args: { tenantId: Schema.String },
    error: AccessApiFailure,
    invalidates: () => [
      WorkspacesQuery,
      MembersQuery,
      PendingInvitesQuery,
      TasksTag,
      AlertsTag,
    ],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      return ({ tenantId }) =>
        tokenStore.setTenant(Option.some(Redacted.make(tenantId)));
    })
  );
}
