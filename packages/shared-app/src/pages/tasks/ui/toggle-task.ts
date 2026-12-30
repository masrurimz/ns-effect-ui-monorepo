import { TasksRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import {
  AlertsTag,
  ApiClient,
  ProjectsTag,
  TasksTag,
} from "../../../shared/api/index.ts";

export class ToggleTaskCommand extends UiRpc.CommandService<ToggleTaskCommand>()(
  "app/ToggleTask",
  {
    client: ApiClient,
    group: TasksRpc,
    invalidates: () => [TasksTag, AlertsTag, ProjectsTag],
    tag: "tasks.toggle",
  }
) {}
