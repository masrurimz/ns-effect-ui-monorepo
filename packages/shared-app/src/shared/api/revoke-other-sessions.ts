import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { AuthFailure } from "../auth/auth-failure.ts";
import { SecurityClient } from "../auth/security-client.ts";
import { SessionsQuery } from "./sessions-query.ts";

export class RevokeOtherSessions extends Command.Service<RevokeOtherSessions>()(
  "app/RevokeOtherSessions",
  {
    args: {},
    error: AuthFailure,
    invalidates: () => [SessionsQuery],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const securityClient = yield* SecurityClient;

      return () => securityClient.revokeOtherSessions;
    })
  );
}
