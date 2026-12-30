import { ProjectsRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";
import { ProjectsTag } from "./projects-query.ts";

export class CreateProjectCommand extends UiRpc.CommandService<CreateProjectCommand>()(
  "app/CreateProject",
  {
    client: ApiClient,
    group: ProjectsRpc,
    invalidates: () => [ProjectsTag],
    tag: "projects.create",
  }
) {}
