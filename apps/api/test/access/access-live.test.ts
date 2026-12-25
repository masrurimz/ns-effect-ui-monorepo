import { expect, layer } from "@effect/vitest";
import { Access, Invites } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  Database,
  accessDecisions,
  agentDelegations,
  agents,
  invites,
  orgKinds,
  orgPaths,
  orgs,
  scopeWhere,
  seats,
  tasks,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import type { ScopeFilter } from "@ns-effect-ui/domain";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq, inArray, sql } from "drizzle-orm";
import {
  ConfigProvider,
  DateTime,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Predicate,
  Schema,
} from "effect";
import { Digest, SecureRandom } from "effect/crypto";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import { InvitesLive } from "../../src/access/invites-live.ts";

const expectPending = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "ApprovalPending"),
      (failure) => failure
    )
  );

const tenantId = "tenant";

const currentSubjectLive = (userId: string) =>
  Layer.effect(
    CurrentSubject,
    Effect.gen(function* loadCurrentSubject() {
      const db = yield* Database;

      const subject = yield* db.withTenant(
        tenantId,
        Effect.gen(function* loadSubject() {
          const repo = yield* AccessRepo;
          const [loaded] = yield* repo.loadSubjects([userId]);

          return loaded ?? userSubject(userId);
        })
      );

      return CurrentSubject.of({ subject, tenantId });
    })
  ).pipe(Layer.provide(Layer.merge(AccessRepo.layer, Database.layer)));

const accessAs = (userId: string) =>
  AccessLive.pipe(
    Layer.provide(AccessRepo.layer),
    Layer.provide(SecureRandom.layerWebCrypto),
    Layer.provide(Digest.layerWebCrypto),
    Layer.provide(Mailer.layerTest([])),
    Layer.provide(currentSubjectLive(userId))
  );

const asUser = <A, E, R>(
  userId: string,
  operation: (access: Access["Service"]) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* runAs() {
    const access = yield* Access;

    return yield* operation(access);
  }).pipe(Effect.provide(accessAs(userId)));

const invitesAs = (userId: string) =>
  InvitesLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        AccessRepo.layer,
        SecureRandom.layerWebCrypto,
        Digest.layerWebCrypto,
        Layer.succeed(CurrentUser, { id: userId })
      )
    ),
    Layer.provide(Database.layer)
  );

const asInvites = <A, E, R>(
  userId: string,
  operation: (invites: Invites["Service"]) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* runAsInvites() {
    const svc = yield* Invites;

    return yield* operation(svc);
  }).pipe(Effect.provide(invitesAs(userId)));

const inTree = <A, E>(self: Effect.Effect<A, E, Database>) =>
  Effect.gen(function* withDatabase() {
    const url = yield* (yield* TestPostgres).database;
    const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

    return yield* self.pipe(
      Effect.provide(Database.layer),
      Effect.provideService(ConfigProvider.ConfigProvider, provider)
    );
  });

const acceptInviteAs = (userId: string) =>
  asInvites(userId, (svc) =>
    svc.acceptInvite({
      email: "invitee@example.com",
      tokenHash: "c".repeat(64),
      userId,
    })
  );

const eitherOf = <E, R>(effect: Effect.Effect<void, E, R>) =>
  Effect.match(effect, {
    onFailure: (error) => ({ error, failed: true as const }),
    onSuccess: () => ({ failed: false as const }),
  });

const TaskResource = Schema.Struct({
  facts: Schema.Struct({ done: Schema.Boolean }),
});

const TaskFact = Schema.Struct({ done: Schema.Boolean });

const task = (
  id: string,
  orgId: string,
  ownerId: string,
  ledgerPath: string
) => ({
  done: false,
  id,
  ledgerPath,
  orgId,
  ownerId,
  priority: "low",
  tag: "core",
  tenantId,
  title: id,
});

const since = DateTime.toDateUtc(DateTime.makeUnsafe("2020-01-01T00:00:00Z"));

