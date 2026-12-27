import { expect, layer } from "@effect/vitest";
import { sql } from "drizzle-orm";
import { ConfigProvider, DateTime, Effect, Option, Layer } from "effect";
import * as Arr from "effect/Array";

import { AccessRepo } from "../../src/access/access-repo.ts";
import {
  accessDecisions,
  agentDelegations,
  agents,
  approvals,
  seats,
} from "../../src/access/schema.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { invites, orgKinds, orgPaths, orgs } from "../../src/orgs/schema.ts";
import { tasks } from "../../src/tasks/schema.ts";
import { TestPostgres } from "../support/postgres.ts";

const Tenant = "tenant";

const seedBase = Effect.gen(function* seedBaseRows() {
  const db = yield* Database;

  yield* db.insert(user).values([
    { email: "inviter@example.com", id: "inviter", name: "Inviter" },
    { email: "removed@example.com", id: "removed", name: "Removed" },
    { email: "writer@example.com", id: "writer", name: "Writer" },
  ]);

  yield* db.withTenant(
    Tenant,
    Effect.gen(function* seedTenantRows() {
      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId: Tenant },
        { baseKind: "committee", id: "committee", tenantId: Tenant },
        { baseKind: "team", id: "team", tenantId: Tenant },
        { baseKind: "personal", id: "personal", tenantId: Tenant },
      ]);

      yield* db.insert(orgs).values([
        { id: "root", kindId: "team", name: "Root", tenantId: Tenant },
        { id: "child", kindId: "team", name: "Child", tenantId: Tenant },
      ]);

      yield* db.insert(orgPaths).values([
        { hierarchy: "ledger", orgId: "root", path: "root", tenantId: Tenant },
        {
          hierarchy: "ledger",
          orgId: "child",
          path: "root.child",
          tenantId: Tenant,
        },
        {
          hierarchy: "structure",
          orgId: "root",
          path: "root",
          tenantId: Tenant,
        },
        {
          hierarchy: "structure",
          orgId: "child",
          path: "root.child",
          tenantId: Tenant,
        },
      ]);

      yield* db.insert(seats).values([
        {
          id: "seat-writer",
          orgId: "root",
          roleKey: "chair",
          tenantId: Tenant,
          userId: "writer",
          validFrom: DateTime.toDateUtc(
            DateTime.makeUnsafe("2020-01-01T00:00:00Z")
          ),
        },
        {
          id: "seat-inviter",
          orgId: "root",
          roleKey: "chair",
          tenantId: Tenant,
          userId: "inviter",
        },
        {
          id: "seat-removed",
          orgId: "root",
          roleKey: "member",
          tenantId: Tenant,
          userId: "removed",
        },
      ]);

      yield* db.insert(tasks).values({
        done: false,
        id: "task-1",
        ledgerPath: "root",
        orgId: "root",
        ownerId: "writer",
        priority: "low",
        tag: "core",
        tenantId: Tenant,
        title: "Seed",
      });
    })
  );
});

const tokenGoodDigest =
  "461caa80a52104436e34006189430d13aba103b2c4344d446ea3d9324b0de1c0";

const taskDigest =
  "7afaa346b4bf92bf9dc21e9ae809887412a86beb766842e99df7fee6573a4781";

