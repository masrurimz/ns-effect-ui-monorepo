import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "../auth/schema.ts";
import { orgs } from "../orgs/schema.ts";

export const projects = pgTable(
  "projects",
  {
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    budget: bigint("budget", { mode: "number" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    endsOn: date("ends_on"),
    ledgerPath: text("ledger_path").notNull(),
    note: text("note").notNull().default(""),
    orgId: text("org_id").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id),
    startsOn: date("starts_on"),
    tenantId: text("tenant_id").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.tenantId, table.orgId],
      name: "projects_pkey",
    }),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "projects_tenant_org_fkey",
    }),
    index("projects_tenant_org_idx").on(table.tenantId, table.orgId),
    index("projects_ledger_path_idx").on(table.ledgerPath),
    index("projects_tenant_ledger_path_idx").on(
      table.tenantId,
      table.ledgerPath
    ),
    check(
      "projects_budget_non_negative",
      sql`${table.budget} IS NULL OR ${table.budget} >= 0`
    ),
    check(
      "projects_date_range",
      sql`${table.startsOn} IS NULL OR ${table.endsOn} IS NULL OR ${table.endsOn} >= ${table.startsOn}`
    ),
  ]
);
