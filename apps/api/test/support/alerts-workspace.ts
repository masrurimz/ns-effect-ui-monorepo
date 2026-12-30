import {
  Database,
  invoices,
  invites,
  orgKinds,
  orgPaths,
  orgs,
  seats,
  tasks,
  user,
} from "@ns-effect-ui/db";
import { DateTime, Effect } from "effect";
import * as Arr from "effect/Array";

export const alertsTenantId = "tenant";

export const otherTenantId = "tenant2";

export const alertsSince = DateTime.toDateUtc(
  DateTime.makeUnsafe("2020-01-01T00:00:00Z")
);

const past = DateTime.toDateUtc(DateTime.makeUnsafe("2020-01-02T00:00:00Z"));

const future = DateTime.toDateUtc(DateTime.makeUnsafe("2030-01-01T00:00:00Z"));

const task = (
  id: string,
  orgId: string,
  ownerId: string,
  ledgerPath: string,
  dueAt: Date | null,
  done = false
) => ({
  done,
  dueAt,
  id,
  ledgerPath,
  notes: "",
  orgId,
  ownerId,
  priority: "normal",
  startedAt: null,
  tag: "core",
  tenantId: alertsTenantId,
  title: id,
});

const invoice = (
  id: string,
  orgId: string,
  ledgerPath: string,
  status: string
) => ({
  amount: 1000,
  category: "materials",
  createdAt: past,
  decidedAt: status === "waiting" ? null : past,
  decidedBy: status === "waiting" ? null : "chair",
  description: id,
  id,
  issuedOn: "2020-01-01",
  ledgerPath,
  orgId,
  ownerId: "chair",
  status,
  supplier: `${id}-supplier`,
  tenantId: alertsTenantId,
  updatedAt: past,
});

const invite = (
  id: string,
  email: string,
  targetOrgId: string,
  expiresAt: Date,
  extra: {
    readonly usedAt?: Date | null;
    readonly revokedAt?: Date | null;
  } = {}
) => ({
  email,
  expiresAt,
  id,
  invitedBy: "chair",
  revokedAt: extra.revokedAt ?? null,
  roleKey: "member",
  targetOrgId,
  tenantId: alertsTenantId,
  tokenHash: `hash-${id}`,
  usedAt: extra.usedAt ?? null,
});

