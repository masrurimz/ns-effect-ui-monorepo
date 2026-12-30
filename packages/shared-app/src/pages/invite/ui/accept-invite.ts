import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import {
  AccessApiFailure,
  AccessClient,
  AlertsTag,
  MembersQuery,
  PendingInvitesQuery,
  ProjectsTag,
  TasksQuery,
  TasksTag,
  UserScopedTag,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import { TokenStore } from "../../../shared/auth/index.ts";

export class AcceptInvite extends Command.Service<AcceptInvite>()(
  "app/AcceptInvite",
  {
    args: { token: Schema.String },
    error: AccessApiFailure,
    invalidates: () => [
      TasksQuery,
      TasksTag,
      WorkspacesQuery,
      MembersQuery,
      PendingInvitesQuery,
      ProjectsTag,
      AlertsTag,
      UserScopedTag,
    ],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const client = yield* AccessClient;
      const tokenStore = yield* TokenStore;

      return ({ token }: { readonly token: string }) =>
        Effect.gen(function* accept() {
          const accepted = yield* client.acceptInvite(token);

          yield* tokenStore.setTenant(
            Option.some(Redacted.make(accepted.tenantId))
          );

          return accepted;
        });
    })
  );
}
