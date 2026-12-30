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

export const invoices = pgTable(
  "invoices",
  {
    amount: bigint("amount", { mode: "number" }).notNull(),
    category: text("category").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: text("decided_by"),
    description: text("description").notNull(),
    id: text("id").notNull(),
    issuedOn: date("issued_on").notNull(),
    ledgerPath: text("ledger_path").notNull(),
    orgId: text("org_id").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id),
    status: text("status").notNull(),
    supplier: text("supplier").notNull(),
    tenantId: text("tenant_id").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "invoices_pkey" }),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "invoices_tenant_org_fkey",
    }),
    foreignKey({
      columns: [table.decidedBy],
      foreignColumns: [user.id],
      name: "invoices_decided_by_user_fkey",
    }),
    index("invoices_tenant_org_idx").on(table.tenantId, table.orgId),
    index("invoices_ledger_path_idx").on(table.ledgerPath),
    index("invoices_tenant_ledger_path_idx").on(
      table.tenantId,
      table.ledgerPath
    ),
    check(
      "invoices_category",
      sql`${table.category} IN ('materials', 'labour')`
    ),
    check(
      "invoices_status",
      sql`${table.status} IN ('waiting', 'approved', 'rejected')`
    ),
    check(
      "invoices_amount_positive",
      sql`${table.amount} > 0 AND ${table.amount} <= 9007199254740991`
    ),
    check(
      "invoices_decision",
      sql`(${table.status} = 'waiting' AND ${table.decidedBy} IS NULL AND ${table.decidedAt} IS NULL) OR (${table.status} IN ('approved', 'rejected') AND ${table.decidedBy} IS NOT NULL AND ${table.decidedAt} IS NOT NULL)`
    ),
  ]
);
