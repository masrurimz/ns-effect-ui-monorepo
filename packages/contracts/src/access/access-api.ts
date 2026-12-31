import {
  Forbidden,
  GrantsSchema,
  NotFound,
  TenantSelectionRequired,
  WorkspaceSummarySchema,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

import { CurrentUserHttp } from "../current-user/current-user.ts";
import { InviteMailFailed } from "../invite-mail-failed.ts";
import { InviteRejected } from "../invite-rejected.ts";

export const MemberSummarySchema = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
  roleKey: Schema.String,
  userId: Schema.String,
});

export const InvitePlaceSchema = Schema.Struct({
  assignableRoles: Schema.Array(Schema.String),
  name: Schema.String,
  orgId: Schema.String,
});

export const MembersViewSchema = Schema.Struct({
  assignableRoles: Schema.Array(Schema.String),
  canInvite: Schema.Boolean,
  invitePlaces: Schema.Array(InvitePlaceSchema),
  members: Schema.Array(MemberSummarySchema),
  myRoleKey: Schema.String,
});

export const PendingInviteSchema = Schema.Struct({
  email: Schema.String,
  expiresAt: Schema.DateTimeUtc,
  id: Schema.String,
  roleKey: Schema.String,
});

export const WaitingInviteSchema = Schema.Struct({
  ...PendingInviteSchema.fields,
  place: Schema.String,
});

export const InviteRoleSchema = Schema.Literals(["chair", "member", "officer"]);

export type InviteRole = typeof InviteRoleSchema.Type;

export const CreateInvitePayload = Schema.Struct({
  email: Schema.String.pipe(
    Schema.check(Schema.isPattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/u))
  ),
  orgId: Schema.optionalKey(Schema.String),
  roleKey: InviteRoleSchema,
});

export const AcceptInvitePayload = Schema.Struct({
  token: Schema.String,
});

export const AcceptedInviteSchema = Schema.Struct({
  orgId: Schema.String,
  roleKey: Schema.String,
  tenantId: Schema.String,
});

export const InvitePreviewSchema = Schema.Struct({
  email: Schema.String,
  roleKey: Schema.String,
  status: Schema.Literals([
    "pending",
    "expired",
    "used",
    "revoked",
    "not-found",
  ]),
  tenantId: Schema.String,
  workspaceName: Schema.String,
});

export const AccessGroup = HttpApiGroup.make("access")
  .add(
    HttpApiEndpoint.get("grants", "/access/grants", {
      error: [TenantSelectionRequired],
      success: GrantsSchema,
    })
  )
  .add(
    HttpApiEndpoint.get("workspaces", "/access/workspaces", {
      error: [Forbidden],
      success: Schema.Array(WorkspaceSummarySchema),
    })
  )
  .add(
    HttpApiEndpoint.get("members", "/access/members", {
      error: [Forbidden, TenantSelectionRequired],
      success: MembersViewSchema,
    })
  )
  .add(
    HttpApiEndpoint.post("createInvite", "/access/invites", {
      error: [
        Forbidden,
        InviteRejected,
        InviteMailFailed,
        NotFound,
        TenantSelectionRequired,
      ],
      payload: CreateInvitePayload,
      success: PendingInviteSchema,
    })
  )
  .add(
    HttpApiEndpoint.get("listInvites", "/access/invites", {
      error: [Forbidden, NotFound, TenantSelectionRequired],
      success: Schema.Array(WaitingInviteSchema),
    })
  )
  .add(
    HttpApiEndpoint.delete("revokeInvite", "/access/invites/:id", {
      error: [Forbidden, InviteRejected, NotFound, TenantSelectionRequired],
      params: Schema.Struct({ id: Schema.String }),
      success: Schema.Boolean,
    })
  )
  .add(
    HttpApiEndpoint.post("acceptInvite", "/access/invites/accept", {
      error: [Forbidden, InviteRejected],
      payload: AcceptInvitePayload,
      success: AcceptedInviteSchema,
    })
  )
  .middleware(CurrentUserHttp);

export const InvitePreviewGroup = HttpApiGroup.make("invite-preview").add(
  HttpApiEndpoint.get("previewInvite", "/access/invites/preview", {
    query: Schema.Struct({ token: Schema.String }),
    success: Schema.NullOr(InvitePreviewSchema),
  })
);
