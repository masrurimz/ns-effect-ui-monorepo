import {
  ApprovalPending,
  Forbidden,
  NotFound,
  TeamAddSchema,
  TeamInviteSchema,
  TeamRemoveSchema,
  TeamSetRoleSchema,
  TeamViewSchema,
  TenantSelectionRequired,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CurrentUserRpc } from "../current-user/current-user.ts";
import { InviteMailFailed } from "../invite-mail-failed.ts";
import { InviteRejected } from "../invite-rejected.ts";

const errors = Schema.Union([Forbidden, NotFound, TenantSelectionRequired]);

const writeErrors = Schema.Union([
  ApprovalPending,
  Forbidden,
  NotFound,
  TenantSelectionRequired,
]);

const inviteErrors = Schema.Union([
  ApprovalPending,
  Forbidden,
  InviteMailFailed,
  InviteRejected,
  NotFound,
  TenantSelectionRequired,
]);

export const TeamRpc = RpcGroup.make(
  Rpc.make("team.list", {
    error: errors,
    payload: Schema.Struct({ orgId: Schema.String }),
    success: TeamViewSchema,
  }),
  Rpc.make("team.add", {
    error: writeErrors,
    payload: TeamAddSchema,
    success: Schema.Boolean,
  }),
  Rpc.make("team.setRole", {
    error: writeErrors,
    payload: TeamSetRoleSchema,
    success: Schema.Boolean,
  }),
  Rpc.make("team.remove", {
    error: writeErrors,
    payload: TeamRemoveSchema,
    success: Schema.Boolean,
  }),
  Rpc.make("team.invite", {
    error: inviteErrors,
    payload: TeamInviteSchema,
    success: Schema.Boolean,
  })
).middleware(CurrentUserRpc);
