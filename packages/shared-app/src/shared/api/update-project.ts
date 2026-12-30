import { ProjectsRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { MoneySummaryTag } from "./money-summary-query.ts";
import { ProjectsTag } from "./projects-query.ts";

export class UpdateProjectCommand extends UiRpc.CommandService<UpdateProjectCommand>()(
  "app/UpdateProject",
  {
    client: ApiClient,
    group: ProjectsRpc,
    invalidates: () => [ProjectsTag, MoneySummaryTag],
    tag: "projects.update",
  }
) {}
