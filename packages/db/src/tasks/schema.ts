import {
  boolean,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { orgs } from "../orgs/schema.ts";

export const tasks = pgTable(
  "tasks",
  {
    createdAt: timestamp("created_at").notNull().defaultNow(),
    done: boolean("done").notNull().default(false),
    dueAt: timestamp("due_at", { withTimezone: true }),
    id: text("id").notNull(),
    ledgerPath: text("ledger_path").notNull(),
    notes: text("notes").notNull().default(""),
    orgId: text("org_id").notNull(),
    ownerId: text("owner_id").notNull(),
    priority: text("priority").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    tag: text("tag").notNull(),
    tenantId: text("tenant_id").notNull(),
    title: text("title").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "tasks_pkey" }),
    unique("tasks_tenant_id_key").on(table.tenantId, table.id),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "tasks_tenant_org_fkey",
    }),
    index("tasks_tenant_org_idx").on(table.tenantId, table.orgId),
    index("tasks_ledger_path_idx").on(table.ledgerPath),
    index("tasks_tenant_ledger_path_idx").on(table.tenantId, table.ledgerPath),
  ]
);