const seedTree = Effect.gen(function* seedTree() {
  const db = yield* Database;

  yield* db.withTenant(
    tenantId,
    Effect.gen(function* seedTenant() {
      yield* db.insert(user).values(
        [
          "agent-1",
          "chair",
          "eastmember",
          "invitee",
          "inviter",
          "westmember",
        ].map((id) => ({
          email: `${id}@example.com`,
          id,
          name: id,
        }))
      );

      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId },
        { baseKind: "committee", id: "committee", tenantId },
        { baseKind: "team", id: "team", tenantId },
        { baseKind: "personal", id: "personal", tenantId },
      ]);

      yield* db.insert(orgs).values([
        { id: "root", kindId: "board", name: "Root", tenantId },
        { id: "east", kindId: "team", name: "East", tenantId },
        { id: "west", kindId: "team", name: "West", tenantId },
      ]);

      yield* db.insert(orgPaths).values([
        { hierarchy: "ledger", orgId: "root", path: "root", tenantId },
        { hierarchy: "ledger", orgId: "east", path: "root.east", tenantId },
        { hierarchy: "ledger", orgId: "west", path: "root.west", tenantId },
        { hierarchy: "structure", orgId: "root", path: "root", tenantId },
        { hierarchy: "structure", orgId: "east", path: "root.east", tenantId },
        { hierarchy: "structure", orgId: "west", path: "root.west", tenantId },
      ]);

      yield* db.insert(agents).values({
        id: "agt_agent-1",
        name: "agent-1",
        ownerUserId: "chair",
        tenantId,
      });

      yield* db.insert(seats).values([
        {
          id: "seat-chair",
          orgId: "root",
          roleKey: "chair",
          tenantId,
          userId: "chair",
          validFrom: since,
        },
        {
          id: "seat-east",
          orgId: "east",
          roleKey: "member",
          tenantId,
          userId: "eastmember",
          validFrom: since,
        },
        {
          id: "seat-west",
          orgId: "west",
          roleKey: "member",
          tenantId,
          userId: "westmember",
          validFrom: since,
        },
      ]);

      yield* db
        .insert(tasks)
        .values([
          task("task-east-mine", "east", "eastmember", "root.east"),
          task("task-east-other", "east", "someone", "root.east"),
          task("task-west", "west", "westmember", "root.west"),
        ]);
    })
  );
});

const markDone = (id: string) =>
  Effect.gen(function* setTaskDone() {
    const db = yield* Database;

    yield* db.update(tasks).set({ done: true }).where(eq(tasks.id, id));
  });

const markUndone = (id: string) =>
  Effect.gen(function* setTaskUndone() {
    const db = yield* Database;

    yield* db.update(tasks).set({ done: false }).where(eq(tasks.id, id));
  });

const toggleMany = (before: readonly { readonly id: string }[]) =>
  Effect.gen(function* toggleRows() {
    const db = yield* Database;

    const rows = yield* db
      .update(tasks)
      .set({ done: true })
      .where(
        inArray(
          tasks.id,
          before.map((row) => row.id)
        )
      )
      .returning({ done: tasks.done, id: tasks.id });

    return rows.map((row) => ({ after: row, id: row.id }));
  });

const taskDone = (id: string) =>
  Effect.gen(function* readTaskDone() {
    const db = yield* Database;

    return yield* db.withTenant(
      tenantId,
      Effect.gen(function* selectDone() {
        const [row] = yield* db
          .select({ done: tasks.done })
          .from(tasks)
          .where(eq(tasks.id, id));

        return row?.done;
      })
    );
  });

const auditRows = Effect.gen(function* readAuditRows() {
  const db = yield* Database;

  return yield* db.withTenant(
    tenantId,
    Effect.gen(function* selectAudit() {
      const rows = yield* db.select().from(accessDecisions);

      return rows
        .map((row) => ({
          action: row.action,
          decision: row.decision,
          reasons: row.reasons,
          resourceId: row.resourceId,
          resourceType: row.resourceType,
          subjectId: row.subjectId,
        }))
        .toSorted((a, b) =>
          (a.resourceId ?? "").localeCompare(b.resourceId ?? "")
        );
    })
  );
});

