import { TasksRpc } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const TasksTag = Query.Tag("app/tasks");

export class TasksQuery extends UiRpc.QueryService<TasksQuery>()("app/Tasks", {
  args: { orgId: Schema.optionalKey(Schema.String), tenantId: Schema.String },
  client: ApiClient,
  group: TasksRpc,
  request: ({ orgId }) => ({
    payload: orgId === undefined ? {} : { orgId },
  }),
  staleTime: "30 seconds",
  tag: "tasks.list",
  tags: [TasksTag, UserScopedTag],
}) {}
