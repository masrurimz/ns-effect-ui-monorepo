import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { AuthClient, AuthFailure } from "../../../shared/auth/index.ts";

export class RequestPasswordReset extends Command.Service<RequestPasswordReset>()(
  "app/RequestPasswordReset",
  {
    args: {
      email: Schema.String,
    },
    error: AuthFailure,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return ({ email }) => authClient.requestPasswordReset(email);
    })
  );
}