const auditActorRows = Effect.gen(function* readAuditActorRows() {
  const db = yield* Database;

  return yield* db.withTenant(
    tenantId,
    Effect.gen(function* selectActorRows() {
      const rows = yield* db.select().from(accessDecisions);

      return rows
        .filter(
          (row) => row.action === "task.toggle" && row.decision === "allow"
        )
        .map((row) => ({
          actChain: row.actChain,
          actorId: row.actorId,
          approvalId: row.approvalId,
          subjectId: row.subjectId,
        }));
    })
  );
});

const auditValues = Effect.gen(function* readAuditValues() {
  const db = yield* Database;

  return yield* db.withTenant(
    tenantId,
    Effect.gen(function* selectAuditValues() {
      const rows = yield* db.select().from(accessDecisions);

      return rows
        .filter((row) => row.decision === "allow")
        .map((row) => ({
          after: row.after,
          before: row.before,
          resourceId: row.resourceId,
        }))
        .toSorted((a, b) =>
          (a.resourceId ?? "").localeCompare(b.resourceId ?? "")
        );
    })
  );
});

const visibleTaskIds = (filter: ScopeFilter) =>
  Effect.gen(function* listVisibleTasks() {
    const db = yield* Database;

    return yield* db.withTenant(
      tenantId,
      Effect.gen(function* selectTasks() {
        const rows = yield* db
          .select({ id: tasks.id })
          .from(tasks)
          .where(scopeWhere(tasks, filter));

        return rows.map((row) => row.id).toSorted();
      })
    );
  });

const LockWaitRows = Schema.Array(Schema.Struct({ waiting: Schema.Int }));

const lockWaiters = Effect.gen(function* countLockWaiters() {
  const db = yield* Database;

  const result = yield* db.execute(
    sql`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`
  );

  const [row] = yield* Schema.decodeUnknownEffect(LockWaitRows)(result.rows);

  return row?.waiting ?? 0;
});

