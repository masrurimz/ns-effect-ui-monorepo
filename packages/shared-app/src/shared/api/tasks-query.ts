import { TasksRpc } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { ApiClient } from "./api-client.ts";

export const TasksTag = Query.Tag("app/tasks");

export class TasksQuery extends UiRpc.QueryService<TasksQuery>()("app/Tasks", {
  args: { tenantId: Schema.String },
  client: ApiClient,
  group: TasksRpc,
  request: () => ({}),
  staleTime: "30 seconds",
  tag: "tasks.list",
  tags: [TasksTag],
}) {}
