import {
  boolean,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "../auth/schema.ts";

export const userAlerts = pgTable(
  "user_alerts",
  {
    createdAt: timestamp("created_at").notNull().defaultNow(),
    id: text("id").notNull(),
    invoices: boolean("invoices").notNull().default(true),
    invites: boolean("invites").notNull().default(true),
    tasksDue: boolean("tasks_due").notNull().default(true),
    tenantId: text("tenant_id").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
  },
  (table) => [
    primaryKey({
      columns: [table.tenantId, table.userId],
      name: "user_alerts_pkey",
    }),
  ]
);
