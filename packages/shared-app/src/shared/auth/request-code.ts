import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { TasksQuery, TasksTag } from "../api/index.ts";
import { AuthClient } from "./auth-client.ts";
import { AuthFailure } from "./auth-failure.ts";
import { CurrentUserQuery } from "./current-user-query.ts";
import { SessionQuery } from "./session.ts";

export class RequestCode extends Command.Service<RequestCode>()(
  "app/RequestCode",
  {
    args: {
      email: Schema.String,
    },
    error: AuthFailure,
    invalidates: () => [CurrentUserQuery, SessionQuery, TasksTag, TasksQuery],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return ({ email }) => authClient.requestCode({ email });
    })
  );
}
