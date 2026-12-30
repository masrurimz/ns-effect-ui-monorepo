import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AuthFailure } from "../auth/auth-failure.ts";
import { SecurityClient } from "../auth/security-client.ts";
import { UserScopedTag } from "../auth/user-scoped-tag.ts";

export class PasswordStatusQuery extends Query.Service<PasswordStatusQuery>()(
  "app/PasswordStatus",
  {
    args: {},
    error: AuthFailure,
    staleTime: "30 seconds",
    success: Schema.Boolean,
    tags: [UserScopedTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const securityClient = yield* SecurityClient;

      return () => securityClient.hasPassword;
    })
  );
}
