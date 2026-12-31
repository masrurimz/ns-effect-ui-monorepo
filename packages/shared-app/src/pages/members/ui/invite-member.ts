import type { InviteRole } from "@ns-effect-ui/contracts";
import { InviteRoleSchema } from "@ns-effect-ui/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import {
  AccessApiFailure,
  AccessClient,
  AlertsTag,
  MembersQuery,
  PendingInvitesQuery,
} from "../../../shared/api/index.ts";

export class InviteMember extends Command.Service<InviteMember>()(
  "app/InviteMember",
  {
    args: {
      email: Schema.String,
      orgId: Schema.String,
      roleKey: InviteRoleSchema,
    },
    error: AccessApiFailure,
    invalidates: () => [MembersQuery, PendingInvitesQuery, AlertsTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const client = yield* AccessClient;

      return (input: {
        readonly email: string;
        readonly orgId: string;
        readonly roleKey: InviteRole;
      }) => client.createInvite(input);
    })
  );
}
