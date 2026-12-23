import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import {
  AuthClient,
  AuthFailure,
  SessionQuery,
} from "../../../shared/auth/index.ts";

export class ResetPassword extends Command.Service<ResetPassword>()(
  "app/ResetPassword",
  {
    args: {
      newPassword: Schema.Redacted(Schema.String),
      token: Schema.String,
    },
    error: AuthFailure,
    invalidates: () => [SessionQuery],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const authClient = yield* AuthClient;

      return ({ newPassword, token }) =>
        authClient.resetPassword({
          newPassword: Redacted.value(newPassword),
          token,
        });
    })
  );
}
