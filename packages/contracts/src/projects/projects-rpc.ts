import {
  ApprovalPending,
  CreateProjectSchema,
  Forbidden,
  NotFound,
  ProjectSummarySchema,
  TenantSelectionRequired,
  UpdateProjectSchema,
  ValidationError,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CurrentUserRpc } from "../current-user/current-user.ts";

const errors = Schema.Union([Forbidden, NotFound, TenantSelectionRequired]);

const writeErrors = Schema.Union([
  ApprovalPending,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
  ValidationError,
]);

export const ProjectsRpc = RpcGroup.make(
  Rpc.make("projects.list", {
    error: errors,
    success: Schema.Array(ProjectSummarySchema),
  }),
  Rpc.make("projects.create", {
    error: writeErrors,
    payload: CreateProjectSchema,
    success: ProjectSummarySchema,
  }),
  Rpc.make("projects.update", {
    error: writeErrors,
    payload: UpdateProjectSchema,
    success: ProjectSummarySchema,
  }),
  Rpc.make("projects.archive", {
    error: writeErrors,
    payload: Schema.Struct({ id: Schema.String }),
    success: Schema.Boolean,
  })
).middleware(CurrentUserRpc);
