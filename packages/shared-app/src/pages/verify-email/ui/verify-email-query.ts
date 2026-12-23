import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AuthClient, AuthFailure } from "../../../shared/auth/index.ts";

export class VerifyEmailQuery extends Query.Service<VerifyEmailQuery>()(
  "app/VerifyEmail",
  {
    args: { token: Schema.String },
    error: AuthFailure,
    staleTime: "0 seconds",
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return ({ token }) => authClient.verifyEmail(token).pipe(Effect.as(true));
    })
  );
}
