import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { TasksQuery, TasksTag, WorkspacesQuery } from "../api/index.ts";
import { AuthClient } from "./auth-client.ts";
import { AuthFailure } from "./auth-failure.ts";
import { CurrentUserQuery } from "./current-user-query.ts";
import { SessionQuery } from "./session.ts";

export class Authenticate extends Command.Service<Authenticate>()(
  "app/Authenticate",
  {
    args: {
      email: Schema.String,
      mode: Schema.Literals(["sign-in", "sign-up"]),
      name: Schema.String,
      password: Schema.Redacted(Schema.String),
    },
    error: AuthFailure,
    invalidates: () => [
      CurrentUserQuery,
      SessionQuery,
      TasksTag,
      TasksQuery,
      WorkspacesQuery,
    ],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return ({ email, mode, name, password }) =>
        mode === "sign-in"
          ? authClient.signIn({ email, password })
          : authClient.signUp({ email, name, password });
    })
  );
}
