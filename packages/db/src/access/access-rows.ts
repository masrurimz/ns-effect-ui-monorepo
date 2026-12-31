import type { Override, Placement, Seat } from "@ns-effect-ui/domain";
import { orgId, roleName, seatId, subjectId } from "@ns-effect-ui/domain";
import { DateTime, Schema } from "effect";

import type { roleOverrides, seats } from "./schema.ts";

export const seatWindow = (row: {
  readonly validFrom: Date;
  readonly validTo: Date | null;
  readonly orgEndsAt: Date | null;
}): Pick<Seat, "validFrom" | "validTo" | "orgEndsAt"> => ({
  orgEndsAt:
    row.orgEndsAt === null
      ? undefined
      : DateTime.makeUnsafe(row.orgEndsAt.toISOString()),
  validFrom: DateTime.makeUnsafe(row.validFrom.toISOString()),
  validTo:
    row.validTo === null
      ? undefined
      : DateTime.makeUnsafe(row.validTo.toISOString()),
});

export const toSeat = (
  row: typeof seats.$inferSelect,
  placements: readonly Placement[],
  orgEndsAt: Date | null
): Seat => ({
  ...seatWindow({ ...row, orgEndsAt }),
  id: seatId(row.id),
  orgId: orgId(row.orgId),
  placements,
  role: roleName(row.roleKey),
  userId: subjectId(row.userId),
});

export const scopeOf = (value: string): Override["scope"] | undefined => {
  if (
    value === "self" ||
    value === "own_org" ||
    value === "subtree" ||
    value === "tree"
  ) {
    return value;
  }

  return undefined;
};

export const toOverride = (
  row: typeof roleOverrides.$inferSelect
): Override | undefined => {
  const scope = scopeOf(row.scope);

  if (scope === undefined) {
    return undefined;
  }

  return {
    action: row.action,
    orgId: orgId(row.orgId),
    role: roleName(row.roleKey),
    scope,
  };
};

export const TenantMemberRow = Schema.Struct({
  org_ends_at: Schema.NullOr(Schema.Date),
  org_id: Schema.NullOr(Schema.String),
  role_key: Schema.NullOr(Schema.String),
  tenant_id: Schema.String,
  valid_from: Schema.NullOr(Schema.Date),
  valid_to: Schema.NullOr(Schema.Date),
});

export const InviteLookupRow = Schema.Struct({
  email: Schema.String,
  expires_at: Schema.Date,
  id: Schema.String,
  inviter_user_id: Schema.String,
  org_id: Schema.String,
  revoked_at: Schema.NullOr(Schema.Date),
  role_key: Schema.String,
  tenant_id: Schema.String,
  used_at: Schema.NullOr(Schema.Date),
});

export interface InviteLookup {
  readonly id: string;
  readonly tenantId: string;
  readonly orgId: string;
  readonly roleKey: string;
  readonly inviterUserId: string;
  readonly email: string;
  readonly expiresAt: Date;
  readonly usedAt: Date | null;
  readonly revokedAt: Date | null;
}

export interface TenantMemberSummary {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
  readonly roleKey: string;
}

export interface PendingInviteRow {
  readonly id: string;
  readonly place: string;
  readonly email: string;
  readonly roleKey: string;
  readonly expiresAt: Date;
}

export interface InviteRow {
  readonly id: string;
  readonly tenantId: string;
  readonly targetOrgId: string;
  readonly roleKey: string;
  readonly invitedBy: string;
  readonly email: string;
  readonly expiresAt: Date;
  readonly usedAt: Date | null;
  readonly revokedAt: Date | null;
}