export const seedAlertsWorkspace = Effect.gen(function* seed() {
  const db = yield* Database;

  yield* db.withTenant(
    alertsTenantId,
    Effect.gen(function* seedTenant() {
      yield* db.insert(user).values(
        Arr.map(
          [
            "chair",
            "eastchair",
            "officer",
            "eastmember",
            "westmember",
            "dual",
            "lonely",
          ],
          (id) => ({
            email: `${id}@example.com`,
            emailVerified: true,
            id,
            name: id,
          })
        )
      );

      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId: alertsTenantId },
        { baseKind: "committee", id: "committee", tenantId: alertsTenantId },
        { baseKind: "team", id: "team", tenantId: alertsTenantId },
        { baseKind: "personal", id: "personal", tenantId: alertsTenantId },
      ]);

      yield* db.insert(orgs).values([
        {
          hue: "blue",
          id: alertsTenantId,
          kindId: "board",
          name: "Root",
          tenantId: alertsTenantId,
        },
        {
          hue: null,
          id: "east",
          kindId: "team",
          name: "East",
          tenantId: alertsTenantId,
        },
        {
          hue: null,
          id: "west",
          kindId: "team",
          name: "West",
          tenantId: alertsTenantId,
        },
      ]);

      yield* db.insert(orgPaths).values(
        Arr.flatMap([alertsTenantId, "east", "west"], (orgId) =>
          Arr.map(["ledger", "structure"], (hierarchy) => ({
            hierarchy,
            orgId,
            path:
              orgId === alertsTenantId
                ? alertsTenantId
                : `${alertsTenantId}.${orgId}`,
            tenantId: alertsTenantId,
          }))
        )
      );

      yield* db.insert(seats).values([
        {
          id: "seat-chair",
          orgId: alertsTenantId,
          roleKey: "chair",
          tenantId: alertsTenantId,
          userId: "chair",
          validFrom: alertsSince,
        },
        {
          id: "seat-eastchair",
          orgId: "east",
          roleKey: "chair",
          tenantId: alertsTenantId,
          userId: "eastchair",
          validFrom: alertsSince,
        },
        {
          id: "seat-officer",
          orgId: "east",
          roleKey: "officer",
          tenantId: alertsTenantId,
          userId: "officer",
          validFrom: alertsSince,
        },
        {
          id: "seat-eastmember",
          orgId: "east",
          roleKey: "member",
          tenantId: alertsTenantId,
          userId: "eastmember",
          validFrom: alertsSince,
        },
        {
          id: "seat-westmember",
          orgId: "west",
          roleKey: "member",
          tenantId: alertsTenantId,
          userId: "westmember",
          validFrom: alertsSince,
        },
        {
          id: "seat-dual-root",
          orgId: alertsTenantId,
          roleKey: "member",
          tenantId: alertsTenantId,
          userId: "dual",
          validFrom: alertsSince,
        },
        {
          id: "seat-dual-east",
          orgId: "east",
          roleKey: "chair",
          tenantId: alertsTenantId,
          userId: "dual",
          validFrom: alertsSince,
        },
      ]);

      yield* db
        .insert(tasks)
        .values([
          task(
            "task-due-east-mine",
            "east",
            "eastmember",
            `${alertsTenantId}.east`,
            past
          ),
          task(
            "task-due-east-other",
            "east",
            "officer",
            `${alertsTenantId}.east`,
            past
          ),
          task(
            "task-due-west",
            "west",
            "westmember",
            `${alertsTenantId}.west`,
            past
          ),
          task("task-due-root", alertsTenantId, "chair", alertsTenantId, past),
          task(
            "task-future-east",
            "east",
            "eastmember",
            `${alertsTenantId}.east`,
            future
          ),
          task(
            "task-done-east",
            "east",
            "eastmember",
            `${alertsTenantId}.east`,
            past,
            true
          ),
        ]);

      yield* db
        .insert(invoices)
        .values([
          invoice("inv-east-1", "east", `${alertsTenantId}.east`, "waiting"),
          invoice("inv-east-2", "east", `${alertsTenantId}.east`, "approved"),
          invoice("inv-west-1", "west", `${alertsTenantId}.west`, "waiting"),
        ]);

      yield* db.insert(invites).values([
        invite("invite-east", "new-east@example.com", "east", future),
        invite("invite-west", "new-west@example.com", "west", future),
        invite("invite-expired-east", "old@example.com", "east", past),
        invite("invite-used-east", "used@example.com", "east", future, {
          usedAt: past,
        }),
      ]);
    })
  );

  yield* db.withTenant(
    otherTenantId,
    Effect.gen(function* seedOtherTenant() {
      yield* db.insert(user).values([
        {
          email: "outsider@example.com",
          emailVerified: true,
          id: "outsider",
          name: "outsider",
        },
      ]);

      yield* db
        .insert(orgKinds)
        .values([{ baseKind: "board", id: "board", tenantId: otherTenantId }]);

      yield* db.insert(orgs).values([
        {
          hue: null,
          id: "root2",
          kindId: "board",
          name: "Other Root",
          tenantId: otherTenantId,
        },
      ]);

      yield* db.insert(orgPaths).values([
        {
          hierarchy: "ledger",
          orgId: "root2",
          path: "root2",
          tenantId: otherTenantId,
        },
        {
          hierarchy: "structure",
          orgId: "root2",
          path: "root2",
          tenantId: otherTenantId,
        },
      ]);

      yield* db.insert(seats).values([
        {
          id: "seat-outsider",
          orgId: "root2",
          roleKey: "chair",
          tenantId: otherTenantId,
          userId: "outsider",
          validFrom: alertsSince,
        },
      ]);

      yield* db.insert(tasks).values([
        {
          done: false,
          dueAt: past,
          id: "task-other-due",
          ledgerPath: "root2",
          notes: "",
          orgId: "root2",
          ownerId: "outsider",
          priority: "normal",
          startedAt: null,
          tag: "core",
          tenantId: otherTenantId,
          title: "task-other-due",
        },
      ]);

      yield* db.insert(invoices).values([
        {
          amount: 2000,
          category: "labour",
          createdAt: past,
          decidedAt: null,
          decidedBy: null,
          description: "inv-other-1",
          id: "inv-other-1",
          issuedOn: "2020-01-01",
          ledgerPath: "root2",
          orgId: "root2",
          ownerId: "outsider",
          status: "waiting",
          supplier: "other-supplier",
          tenantId: otherTenantId,
          updatedAt: past,
        },
      ]);
    })
  );
});
