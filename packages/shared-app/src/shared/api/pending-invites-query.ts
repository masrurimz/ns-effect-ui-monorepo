import { PendingInviteSchema } from "@ns-effect-ui/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { AccessClient } from "./access-client.ts";
import { AccessApiFailure } from "./access-failure.ts";

export class PendingInvitesQuery extends Query.Service<PendingInvitesQuery>()(
  "app/PendingInvites",
  {
    args: { cycle: Schema.Finite },
    error: AccessApiFailure,
    staleTime: "30 seconds",
    success: Schema.Array(PendingInviteSchema),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* buildPending() {
      const client = yield* AccessClient;

      return () => client.listPendingInvites();
    })
  );
}
