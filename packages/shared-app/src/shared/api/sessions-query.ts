import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AuthFailure } from "../auth/auth-failure.ts";
import { SecurityClient } from "../auth/security-client.ts";
import { UserScopedTag } from "../auth/user-scoped-tag.ts";

export class SessionsQuery extends Query.Service<SessionsQuery>()(
  "app/Sessions",
  {
    args: {},
    error: AuthFailure,
    staleTime: "30 seconds",
    success: Schema.Array(
      Schema.Struct({
        id: Schema.String,
        isCurrent: Schema.Boolean,
        lastActiveAt: Schema.DateTimeUtc,
        title: Schema.String,
      })
    ),
    tags: [UserScopedTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const securityClient = yield* SecurityClient;

      return () => securityClient.listSessions;
    })
  );
}
