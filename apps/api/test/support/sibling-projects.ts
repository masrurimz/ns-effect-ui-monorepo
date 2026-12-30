import {
  Database,
  orgKinds,
  orgPaths,
  orgs,
  seats,
  tasks,
  user,
} from "@ns-effect-ui/db";
import { DateTime, Effect } from "effect";

export const siblingTenantId = "tenant";

export const siblingSince = DateTime.toDateUtc(
  DateTime.makeUnsafe("2020-01-01T00:00:00Z")
);

const siblingTask = (
  id: string,
  orgId: string,
  ownerId: string,
  ledgerPath: string
) => ({
  done: false,
  id,
  ledgerPath,
  notes: "",
  orgId,
  ownerId,
  priority: "normal",
  startedAt: null,
  tag: "core",
  tenantId: siblingTenantId,
  title: id,
});

export const seedSiblingProjects = Effect.gen(function* seed() {
  const db = yield* Database;

  yield* db.withTenant(
    siblingTenantId,
    Effect.gen(function* seedTenant() {
      yield* db.insert(user).values([
        {
          email: "chair@example.com",
          emailVerified: true,
          id: "chair",
          name: "chair",
        },
        {
          email: "officer@example.com",
          emailVerified: true,
          id: "officer",
          name: "officer",
        },
        {
          email: "eastmember@example.com",
          emailVerified: true,
          id: "eastmember",
          name: "eastmember",
        },
        {
          email: "westmember@example.com",
          emailVerified: true,
          id: "westmember",
          name: "westmember",
        },
        {
          email: "dual@example.com",
          emailVerified: true,
          id: "dual",
          name: "dual",
        },
      ]);

      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId: siblingTenantId },
        { baseKind: "committee", id: "committee", tenantId: siblingTenantId },
        { baseKind: "team", id: "team", tenantId: siblingTenantId },
        { baseKind: "personal", id: "personal", tenantId: siblingTenantId },
      ]);

      yield* db.insert(orgs).values([
        {
          id: "root",
          kindId: "board",
          name: "Root",
          tenantId: siblingTenantId,
        },
        { id: "east", kindId: "team", name: "East", tenantId: siblingTenantId },
        { id: "west", kindId: "team", name: "West", tenantId: siblingTenantId },
      ]);

      yield* db.insert(orgPaths).values([
        {
          hierarchy: "ledger",
          orgId: "root",
          path: "root",
          tenantId: siblingTenantId,
        },
        {
          hierarchy: "ledger",
          orgId: "east",
          path: "root.east",
          tenantId: siblingTenantId,
        },
        {
          hierarchy: "ledger",
          orgId: "west",
          path: "root.west",
          tenantId: siblingTenantId,
        },
        {
          hierarchy: "structure",
          orgId: "root",
          path: "root",
          tenantId: siblingTenantId,
        },
        {
          hierarchy: "structure",
          orgId: "east",
          path: "root.east",
          tenantId: siblingTenantId,
        },
        {
          hierarchy: "structure",
          orgId: "west",
          path: "root.west",
          tenantId: siblingTenantId,
        },
      ]);

      yield* db.insert(seats).values([
        {
          id: "seat-chair",
          orgId: "root",
          roleKey: "chair",
          tenantId: siblingTenantId,
          userId: "chair",
          validFrom: siblingSince,
        },
        {
          id: "seat-officer",
          orgId: "east",
          roleKey: "officer",
          tenantId: siblingTenantId,
          userId: "officer",
          validFrom: siblingSince,
        },
        {
          id: "seat-eastmember",
          orgId: "east",
          roleKey: "member",
          tenantId: siblingTenantId,
          userId: "eastmember",
          validFrom: siblingSince,
        },
        {
          id: "seat-westmember",
          orgId: "west",
          roleKey: "member",
          tenantId: siblingTenantId,
          userId: "westmember",
          validFrom: siblingSince,
        },
        {
          id: "seat-dual-root",
          orgId: "root",
          roleKey: "member",
          tenantId: siblingTenantId,
          userId: "dual",
          validFrom: siblingSince,
        },
        {
          id: "seat-dual-east",
          orgId: "east",
          roleKey: "chair",
          tenantId: siblingTenantId,
          userId: "dual",
          validFrom: siblingSince,
        },
      ]);

      yield* db
        .insert(tasks)
        .values([
          siblingTask("task-east-mine", "east", "eastmember", "root.east"),
          siblingTask("task-east-officer", "east", "officer", "root.east"),
          siblingTask("task-west", "west", "westmember", "root.west"),
          siblingTask("task-root", "root", "chair", "root"),
        ]);
    })
  );
});
