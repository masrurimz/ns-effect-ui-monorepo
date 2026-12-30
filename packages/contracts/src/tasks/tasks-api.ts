import {
  ApprovalPending,
  Forbidden,
  TaskNotFound,
  TaskSchema,
  TenantSelectionRequired,
  UpdateTaskSchema,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

import { CreateTask, CurrentUserHttp } from "../current-user/current-user.ts";

const taskErrors = [TaskNotFound, Forbidden, TenantSelectionRequired] as const;

const writeErrors = [...taskErrors, ApprovalPending] as const;

export const TasksGroup = HttpApiGroup.make("tasks")
  .add(
    HttpApiEndpoint.get("list", "/tasks", {
      error: taskErrors,
      query: Schema.Struct({ orgId: Schema.optionalKey(Schema.String) }),
      success: Schema.Array(TaskSchema),
    })
  )
  .add(
    HttpApiEndpoint.post("create", "/tasks", {
      error: writeErrors,
      payload: CreateTask,
      success: TaskSchema,
    })
  )
  .add(
    HttpApiEndpoint.post("update", "/tasks/:id/update", {
      error: writeErrors,
      params: Schema.Struct({ id: Schema.String }),
      payload: UpdateTaskSchema,
      success: TaskSchema,
    })
  )
  .add(
    HttpApiEndpoint.post("toggle", "/tasks/:id/toggle", {
      error: writeErrors,
      params: Schema.Struct({ id: Schema.String }),
      success: TaskSchema,
    })
  )
  .add(
    HttpApiEndpoint.delete("remove", "/tasks/:id", {
      error: writeErrors,
      params: Schema.Struct({ id: Schema.String }),
    })
  )
  .middleware(CurrentUserHttp);
