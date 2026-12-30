import { TeamRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { ProjectsTag } from "./projects-query.ts";
import { TeamTag } from "./team-query.ts";

export class RemoveTeamMemberCommand extends UiRpc.CommandService<RemoveTeamMemberCommand>()(
  "app/RemoveTeamMember",
  {
    client: ApiClient,
    group: TeamRpc,
    invalidates: () => [TeamTag, ProjectsTag],
    tag: "team.remove",
  }
) {}
