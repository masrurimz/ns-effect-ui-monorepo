import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import {
  MembersQuery,
  PendingInvitesQuery,
  TasksQuery,
  TasksTag,
  WorkspacesQuery,
} from "../api/index.ts";
import { AuthClient } from "./auth-client.ts";
import { AuthFailure } from "./auth-failure.ts";
import { CurrentUserQuery } from "./current-user-query.ts";
import { SessionQuery } from "./session.ts";

export class SignOut extends Command.Service<SignOut>()("app/SignOut", {
  args: {},
  error: AuthFailure,
  invalidates: () => [
    CurrentUserQuery,
    SessionQuery,
    TasksQuery,
    TasksTag,
    WorkspacesQuery,
    MembersQuery,
    PendingInvitesQuery,
  ],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return () => authClient.signOut();
    })
  );
}
