import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { AuthFailure } from "../auth/auth-failure.ts";
import { SecurityClient } from "../auth/security-client.ts";
import { SessionsQuery } from "./sessions-query.ts";

export class RevokeSession extends Command.Service<RevokeSession>()(
  "app/RevokeSession",
  {
    args: { sessionId: Schema.String },
    error: AuthFailure,
    invalidates: () => [SessionsQuery],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const securityClient = yield* SecurityClient;

      return ({ sessionId }) => securityClient.revokeSession(sessionId);
    })
  );
}
