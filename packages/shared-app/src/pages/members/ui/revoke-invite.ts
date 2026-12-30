import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import {
  AccessApiFailure,
  AccessClient,
  AlertsTag,
  PendingInvitesQuery,
} from "../../../shared/api/index.ts";

export class RevokeInvite extends Command.Service<RevokeInvite>()(
  "app/RevokeInvite",
  {
    args: { id: Schema.String },
    error: AccessApiFailure,
    invalidates: () => [PendingInvitesQuery, AlertsTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const client = yield* AccessClient;

      return ({ id }: { readonly id: string }) => client.revokeInvite(id);
    })
  );
}
