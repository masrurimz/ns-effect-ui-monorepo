import { TeamRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { ProjectsTag } from "./projects-query.ts";
import { TeamTag } from "./team-query.ts";

export class AddTeamMemberCommand extends UiRpc.CommandService<AddTeamMemberCommand>()(
  "app/AddTeamMember",
  {
    client: ApiClient,
    group: TeamRpc,
    invalidates: () => [TeamTag, ProjectsTag],
    tag: "team.add",
  }
) {}
