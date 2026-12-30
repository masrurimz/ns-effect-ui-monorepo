import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { UserScopedTag, WorkspacesQuery } from "../api/index.ts";
import { AuthClient } from "./auth-client.ts";
import { AuthFailure } from "./auth-failure.ts";
import { CurrentUserQuery } from "./current-user-query.ts";
import { SessionQuery } from "./session.ts";

export class SignInWithCode extends Command.Service<SignInWithCode>()(
  "app/SignInWithCode",
  {
    args: {
      code: Schema.Redacted(Schema.String),
      email: Schema.String,
    },
    error: AuthFailure,
    invalidates: () => [
      CurrentUserQuery,
      SessionQuery,
      UserScopedTag,
      WorkspacesQuery,
    ],
    success: Schema.Struct({
      needsName: Schema.Boolean,
      passwordRemoved: Schema.Boolean,
    }),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return ({ code, email }) => authClient.signInWithCode({ code, email });
    })
  );
}
