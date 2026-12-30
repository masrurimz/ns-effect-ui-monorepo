import { ProjectsRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";
import { ApiClient } from "./api-client.ts";
import { ProjectsTag } from "./projects-query.ts";
import { TasksTag } from "./tasks-query.ts";

export class ArchiveProjectCommand extends UiRpc.CommandService<ArchiveProjectCommand>()(
  "app/ArchiveProject",
  {
    client: ApiClient,
    group: ProjectsRpc,
    invalidates: () => [ProjectsTag, TasksTag, AlertsTag],
    tag: "projects.archive",
  }
) {}
