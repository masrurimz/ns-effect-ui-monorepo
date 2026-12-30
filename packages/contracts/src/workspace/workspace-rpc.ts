import {
  ApprovalPending,
  DatabaseError,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
  UpdateWorkspaceSchema,
  WorkspaceSummarySchema,
  WorkspaceViewSchema,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CurrentUserRpc } from "../current-user/current-user.ts";

const writeErrors = Schema.Union([
  ApprovalPending,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
]);

export const WorkspaceRpc = RpcGroup.make(
  Rpc.make("workspace.get", {
    error: Schema.Union([DatabaseError, TenantSelectionRequired]),
    payload: Schema.Struct({}),
    success: WorkspaceViewSchema,
  }),
  Rpc.make("workspace.update", {
    error: writeErrors,
    payload: UpdateWorkspaceSchema,
    success: WorkspaceSummarySchema,
  })
).middleware(CurrentUserRpc);
