import { TeamRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";
import { ApiClient } from "./api-client.ts";
import { PendingInvitesQuery } from "./pending-invites-query.ts";
import { TeamTag } from "./team-query.ts";

export class InviteTeamMemberCommand extends UiRpc.CommandService<InviteTeamMemberCommand>()(
  "app/InviteTeamMember",
  {
    client: ApiClient,
    group: TeamRpc,
    invalidates: () => [TeamTag, PendingInvitesQuery, AlertsTag],
    tag: "team.invite",
  }
) {}
