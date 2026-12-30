import { TasksRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";
import { ApiClient } from "./api-client.ts";
import { ProjectsTag } from "./projects-query.ts";
import { TasksTag } from "./tasks-query.ts";

export class CreateTaskCommand extends UiRpc.CommandService<CreateTaskCommand>()(
  "app/CreateTask",
  {
    client: ApiClient,
    group: TasksRpc,
    invalidates: () => [TasksTag, AlertsTag, ProjectsTag],
    tag: "tasks.create",
  }
) {}
