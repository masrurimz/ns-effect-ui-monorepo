import { HueSchema } from "@ns-effect-ui/domain";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  timestamp,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "../auth/schema.ts";

export const orgs = pgTable(
  "orgs",
  {
    endsAt: timestamp("ends_at", { withTimezone: true }),
    hue: text("hue", { enum: HueSchema.literals }),
    id: text("id").notNull(),
    kindId: text("kind_id").notNull(),
    name: text("name"),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "orgs_pkey" }),
    unique("orgs_tenant_id_key").on(table.tenantId, table.id),
    check("orgs_id_format", sql`${table.id} ~ '^[a-z0-9]+$'`),
    check(
      "orgs_hue",
      sql`${table.hue} IS NULL OR ${table.hue} IN ('blue', 'honey', 'indigo', 'plum', 'slate', 'violet')`
    ),
    index("orgs_tenant_idx").on(table.tenantId),
  ]
);

export const orgKinds = pgTable(
  "org_kinds",
  {
    baseKind: text("base_kind").notNull(),
    id: text("id").notNull(),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "org_kinds_pkey" }),
    check("org_kinds_id_format", sql`${table.id} ~ '^[a-z0-9]+$'`),
    check(
      "org_kinds_base_kind",
      sql`${table.baseKind} IN ('board','committee','team','personal')`
    ),
  ]
);

export const orgPaths = pgTable(
  "org_paths",
  {
    hierarchy: text("hierarchy").notNull(),
    orgId: text("org_id").notNull(),
    path: text("path").notNull(),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.tenantId, table.hierarchy, table.orgId],
      name: "org_paths_pkey",
    }),
    unique("org_paths_path_key").on(
      table.tenantId,
      table.hierarchy,
      table.path
    ),
    check(
      "org_paths_path_format",
      sql`${table.path} ~ '^[a-z0-9]+(\.[a-z0-9]+)*$'`
    ),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "org_paths_org_fkey",
    }),
    index("org_paths_path_idx").on(table.tenantId, table.hierarchy, table.path),
  ]
);

export const invites = pgTable(
  "invites",
  {
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    email: text("email").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    id: text("id").primaryKey(),
    invitedBy: text("invited_by")
      .notNull()
      .references(() => user.id),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    roleKey: text("role_key").notNull(),
    targetOrgId: text("target_org_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [
    unique("invites_tenant_id_key").on(table.tenantId, table.id),
    check("invites_role_key", sql`${table.roleKey} <> ''`),
    foreignKey({
      columns: [table.tenantId, table.targetOrgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "invites_target_org_fkey",
    }),
    index("invites_tenant_email_idx").on(table.tenantId, table.email),
    uniqueIndex("invites_pending_tenant_email_key")
      .on(table.tenantId, table.email)
      .where(sql`${table.usedAt} IS NULL AND ${table.revokedAt} IS NULL`),
  ]
);
