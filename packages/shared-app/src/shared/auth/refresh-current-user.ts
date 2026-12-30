import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { AuthClient } from "./auth-client.ts";
import { AuthFailure } from "./auth-failure.ts";
import { CurrentUserQuery } from "./current-user-query.ts";
import { SessionQuery } from "./session.ts";

export class RefreshCurrentUser extends Command.Service<RefreshCurrentUser>()(
  "app/RefreshCurrentUser",
  {
    args: {},
    error: AuthFailure,
    invalidates: () => [CurrentUserQuery, SessionQuery],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return () => authClient.getSessionUser;
    })
  );
}
