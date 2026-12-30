import { sql } from "drizzle-orm";
import {
  bytea,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "../auth/schema.ts";
import { orgs } from "../orgs/schema.ts";

export const files = pgTable(
  "files",
  {
    bytes: bytea("bytes").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    id: text("id").notNull(),
    ledgerPath: text("ledger_path").notNull(),
    mime: text("mime").notNull(),
    name: text("name").notNull(),
    orgId: text("org_id").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id),
    size: integer("size").notNull(),
    tenantId: text("tenant_id").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "files_pkey" }),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "files_tenant_org_fkey",
    }),
    index("files_tenant_org_idx").on(table.tenantId, table.orgId),
    index("files_ledger_path_idx").on(table.ledgerPath),
    index("files_tenant_ledger_path_idx").on(table.tenantId, table.ledgerPath),
    check("files_size_max", sql`${table.size} <= 5242880`),
    check("files_size_non_negative", sql`${table.size} >= 0`),
  ]
);