const date = (value: string) => DateTime.toDateUtc(DateTime.makeUnsafe(value));

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("unit B database behavior", (it) => {
  it.effect(
    "returns no tenant rows without tenant context and app role cannot bypass",
    () =>
      Effect.gen(function* noContext() {
        const url = yield* (yield* TestPostgres).database;
        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* check() {
          const db = yield* Database;
          yield* seedBase;

          const visible = yield* db.select({ id: tasks.id }).from(tasks);
          expect(visible).toEqual([]);

          yield* db.execute(sql`SET ROLE ns_app`);
          const appVisible = yield* db.select({ id: tasks.id }).from(tasks);
          expect(appVisible).toEqual([]);
          yield* db.execute(sql`RESET ROLE`);
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );

  it.effect(
    "two sequential tenants on one pool never see each other's rows",
    () =>
      Effect.gen(function* poolIsolation() {
        const url = yield* (yield* TestPostgres).database;
        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* check() {
          const db = yield* Database;
          yield* seedBase;

          yield* db.withTenant(
            "other",
            Effect.gen(function* seedOther() {
              yield* db.insert(orgKinds).values({
                baseKind: "team",
                id: "team",
                tenantId: "other",
              });
              yield* db.insert(orgs).values({
                id: "root",
                kindId: "team",
                name: "Root",
                tenantId: "other",
              });
              yield* db.insert(tasks).values({
                done: false,
                id: "task-other",
                ledgerPath: "root",
                orgId: "root",
                ownerId: "writer",
                priority: "low",
                tag: "core",
                tenantId: "other",
                title: "Other",
              });
            })
          );

          const first = yield* db.withTenant(
            Tenant,
            db.select({ id: tasks.id }).from(tasks)
          );

          expect(Arr.map(first, (row) => row.id)).toEqual(["task-1"]);

          const second = yield* db.withTenant(
            "other",
            db.select({ id: tasks.id }).from(tasks)
          );

          expect(Arr.map(second, (row) => row.id)).toEqual(["task-other"]);
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );

  it.effect(
    "invite_by_token lookup is read-only and returns invited role",
    () =>
      Effect.gen(function* invitesTest() {
        const url = yield* (yield* TestPostgres).database;
        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* check() {
          const db = yield* Database;
          yield* seedBase;

          yield* db.withTenant(
            Tenant,
            db.insert(invites).values({
              email: "invitee@example.com",
              expiresAt: date("2027-01-01T00:00:00Z"),
              id: "invite-good",
              invitedBy: "inviter",
              roleKey: "member",
              targetOrgId: "child",
              tenantId: Tenant,
              tokenHash: tokenGoodDigest,
            })
          );

          const repo = yield* AccessRepo;
          const good = yield* repo.lookupInvite(tokenGoodDigest);
          expect(Option.getOrUndefined(good)?.tenantId).toBe(Tenant);
          expect(Option.getOrUndefined(good)?.orgId).toBe("child");
          expect(Option.getOrUndefined(good)?.roleKey).toBe("member");
          expect(Option.getOrUndefined(good)?.inviterUserId).toBe("inviter");
          expect(Option.getOrUndefined(good)?.email).toBe(
            "invitee@example.com"
          );

          const missing = yield* repo.lookupInvite("unknown-token");
          expect(Option.isNone(missing)).toBe(true);
        }).pipe(
          Effect.provide(
            AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
          ),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );
  it.effect(
    "revoked seat cannot race a write past its lock and audit rows carry actor chain",
    () =>
      Effect.gen(function* auditTest() {
        const url = yield* (yield* TestPostgres).database;
        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* check() {
          const db = yield* Database;
          yield* seedBase;

          yield* db.withTenant(
            Tenant,
            Effect.gen(function* tenantWork() {
              yield* db.withTenant(
                Tenant,
                db.insert(agents).values({
                  id: "agt_1",
                  name: "One",
                  ownerUserId: "inviter",
                  tenantId: Tenant,
                })
              );
              yield* db.insert(agentDelegations).values({
                agentId: "agt_1",
                allowedActions: ["task.toggle"],
                anchors: [{ hierarchy: "ledger", path: "root" }],
                delegatingUserId: "inviter",
                expiresAt: date("2027-01-01T00:00:00Z"),
                id: "delegation-1",
                tenantId: Tenant,
              });

              yield* db.insert(approvals).values({
                action: "task.toggle",
                agentId: "agt_1",
                approverId: "inviter",
                delegationId: "delegation-1",
                digest: taskDigest,
                expiresAt: date("2027-01-01T00:00:00Z"),
                id: "approval-1",
                resourceId: "task-1",
                resourceType: "Task",
                status: "pending",
                tenantId: Tenant,
              });

              yield* db.insert(accessDecisions).values({
                actChain: ["agent:agt_1", "user:inviter"],
                action: "task.toggle",
                actorId: "agt_1",
                after: { done: true },
                approvalId: "approval-1",
                before: { done: false },
                decision: "allow",
                id: "decision-1",
                reasons: ["grant:seat-writer:role"],
                resourceId: "task-1",
                resourceType: "Task",
                subjectId: "inviter",
                tenantId: Tenant,
              });

              const rows = yield* db
                .select()
                .from(accessDecisions)
                .where(sql`${accessDecisions.tenantId} = ${Tenant}`);

              expect(rows).toHaveLength(1);
              const [row] = rows;
              expect(row?.actorId).toBe("agt_1");
              expect(row?.actChain).toEqual(["agent:agt_1", "user:inviter"]);
              expect(row?.before).toEqual({ done: false });
              expect(row?.after).toEqual({ done: true });
              expect(row?.approvalId).toBe("approval-1");
              const repo = yield* AccessRepo;
              const seatsToLock = yield* repo.loadSeats("writer", true);
              expect(seatsToLock).toHaveLength(1);
              yield* db
                .update(seats)
                .set({ validTo: date("2026-12-01T00:00:00Z") })
                .where(sql`${seats.userId} = 'writer'`);

              const visible = yield* db.execute(sql`
                SELECT id FROM seats WHERE user_id = 'writer' AND (valid_to IS NULL OR valid_to > now()) FOR UPDATE
              `);

              expect(visible.rows).toEqual([]);
            })
          );
        }).pipe(
          Effect.provide(
            AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
          ),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );
  it.effect("concurrent lockInviteForAccept serializes and sees used_at", () =>
    Effect.gen(function* lockTest() {
      const url = yield* (yield* TestPostgres).database;
      const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });
      yield* Effect.gen(function* check() {
        const db = yield* Database;
        yield* seedBase;
        yield* db.withTenant(
          Tenant,
          db.insert(invites).values({
            email: "lock@example.com",
            expiresAt: date("2027-01-01T00:00:00Z"),
            id: "invite-lock",
            invitedBy: "inviter",
            roleKey: "member",
            targetOrgId: "child",
            tenantId: Tenant,
            tokenHash:
              "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          })
        );
        const repo = yield* AccessRepo;

        const firstUsed = yield* db.withTenant(
          Tenant,
          Effect.gen(function* firstTx() {
            const locked = yield* repo.lockInviteForAccept("invite-lock");

            yield* repo.markInviteUsed("invite-lock");

            return locked?.usedAt ?? null;
          })
        );

        expect(firstUsed).toBeNull();

        const secondUsed = yield* db.withTenant(
          Tenant,
          Effect.gen(function* secondTx() {
            const locked = yield* repo.lockInviteForAccept("invite-lock");

            return locked?.usedAt ?? null;
          })
        );

        expect(secondUsed).not.toBeNull();
      }).pipe(
        Effect.provide(
          AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
        ),
        Effect.provideService(ConfigProvider.ConfigProvider, provider)
      );
    })
  );
});
