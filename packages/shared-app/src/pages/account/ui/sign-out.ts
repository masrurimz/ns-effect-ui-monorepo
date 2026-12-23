import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { TasksQuery, TasksTag } from "../../../shared/api/index.ts";
import {
  AuthClient,
  AuthFailure,
  CurrentUserQuery,
  SessionQuery,
} from "../../../shared/auth/index.ts";

export class SignOut extends Command.Service<SignOut>()("app/SignOut", {
  args: {},
  error: AuthFailure,
  invalidates: () => [CurrentUserQuery, SessionQuery, TasksQuery, TasksTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return () => authClient.signOut();
    })
  );
}
