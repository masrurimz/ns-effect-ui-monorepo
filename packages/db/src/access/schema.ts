import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "../auth/schema.ts";
import { orgs } from "../orgs/schema.ts";

export const seats = pgTable(
  "seats",
  {
    createdAt: timestamp("created_at").notNull().defaultNow(),
    id: text("id").notNull(),
    orgId: text("org_id").notNull(),
    roleKey: text("role_key").notNull(),
    tenantId: text("tenant_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    validFrom: timestamp("valid_from", { withTimezone: true })
      .notNull()
      .defaultNow(),
    validTo: timestamp("valid_to", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "seats_pkey" }),
    unique("seats_tenant_id_key").on(table.tenantId, table.id),
    uniqueIndex("seats_active_user_org_role_key")
      .on(table.tenantId, table.userId, table.orgId, table.roleKey)
      .where(sql`${table.validTo} IS NULL`),
    check(
      "seats_valid_range",
      sql`${table.validTo} IS NULL OR ${table.validTo} > ${table.validFrom}`
    ),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "seats_tenant_org_fkey",
    }),
    index("seats_tenant_user_idx").on(table.tenantId, table.userId),
    index("seats_tenant_org_idx").on(table.tenantId, table.orgId),
  ]
);

export const roleOverrides = pgTable(
  "role_overrides",
  {
    action: text("action").notNull(),
    orgId: text("org_id").notNull(),
    roleKey: text("role_key").notNull(),
    scope: text("scope").notNull(),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.tenantId, table.orgId, table.roleKey, table.action],
      name: "role_overrides_pkey",
    }),
    check(
      "role_overrides_scope",
      sql`${table.scope} IN ('self','own_org','subtree','tree')`
    ),
    check("role_overrides_role", sql`${table.roleKey} <> ''`),
    check(
      "role_overrides_locked",
      sql`${table.action} NOT IN ('org.create','org.move','org.kind.create','org.invite','org.role.edit','delegation.create') AND ${table.action} NOT LIKE 'org.seat.%'`
    ),
    foreignKey({
      columns: [table.tenantId, table.orgId],
      foreignColumns: [orgs.tenantId, orgs.id],
      name: "role_overrides_tenant_org_fkey",
    }),
    index("role_overrides_tenant_org_idx").on(table.tenantId, table.orgId),
  ]
);

export const agents = pgTable(
  "agents",
  {
    createdAt: timestamp("created_at").notNull().defaultNow(),
    disabledAt: timestamp("disabled_at"),
    id: text("id").notNull(),
    name: text("name").notNull(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.id], name: "agents_pkey" }),
    check("agents_id_prefix", sql`${table.id} LIKE 'agt\\_%' ESCAPE '\\'`),
  ]
);

export const agentCredentials = pgTable(
  "agent_credentials",
  {
    agentId: text("agent_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    disabledAt: timestamp("disabled_at"),
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.agentId],
      foreignColumns: [agents.tenantId, agents.id],
      name: "agent_credentials_agent_fkey",
    }),
    index("agent_credentials_agent_idx").on(table.tenantId, table.agentId),
  ]
);

export const agentDelegations = pgTable(
  "agent_delegations",
  {
    agentId: text("agent_id").notNull(),
    allowedActions: jsonb("allowed_actions")
      .notNull()
      .default(sql`'[]'::jsonb`),
    anchors: jsonb("anchors")
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    delegatingUserId: text("delegating_user_id")
      .notNull()
      .references(() => user.id),
    expiresAt: timestamp("expires_at").notNull(),
    id: text("id").primaryKey(),
    revokedAt: timestamp("revoked_at"),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    unique("agent_delegations_tenant_id_key").on(table.tenantId, table.id),
    foreignKey({
      columns: [table.tenantId, table.agentId],
      foreignColumns: [agents.tenantId, agents.id],
      name: "agent_delegations_agent_fkey",
    }),
    index("agent_delegations_agent_idx").on(table.agentId),
    index("agent_delegations_delegating_user_idx").on(table.delegatingUserId),
  ]
);

export const approvals = pgTable(
  "approvals",
  {
    action: text("action").notNull(),
    agentId: text("agent_id").notNull(),
    approverId: text("approver_id").references(() => user.id),
    consumedAt: timestamp("consumed_at"),
    context: jsonb("context")
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    delegationId: text("delegation_id").notNull(),
    digest: text("digest").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    hierarchy: text("hierarchy"),
    id: text("id").primaryKey(),
    resourceId: text("resource_id").notNull(),
    resourceType: text("resource_type").notNull(),
    status: text("status").notNull().default("pending"),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    unique("approvals_tenant_id_key").on(table.tenantId, table.id),
    check(
      "approvals_status",
      sql`${table.status} IN ('pending','consumed','revoked','expired')`
    ),
    foreignKey({
      columns: [table.tenantId, table.delegationId],
      foreignColumns: [agentDelegations.tenantId, agentDelegations.id],
      name: "approvals_delegation_fkey",
    }),
    index("approvals_agent_idx").on(table.agentId),
    index("approvals_approver_idx").on(table.approverId),
  ]
);

export const accessDecisions = pgTable(
  "access_decisions",
  {
    actChain: jsonb("act_chain")
      .notNull()
      .default(sql`'[]'::jsonb`),
    action: text("action").notNull(),
    actorId: text("actor_id").notNull(),
    after: jsonb("after"),
    approvalId: text("approval_id"),
    at: timestamp("at").notNull().defaultNow(),
    before: jsonb("before"),
    decision: text("decision").notNull(),
    id: text("id").primaryKey(),
    reasons: jsonb("reasons")
      .notNull()
      .default(sql`'[]'::jsonb`),
    resourceId: text("resource_id"),
    resourceType: text("resource_type"),
    subjectId: text("subject_id").notNull(),
    tenantId: text("tenant_id").notNull(),
  },
  (table) => [
    unique("access_decisions_tenant_id_key").on(table.tenantId, table.id),
    check(
      "access_decisions_decision",
      sql`${table.decision} IN ('allow','deny')`
    ),
    foreignKey({
      columns: [table.tenantId, table.approvalId],
      foreignColumns: [approvals.tenantId, approvals.id],
      name: "access_decisions_approval_fkey",
    }),
    index("access_decisions_tenant_subject_idx").on(
      table.tenantId,
      table.subjectId
    ),
    index("access_decisions_tenant_action_idx").on(
      table.tenantId,
      table.action
    ),
  ]
);
