import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import {
  AccessApiFailure,
  MembersQuery,
  PendingInvitesQuery,
  TasksQuery,
  TasksTag,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import {
  AuthFailure,
  CurrentUserQuery,
  SessionQuery,
  SignOut,
} from "../../../shared/auth/index.ts";
import { DeleteTaskCommand } from "./delete-task.ts";

export class FlushThenSignOut extends Command.Service<FlushThenSignOut>()(
  "app/FlushThenSignOut",
  {
    args: {
      pendingDeleteId: Schema.NullOr(Schema.String),
    },
    error: Schema.Union([AccessApiFailure, AuthFailure]),
    invalidates: () => [
      CurrentUserQuery,
      SessionQuery,
      TasksQuery,
      TasksTag,
      WorkspacesQuery,
      MembersQuery,
      PendingInvitesQuery,
    ],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const deleteTask = yield* DeleteTaskCommand;
      const signOut = yield* SignOut;

      return ({ pendingDeleteId }) =>
        Effect.gen(function* flushThenSignOut() {
          if (pendingDeleteId !== null) {
            yield* deleteTask({ id: pendingDeleteId }).pipe(Effect.ignore);
          }

          yield* signOut({});
        });
    })
  );
}
