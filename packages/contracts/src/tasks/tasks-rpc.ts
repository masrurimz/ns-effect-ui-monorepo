import {
  ApprovalPending,
  Forbidden,
  TaskNotFound,
  TaskSchema,
  TenantSelectionRequired,
  UpdateTaskSchema,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CreateTask, CurrentUserRpc } from "../current-user/current-user.ts";

const errors = Schema.Union([TaskNotFound, Forbidden, TenantSelectionRequired]);

const writeErrors = Schema.Union([
  TaskNotFound,
  Forbidden,
  TenantSelectionRequired,
  ApprovalPending,
]);

export const TasksRpc = RpcGroup.make(
  Rpc.make("tasks.list", {
    error: errors,
    payload: Schema.Struct({ orgId: Schema.optionalKey(Schema.String) }),
    success: Schema.Array(TaskSchema),
  }),
  Rpc.make("tasks.create", {
    error: writeErrors,
    payload: CreateTask,
    success: TaskSchema,
  }),
  Rpc.make("tasks.update", {
    error: writeErrors,
    payload: UpdateTaskSchema,
    success: TaskSchema,
  }),
  Rpc.make("tasks.toggle", {
    error: writeErrors,
    payload: Schema.Struct({ id: Schema.String }),
    success: TaskSchema,
  }),
  Rpc.make("tasks.delete", {
    error: writeErrors,
    payload: Schema.Struct({ id: Schema.String }),
  })
).middleware(CurrentUserRpc);