const lockWaitSeen = Effect.gen(function* waitForLockWaiter() {
  while ((yield* lockWaiters) === 0) {
    yield* Effect.sleep("20 millis");
  }

  return "revoke-waited" as const;
});

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("AccessLive on Postgres", (it) => {
  it.effect("require returns a task that the member's org reads", () =>
    inTree(
      Effect.gen(function* requireAllowed() {
        yield* seedTree;

        const resource = yield* asUser("eastmember", (access) =>
          access.require("task.read", { id: "task-east-mine", type: "Task" })
        );

        expect(resource.id).toBe("task-east-mine");
      })
    )
  );

  it.effect("require fails NotFound for a task the read rule hides", () =>
    inTree(
      Effect.gen(function* requireNotFound() {
        yield* seedTree;

        const error = yield* Effect.flip(
          asUser("eastmember", (access) =>
            access.require("task.read", { id: "task-west", type: "Task" })
          )
        );

        expect(error._tag).toBe("NotFound");
      })
    )
  );

  it.effect(
    "require fails Forbidden when the read is allowed but the delete is not",
    () =>
      inTree(
        Effect.gen(function* requireForbidden() {
          yield* seedTree;

          const error = yield* Effect.flip(
            asUser("eastmember", (access) =>
              access.require("task.delete", {
                id: "task-east-other",
                type: "Task",
              })
            )
          );

          expect(error._tag).toBe("Forbidden");
        })
      )
  );

  it.effect("write changes the row and records the allow with its grant", () =>
    inTree(
      Effect.gen(function* writeAllowed() {
        yield* seedTree;

        yield* asUser("eastmember", (access) =>
          access.write(
            "task.toggle",
            { id: "task-east-mine", type: "Task" },
            undefined,
            undefined,
            () => markDone("task-east-mine")
          )
        );

        expect(yield* taskDone("task-east-mine")).toBe(true);

        expect(yield* auditRows).toEqual([
          {
            action: "task.toggle",
            decision: "allow",
            reasons: ["grant:seat-east:role"],
            resourceId: "task-east-mine",
            resourceType: "Task",
            subjectId: "eastmember",
          },
        ]);
      })
    )
  );

  it.effect("write fails Forbidden, runs no body, and records the denial", () =>
    inTree(
      Effect.gen(function* writeForbidden() {
        yield* seedTree;

        const error = yield* Effect.flip(
          asUser("eastmember", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-other", type: "Task" },
              undefined,
              undefined,
              () => markDone("task-east-other")
            )
          )
        );

        expect(error._tag).toBe("Forbidden");

        expect(yield* taskDone("task-east-other")).toBe(false);

        expect(yield* auditRows).toEqual([
          {
            action: "task.toggle",
            decision: "deny",
            reasons: ["no_grant"],
            resourceId: "task-east-other",
            resourceType: "Task",
            subjectId: "eastmember",
          },
        ]);
      })
    )
  );

  it.effect(
    "writeMany with one refused row changes no row and records one denial",
    () =>
      inTree(
        Effect.gen(function* writeManyRefused() {
          yield* seedTree;

          const error = yield* Effect.flip(
            asUser("eastmember", (access) =>
              access.writeMany(
                "task.toggle",
                { ids: ["task-east-mine", "task-east-other"] },
                undefined,
                undefined,
                toggleMany
              )
            )
          );

          expect(error._tag).toBe("Forbidden");

          expect(yield* taskDone("task-east-mine")).toBe(false);

          expect(yield* auditRows).toEqual([
            {
              action: "task.toggle",
              decision: "deny",
              reasons: ["bulk:requested:2", "bulk:missing:1"],
              resourceId: null,
              resourceType: "Task",
              subjectId: "eastmember",
            },
          ]);
        })
      )
  );

  it.effect(
    "writeMany records one allow per changed row with the scope grant",
    () =>
      inTree(
        Effect.gen(function* writeManyAllowed() {
          yield* seedTree;

          const changed = yield* asUser("chair", (access) =>
            access.writeMany(
              "task.toggle",
              { ids: ["task-east-mine", "task-west"] },
              undefined,
              undefined,
              toggleMany
            )
          );

          expect(changed.map((change) => change.id).toSorted()).toEqual([
            "task-east-mine",
            "task-west",
          ]);

          expect(yield* taskDone("task-east-mine")).toBe(true);

          expect(yield* taskDone("task-west")).toBe(true);

          expect(yield* auditRows).toEqual([
            {
              action: "task.toggle",
              decision: "allow",
              reasons: ["grant:seat-chair:role"],
              resourceId: "task-east-mine",
              resourceType: "Task",
              subjectId: "chair",
            },
            {
              action: "task.toggle",
              decision: "allow",
              reasons: ["grant:seat-chair:role"],
              resourceId: "task-west",
              resourceType: "Task",
              subjectId: "chair",
            },
          ]);

          const values = yield* auditValues;

          const decoded = yield* Effect.all(
            values.map((value) =>
              Effect.gen(function* decode() {
                const before = yield* Schema.decodeUnknownEffect(TaskResource)(
                  value.before
                );

                const after = yield* Schema.decodeUnknownEffect(TaskFact)(
                  value.after
                );

                return {
                  afterDone: after.done,
                  beforeDone: before.facts.done,
                  resourceId: value.resourceId,
                };
              })
            )
          );

          expect(decoded).toEqual([
            {
              afterDone: true,
              beforeDone: false,
              resourceId: "task-east-mine",
            },
            { afterDone: true, beforeDone: false, resourceId: "task-west" },
          ]);
        })
      )
  );

  it.effect("filter limits a list to the tasks the member's org reads", () =>
    inTree(
      Effect.gen(function* filterList() {
        yield* seedTree;

        const filter = yield* asUser("eastmember", (access) =>
          access.filter("task.read")
        );

        expect(yield* visibleTaskIds(filter)).toEqual([
          "task-east-mine",
          "task-east-other",
        ]);
      })
    )
  );
  it.effect(
    "agent list and write stay inside the delegation intersection",
    () =>
      inTree(
        Effect.gen(function* agentLimited() {
          yield* seedTree;

          const db = yield* Database;

          yield* db.withTenant(
            tenantId,
            db.insert(agentDelegations).values({
              agentId: "agt_agent-1",
              allowedActions: ["task.read", "task.toggle"],
              anchors: [{ hierarchy: "ledger", path: "root.east" }],
              delegatingUserId: "chair",
              expiresAt: DateTime.toDateUtc(
                DateTime.makeUnsafe("2099-01-01T00:00:00Z")
              ),
              id: "delegation-1",
              tenantId,
            })
          );

          const filter = yield* asUser("agt_agent-1", (access) =>
            access.filter("task.read")
          );

          expect(yield* visibleTaskIds(filter)).toEqual([
            "task-east-mine",
            "task-east-other",
          ]);

          const pending = yield* expectPending(
            asUser("agt_agent-1", (access) =>
              access.write(
                "task.toggle",
                { id: "task-east-mine", type: "Task" },
                undefined,
                undefined,
                () => markDone("task-east-mine")
              )
            )
          );

          expect(pending._tag).toBe("ApprovalPending");

          const { approvalId } = pending;

          yield* asUser("eastmember", (access) =>
            access.approveApproval(approvalId)
          );

          yield* asUser("agt_agent-1", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-mine", type: "Task" },
              { approvalId },
              undefined,
              () => markDone("task-east-mine")
            )
          );

          const error = yield* Effect.flip(
            asUser("agt_agent-1", (access) =>
              access.write(
                "task.toggle",
                { id: "task-west", type: "Task" },
                undefined,
                undefined,
                () => markDone("task-west")
              )
            )
          );

          expect(error._tag).toBe("NotFound");

          const deleteError = yield* Effect.flip(
            asUser("agt_agent-1", (access) =>
              access.write(
                "task.delete",
                { id: "task-east-mine", type: "Task" },
                undefined,
                undefined,
                () => markDone("task-east-mine")
              )
            )
          );

          expect(deleteError._tag).toBe("Forbidden");
        })
      )
  );

  it.effect(
    "revoking a delegation waits for an approved agent write in flight",
    () =>
      inTree(
        Effect.gen(function* revokeRace() {
          yield* seedTree;

          const db = yield* Database;

          yield* db.withTenant(
            tenantId,
            db.insert(agentDelegations).values({
              agentId: "agt_agent-1",
              allowedActions: ["task.toggle"],
              anchors: [{ hierarchy: "ledger", path: "root.east" }],
              delegatingUserId: "chair",
              expiresAt: DateTime.toDateUtc(
                DateTime.makeUnsafe("2099-01-01T00:00:00Z")
              ),
              id: "delegation-race",
              tenantId,
            })
          );

          const ref = { id: "task-east-mine", type: "Task" } as const;

          const pending = yield* expectPending(
            asUser("agt_agent-1", (access) =>
              access.write("task.toggle", ref, undefined, undefined, () =>
                markDone("task-east-mine")
              )
            )
          );

          yield* asUser("eastmember", (access) =>
            access.approveApproval(pending.approvalId)
          );

          const started = yield* Deferred.make<boolean>();
          const release = yield* Deferred.make<boolean>();

          const writer = yield* Effect.forkChild(
            asUser("agt_agent-1", (access) =>
              access.write(
                "task.toggle",
                ref,
                { approvalId: pending.approvalId },
                undefined,
                () =>
                  Deferred.succeed(started, true).pipe(
                    Effect.andThen(Deferred.await(release)),
                    Effect.andThen(markDone("task-east-mine"))
                  )
              )
            )
          );

          yield* Deferred.await(started);

          const revoker = yield* Effect.forkChild(
            asUser("chair", (access) =>
              access.revokeDelegation("delegation-race")
            )
          );

          const first = yield* Effect.raceFirst(
            Fiber.join(revoker).pipe(Effect.as("revoke-returned" as const)),
            lockWaitSeen
          );

          yield* Deferred.succeed(release, true);
          yield* Fiber.join(writer);

          expect(yield* Fiber.join(revoker)).toBe(true);
          expect(first).toBe("revoke-waited");
        })
      )
  );

  it.effect("agent grants never exceed the delegating human", () =>
    inTree(
      Effect.gen(function* cappedAgent() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          Effect.gen(function* seedCapped() {
            yield* db.insert(agents).values({
              id: "agt_agent-2",
              name: "agent-2",
              ownerUserId: "eastmember",
              tenantId,
            });

            yield* db.insert(agentDelegations).values({
              agentId: "agt_agent-2",
              allowedActions: ["task.read", "task.toggle"],
              anchors: [{ hierarchy: "ledger", path: "root" }],
              delegatingUserId: "eastmember",
              expiresAt: DateTime.toDateUtc(
                DateTime.makeUnsafe("2099-01-01T00:00:00Z")
              ),
              id: "delegation-capped",
              tenantId,
            });
          })
        );

        const filter = yield* asUser("agt_agent-2", (access) =>
          access.filter("task.read")
        );

        expect(yield* visibleTaskIds(filter)).toEqual([
          "task-east-mine",
          "task-east-other",
        ]);
      })
    )
  );

  it.effect("delegating user cannot approve their own delegation", () =>
    inTree(
      Effect.gen(function* selfApproval() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          db.insert(agentDelegations).values({
            agentId: "agt_agent-1",
            allowedActions: ["task.toggle"],
            anchors: [{ hierarchy: "ledger", path: "root.east" }],
            delegatingUserId: "chair",
            expiresAt: DateTime.toDateUtc(
              DateTime.makeUnsafe("2099-01-01T00:00:00Z")
            ),
            id: "delegation-self",
            tenantId,
          })
        );

        const pending = yield* expectPending(
          asUser("agt_agent-1", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-mine", type: "Task" },
              undefined,
              undefined,
              () => markDone("task-east-mine")
            )
          )
        );

        const selfError = yield* Effect.flip(
          asUser("chair", (access) =>
            access.approveApproval(pending.approvalId)
          )
        );

        expect(selfError._tag).toBe("Forbidden");

        const stillPending = yield* Effect.flip(
          asUser("agt_agent-1", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-mine", type: "Task" },
              { approvalId: pending.approvalId },
              undefined,
              () => markDone("task-east-mine")
            )
          )
        );

        expect(stillPending._tag).toBe("Forbidden");
        expect(yield* taskDone("task-east-mine")).toBe(false);
      })
    )
  );

  it.effect("approval is single-use and the write audits the actor chain", () =>
    inTree(
      Effect.gen(function* singleUse() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          db.insert(agentDelegations).values({
            agentId: "agt_agent-1",
            allowedActions: ["task.toggle"],
            anchors: [{ hierarchy: "ledger", path: "root.east" }],
            delegatingUserId: "chair",
            expiresAt: DateTime.toDateUtc(
              DateTime.makeUnsafe("2099-01-01T00:00:00Z")
            ),
            id: "delegation-single",
            tenantId,
          })
        );

        const pending = yield* expectPending(
          asUser("agt_agent-1", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-mine", type: "Task" },
              undefined,
              undefined,
              () => markDone("task-east-mine")
            )
          )
        );

        const { approvalId } = pending;

        yield* asUser("eastmember", (access) =>
          access.approveApproval(approvalId)
        );

        yield* asUser("agt_agent-1", (access) =>
          access.write(
            "task.toggle",
            { id: "task-east-mine", type: "Task" },
            { approvalId },
            undefined,
            () => markDone("task-east-mine")
          )
        );

        expect(yield* taskDone("task-east-mine")).toBe(true);

        const replay = yield* Effect.flip(
          asUser("agt_agent-1", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-mine", type: "Task" },
              { approvalId },
              undefined,
              () => markUndone("task-east-mine")
            )
          )
        );

        expect(replay._tag).toBe("Forbidden");
        expect(yield* taskDone("task-east-mine")).toBe(true);

        expect(yield* auditActorRows).toEqual([
          {
            actChain: ["chair"],
            actorId: "agt_agent-1",
            approvalId,
            subjectId: "chair",
          },
        ]);
      })
    )
  );

  it.effect("revoked and expired delegations grant nothing", () =>
    inTree(
      Effect.gen(function* deadDelegation() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          db.insert(agentDelegations).values([
            {
              agentId: "agt_agent-1",
              allowedActions: ["task.read", "task.toggle"],
              anchors: [{ hierarchy: "ledger", path: "root" }],
              delegatingUserId: "chair",
              expiresAt: since,
              id: "delegation-expired",
              tenantId,
            },
            {
              agentId: "agt_agent-1",
              allowedActions: ["task.read", "task.toggle"],
              anchors: [{ hierarchy: "ledger", path: "root" }],
              delegatingUserId: "chair",
              expiresAt: DateTime.toDateUtc(
                DateTime.makeUnsafe("2099-01-01T00:00:00Z")
              ),
              id: "delegation-revoked",
              revokedAt: since,
              tenantId,
            },
          ])
        );

        const filter = yield* asUser("agt_agent-1", (access) =>
          access.filter("task.read")
        );

        expect(yield* visibleTaskIds(filter)).toEqual([]);
      })
    )
  );

  it.effect("handler without a tenant fails closed", () =>
    inTree(
      Effect.gen(function* noTenant() {
        yield* seedTree;

        const error = yield* Effect.flip(
          asUser("ghost", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-mine", type: "Task" },
              undefined,
              undefined,
              () => markDone("task-east-mine")
            )
          )
        );

        expect(error._tag).toBe("NotFound");
      })
    )
  );

  it.effect("inviter cannot accept their own invite", () =>
    inTree(
      Effect.gen(function* ownInvite() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          db.insert(invites).values({
            email: "chair@example.com",
            expiresAt: since,
            id: "invite-own",
            invitedBy: "chair",
            roleKey: "member",
            targetOrgId: "east",
            tenantId,
            tokenHash: "a".repeat(64),
          })
        );

        const error = yield* Effect.flip(
          asInvites("chair", (svc) =>
            svc.acceptInvite({
              email: "chair@example.com",
              tokenHash: "a".repeat(64),
              userId: "chair",
            })
          )
        );

        expect(error._tag).toBe("InviteRejected");
      })
    )
  );

  it.effect("removed inviter's invite creates no seat and stays unused", () =>
    inTree(
      Effect.gen(function* removedInviter() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          db
            .update(seats)
            .set({
              validTo: DateTime.toDateUtc(
                DateTime.makeUnsafe("2021-01-01T00:00:00Z")
              ),
            })
            .where(eq(seats.userId, "westmember"))
        );

        yield* db.withTenant(
          tenantId,
          db.insert(invites).values({
            email: "invitee@example.com",
            expiresAt: DateTime.toDateUtc(
              DateTime.makeUnsafe("2099-01-01T00:00:00Z")
            ),
            id: "invite-removed",
            invitedBy: "westmember",
            roleKey: "member",
            targetOrgId: "west",
            tenantId,
            tokenHash: "b".repeat(64),
          })
        );

        const error = yield* Effect.flip(
          asInvites("invitee", (svc) =>
            svc.acceptInvite({
              email: "invitee@example.com",
              tokenHash: "b".repeat(64),
              userId: "invitee",
            })
          )
        );

        expect(error._tag).toBe("InviteRejected");

        const inviteeSeats = yield* db.withTenant(
          tenantId,
          db.select().from(seats).where(eq(seats.userId, "invitee"))
        );

        expect(inviteeSeats).toEqual([]);

        const [invite] = yield* db.withTenant(
          tenantId,
          db.select().from(invites).where(eq(invites.id, "invite-removed"))
        );

        expect(invite?.usedAt).toBeNull();
      })
    )
  );

  it.effect("two concurrent accepts create one seat", () =>
    inTree(
      Effect.gen(function* concurrentAccepts() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          Effect.gen(function* more() {
            yield* db.insert(user).values([
              {
                email: "invitee2@example.com",
                id: "invitee2",
                name: "invitee2",
              },
            ]);

            yield* db.insert(invites).values({
              email: "invitee@example.com",
              expiresAt: DateTime.toDateUtc(
                DateTime.makeUnsafe("2099-01-01T00:00:00Z")
              ),
              id: "invite-race",
              invitedBy: "chair",
              roleKey: "member",
              targetOrgId: "east",
              tenantId,
              tokenHash: "c".repeat(64),
            });
          })
        );

        const results = yield* Effect.all(
          [
            eitherOf(acceptInviteAs("invitee")),
            eitherOf(acceptInviteAs("invitee2")),
          ],
          { concurrency: 2 }
        );

        const lefts = results.filter((result) => result.failed);

        expect(lefts).toHaveLength(1);

        const [left] = lefts;

        if (left === undefined) {
          return;
        }

        expect(Predicate.isTagged("InviteRejected")(left.error)).toBe(true);

        const newSeats = yield* db.withTenant(
          tenantId,
          Effect.gen(function* count() {
            const rows = yield* db
              .select()
              .from(seats)
              .where(inArray(seats.userId, ["invitee", "invitee2"]));

            return rows.length;
          })
        );

        expect(newSeats).toBe(1);
      })
    )
  );
  it.effect("chair placed in both hierarchies can invite", () =>
    inTree(
      Effect.gen(function* inviteAllowed() {
        yield* seedTree;

        const db = yield* Database;

        yield* db.withTenant(
          tenantId,
          db.insert(invites).values({
            email: "invitee@example.com",
            expiresAt: DateTime.toDateUtc(
              DateTime.makeUnsafe("2099-01-01T00:00:00Z")
            ),
            id: "invite-both-hierarchies",
            invitedBy: "chair",
            roleKey: "member",
            targetOrgId: "east",
            tenantId,
            tokenHash: "c".repeat(64),
          })
        );

        yield* acceptInviteAs("invitee");

        const newSeats = yield* db.withTenant(
          tenantId,
          db.select().from(seats).where(eq(seats.userId, "invitee"))
        );

        expect(newSeats).toHaveLength(1);
      })
    )
  );

  it.effect(
    "ledger-only seat holder cannot assign on a dual-hierarchy org",
    () =>
      inTree(
        Effect.gen(function* assignForbidden() {
          yield* seedTree;

          const db = yield* Database;

          yield* db.withTenant(
            tenantId,
            Effect.gen(function* ledgerOnly() {
              yield* db.insert(user).values({
                email: "ledgerchair@example.com",
                id: "ledgerchair",
                name: "ledgerchair",
              });

              yield* db.insert(orgs).values([
                {
                  id: "ledgeronly",
                  kindId: "team",
                  name: "Ledger Only",
                  tenantId,
                },
                {
                  id: "target",
                  kindId: "team",
                  name: "Target",
                  tenantId,
                },
              ]);

              yield* db.insert(orgPaths).values([
                {
                  hierarchy: "ledger",
                  orgId: "ledgeronly",
                  path: "ledgeronly",
                  tenantId,
                },
                {
                  hierarchy: "ledger",
                  orgId: "target",
                  path: "ledgeronly.target",
                  tenantId,
                },
                {
                  hierarchy: "structure",
                  orgId: "target",
                  path: "structure.target",
                  tenantId,
                },
              ]);

              yield* db.insert(seats).values({
                id: "seat-ledgerchair",
                orgId: "ledgeronly",
                roleKey: "chair",
                tenantId,
                userId: "ledgerchair",
                validFrom: since,
              });
            })
          );

          const error = yield* Effect.flip(
            asUser("ledgerchair", (access) =>
              access.write(
                "org.seat.assign_member",
                { id: "target", type: "Org" },
                { targetUserId: "invitee" },
                undefined,
                () => Effect.succeed("assigned")
              )
            )
          );

          expect(error._tag).toBe("Forbidden");
        })
      )
  );

  it.effect("an ended seat neither names the role nor picks the org", () =>
    inTree(
      Effect.gen(function* endedSeatIgnored() {
        yield* seedTree;

        const db = yield* Database;

        const ended = DateTime.toDateUtc(
          DateTime.makeUnsafe("2021-01-01T00:00:00Z")
        );

        yield* db.withTenant(
          tenantId,
          db.insert(seats).values([
            {
              id: "seat-ended-chair",
              orgId: "west",
              roleKey: "chair",
              tenantId,
              userId: "eastmember",
              validFrom: since,
              validTo: ended,
            },
            {
              id: "seat-ended-east",
              orgId: "east",
              roleKey: "chair",
              tenantId,
              userId: "inviter",
              validFrom: since,
              validTo: ended,
            },
            {
              id: "seat-live-west",
              orgId: "west",
              roleKey: "chair",
              tenantId,
              userId: "inviter",
              validFrom: since,
            },
          ])
        );

        const member = yield* asUser("eastmember", (access) =>
          access.listMembers()
        );

        const chair = yield* asUser("inviter", (access) =>
          access.listMembers()
        );

        expect(member.myRoleKey).toBe("member");
        expect(chair.canInvite).toBe(true);
      })
    )
  );
});
