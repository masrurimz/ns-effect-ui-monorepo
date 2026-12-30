import { TasksRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import {
  AlertsTag,
  ApiClient,
  ProjectsTag,
  TasksTag,
} from "../../../shared/api/index.ts";

export class DeleteTaskCommand extends UiRpc.CommandService<DeleteTaskCommand>()(
  "app/DeleteTask",
  {
    client: ApiClient,
    group: TasksRpc,
    invalidates: () => [TasksTag, AlertsTag, ProjectsTag],
    tag: "tasks.delete",
  }
) {}
