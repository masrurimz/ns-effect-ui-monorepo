import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { AuthFailure } from "../auth/auth-failure.ts";
import { SecurityClient } from "../auth/security-client.ts";
import { PasswordStatusQuery } from "./password-query.ts";
import { SessionsQuery } from "./sessions-query.ts";

export class ChangePassword extends Command.Service<ChangePassword>()(
  "app/ChangePassword",
  {
    args: {
      currentPassword: Schema.Redacted(Schema.String),
      newPassword: Schema.Redacted(Schema.String),
    },
    error: AuthFailure,
    invalidates: () => [PasswordStatusQuery, SessionsQuery],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const securityClient = yield* SecurityClient;

      return ({ currentPassword, newPassword }) =>
        securityClient.changePassword({
          currentPassword,
          newPassword,
        });
    })
  );
}
