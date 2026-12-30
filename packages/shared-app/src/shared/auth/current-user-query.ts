import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AuthClient } from "./auth-client.ts";
import { AuthFailure } from "./auth-failure.ts";
import { SessionUserSchema } from "./session.ts";
import { UserScopedTag } from "./user-scoped-tag.ts";

export class CurrentUserQuery extends Query.Service<CurrentUserQuery>()(
  "app/CurrentUser",
  {
    args: {},
    error: AuthFailure,
    staleTime: "30 seconds",
    success: Schema.NullOr(SessionUserSchema),
    tags: [UserScopedTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return () =>
        authClient.getSessionUser.pipe(
          Effect.map((user) => Option.getOrNull(user))
        );
    })
  );
}
