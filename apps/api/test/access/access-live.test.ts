import { expect, layer } from "@effect/vitest";
import { Invites } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  Database,
  accessDecisions,
  agentDelegations,
  agents,
  invites,
  orgPaths,
  orgs,
  scopeWhere,
  seats,
  tasks,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import type { ScopeFilter } from "@ns-effect-ui/domain";
import { CurrentUser } from "@ns-effect-ui/domain";
import { eq, inArray } from "drizzle-orm";
import {
  DateTime,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Predicate,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import { InvitesLive } from "../../src/access/invites-live.ts";
import {
  expectPending,
  tenantId,
  asUser,
  inTree,
  lockWaited,
  since,
  seedTree,
  markDone,
  markUndone,
  toggleMany,
  taskDone,
  auditRows,
  auditValues,
} from "../support/access-tree.ts";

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

const acceptInviteAs = (userId: string) =>
  asInvites(userId, (svc) =>
    svc.acceptInvite({
      email: "invitee@example.com",
      tokenHash: Str.repeat("c", 64),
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

const auditActorRows = Effect.gen(function* readAuditActorRows() {
  const db = yield* Database;

  return yield* db.withTenant(
    tenantId,
    Effect.gen(function* selectActorRows() {
      const rows = yield* db.select().from(accessDecisions);

      return Arr.map(
        Arr.filter(
          rows,
          (row) => row.action === "task.toggle" && row.decision === "allow"
        ),
        (row) => ({
          actChain: row.actChain,
          actorId: row.actorId,
          approvalId: row.approvalId,
          subjectId: row.subjectId,
        })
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

        return Arr.sort(
          Arr.map(rows, (row) => row.id),
          Order.String
        );
      })
    );
  });

const lockWaitSeen = lockWaited.pipe(Effect.as("revoke-waited" as const));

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

          expect(
            Arr.sort(
              Arr.map(changed, (change) => change.id),
              Order.String
            )
          ).toEqual(["task-east-mine", "task-west"]);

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
            Arr.map(values, (value) =>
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
            tokenHash: Str.repeat("a", 64),
          })
        );

        const error = yield* Effect.flip(
          asInvites("chair", (svc) =>
            svc.acceptInvite({
              email: "chair@example.com",
              tokenHash: Str.repeat("a", 64),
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
            tokenHash: Str.repeat("b", 64),
          })
        );

        const error = yield* Effect.flip(
          asInvites("invitee", (svc) =>
            svc.acceptInvite({
              email: "invitee@example.com",
              tokenHash: Str.repeat("b", 64),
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
              tokenHash: Str.repeat("c", 64),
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

        const lefts = Arr.filter(results, (result) => result.failed);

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
            tokenHash: Str.repeat("c", 64),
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
