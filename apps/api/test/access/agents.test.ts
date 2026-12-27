import { expect, layer } from "@effect/vitest";
import type { Access } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  accessDecisions,
  agentDelegations,
  agents,
  approvals,
  orgPaths,
  orgs,
  roleOverrides,
  seats,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { and, eq } from "drizzle-orm";
import { Clock, DateTime, Effect, Option } from "effect";
import * as Arr from "effect/Array";
import { Digest } from "effect/crypto";
import * as Order from "effect/Order";

import {
  asUser,
  auditRows,
  auditValues,
  duringChange,
  expectPending,
  forbidden,
  inTenant,
  inTree,
  markDone,
  refusal,
  seedTree,
  since,
  taskDone,
  tenantId,
  toggleMany,
} from "../support/access-tree.ts";

const farFuture = DateTime.makeUnsafe("2099-01-01T00:00:00Z");

const agentId = "agt_agent-1";

const taskId = "task-east-mine";

const delegate = (
  id: string,
  input: { readonly agentId?: string; readonly path?: string } = {}
) =>
  inTenant((db) =>
    db.insert(agentDelegations).values({
      agentId: input.agentId ?? agentId,
      allowedActions: ["task.read", "task.toggle"],
      anchors: [{ hierarchy: "ledger", path: input.path ?? "root.east" }],
      delegatingUserId: "chair",
      expiresAt: DateTime.toDateUtc(farFuture),
      id,
      tenantId,
    })
  );

const toggle = (input: {
  readonly approvalId?: string;
  readonly as?: string;
  readonly id?: string;
  readonly payload?: object;
}) =>
  asUser(input.as ?? agentId, (access) =>
    access.write(
      "task.toggle",
      { id: input.id ?? taskId, type: "Task" },
      input.approvalId === undefined
        ? undefined
        : { approvalId: input.approvalId },
      input.payload ?? { done: true },
      () => markDone(input.id ?? taskId)
    )
  );

const toggleBoth = (input: {
  readonly approvalId?: string;
  readonly ids?: readonly string[];
  readonly payload?: object;
}) =>
  asUser(agentId, (access) =>
    access.writeMany(
      "task.toggle",
      { ids: input.ids ?? ["task-east-other", taskId] },
      input.approvalId === undefined
        ? undefined
        : { approvalId: input.approvalId },
      input.payload ?? { done: true },
      toggleMany
    )
  );

const approve = (userId: string, approvalId: string) =>
  asUser(userId, (access) => access.approveApproval(approvalId));

const expireApproval = (id: string) =>
  inTenant((db) =>
    db.update(approvals).set({ expiresAt: since }).where(eq(approvals.id, id))
  );

const addOfficer = (userId: string) =>
  inTenant((db) =>
    db.insert(seats).values({
      id: `seat-officer-${userId}`,
      orgId: "east",
      roleKey: "officer",
      tenantId,
      userId,
      validFrom: since,
    })
  );

const seatInWorkspace = (userId: string, roleKey: string) =>
  inTenant((db) =>
    db.insert(seats).values({
      id: `seat-workspace-${userId}`,
      orgId: tenantId,
      roleKey,
      tenantId,
      userId,
      validFrom: since,
    })
  );

const seedWorkspace = Effect.gen(function* seedWorkspaceOrg() {
  yield* seedTree;

  yield* inTenant((db) =>
    db
      .insert(orgs)
      .values({ id: tenantId, kindId: "board", name: "Workspace", tenantId })
  );

  yield* inTenant((db) =>
    db.insert(orgPaths).values(
      Arr.map(["ledger", "structure"], (hierarchy) => ({
        hierarchy,
        orgId: tenantId,
        path: tenantId,
        tenantId,
      }))
    )
  );

  yield* seatInWorkspace("chair", "chair");
});

const tokenLookup = (token: string) =>
  Effect.gen(function* findCredential() {
    const digest = yield* Digest.Digest;

    const tokenHash = yield* digest.digestHex(
      Digest.sha256,
      new TextEncoder().encode(token)
    );

    const repo = yield* AccessRepo;

    return Option.getOrUndefined(
      yield* inTenant(() => repo.loadAgentCredentialByTokenHash(tokenHash))
    );
  }).pipe(Effect.provide([AccessRepo.layer, Digest.layerWebCrypto]));

const delegation = (
  input: Partial<Parameters<Access["Service"]["createDelegation"]>[0]> = {}
) => ({
  agentId,
  allowedActions: ["task.read", "task.toggle"],
  anchors: [{ hierarchy: "ledger", orgId: "east" }],
  expiresAt: farFuture,
  ...input,
});

const revokeCredential = (userId: string, id: string) =>
  asUser(userId, (access) => access.revokeAgentCredential(id));

const revokeAgent = (userId: string, id = agentId) =>
  asUser(userId, (access) => access.revokeAgent(id));

const agentReads = (id: string) =>
  asUser(agentId, (access) =>
    access.check([{ action: "task.read", ref: { id, type: "Task" } }])
  ).pipe(Effect.map(([decision]) => decision?.allowed));

const refusedDelegation = (
  userId: string,
  input: Parameters<typeof delegation>[0]
) =>
  refusal(
    asUser(userId, (access) => access.createDelegation(delegation(input)))
  );

const wholeOrgToggle = inTenant((db) =>
  db.insert(roleOverrides).values({
    action: "task.toggle",
    orgId: "east",
    roleKey: "member",
    scope: "own_org",
    tenantId,
  })
);

const toggleOther = (approvalId?: string) =>
  asUser(agentId, (access) =>
    access.write(
      "task.toggle",
      { id: "task-east-other", type: "Task" },
      approvalId === undefined ? undefined : { approvalId },
      undefined,
      () => markDone("task-east-other")
    )
  );

const approvalOf = (id: string) =>
  inTenant((db) =>
    db.select().from(approvals).where(eq(approvals.id, id))
  ).pipe(Effect.flatMap(([row]) => Effect.fromNullishOr(row)));

const delegateEast = (hierarchy: string) =>
  asUser("chair", (access) =>
    access.createDelegation(
      delegation({ anchors: [{ hierarchy, orgId: "east" }] })
    )
  );

const atInstant = <A, E, R>(millis: number, effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* pinClock() {
    const live = yield* Clock.Clock;

    return yield* Effect.provideService(effect, Clock.Clock, {
      currentTimeMillis: Effect.succeed(millis),
      currentTimeMillisUnsafe: () => millis,
      currentTimeNanos: Effect.succeed(BigInt(millis) * 1_000_000n),
      currentTimeNanosUnsafe: () => BigInt(millis) * 1_000_000n,
      monotonicTimeNanos: live.monotonicTimeNanos,
      monotonicTimeNanosUnsafe: () => live.monotonicTimeNanosUnsafe(),
      sleep: (duration) => live.sleep(duration),
    });
  });

const seatInEast = (userId: string) =>
  inTenant((db) =>
    db
      .insert(seats)
      .values({
        id: `seat-east-${userId}`,
        orgId: "east",
        roleKey: "member",
        tenantId,
        userId,
        validFrom: since,
      })
      .returning({ id: seats.id })
  );

const seatDelegation = (anchors: readonly object[]) =>
  inTenant((db) =>
    db.insert(agentDelegations).values({
      agentId,
      allowedActions: ["org.seat.assign_member", "org.seat.remove"],
      anchors,
      delegatingUserId: "chair",
      expiresAt: DateTime.toDateUtc(farFuture),
      id: "delegation-seats",
      tenantId,
    })
  );

const assignSeat = (targetUserId: string, approvalId?: string) =>
  asUser(agentId, (access) =>
    access.write(
      "org.seat.assign_member",
      { id: "east", type: "Org" },
      approvalId === undefined
        ? { targetUserId }
        : { approvalId, targetUserId },
      undefined,
      () => seatInEast(targetUserId)
    )
  );

const removeSeat = (hierarchy: string, approvalId?: string) =>
  asUser(agentId, (access) =>
    access.write(
      "org.seat.remove",
      { hierarchy, id: "east", type: "Org" },
      approvalId === undefined
        ? { targetUserId: "eastmember" }
        : { approvalId, targetUserId: "eastmember" },
      undefined,
      () => Effect.succeed("removed")
    )
  );

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("agents and approvals on Postgres", (it) => {
  it.effect("an approval covers only the request it was given for", () =>
    inTree(
      Effect.gen(function* exactRequest() {
        yield* seedTree;
        yield* delegate("delegation-exact");

        const { approvalId } = yield* expectPending(toggle({}));

        yield* approve("eastmember", approvalId);

        expect(
          yield* refusal(toggle({ approvalId, id: "task-east-other" }))
        ).toEqual(forbidden("approval:invalid"));

        expect(
          yield* refusal(toggle({ approvalId, payload: { done: false } }))
        ).toEqual(forbidden("approval:invalid"));

        expect(yield* taskDone(taskId)).toBe(false);
        expect(yield* taskDone("task-east-other")).toBe(false);

        yield* toggle({ approvalId });

        expect(yield* taskDone(taskId)).toBe(true);
      })
    )
  );

  it.effect(
    "an approval works only for the agent and delegation that asked",
    () =>
      inTree(
        Effect.gen(function* sameAgent() {
          yield* seedTree;
          yield* inTenant((db) =>
            db.insert(agents).values({
              id: "agt_agent-2",
              name: "agent-2",
              ownerUserId: "chair",
              tenantId,
            })
          );
          yield* delegate("delegation-first");
          yield* delegate("delegation-second", { agentId: "agt_agent-2" });

          const { approvalId } = yield* expectPending(toggle({}));

          yield* approve("eastmember", approvalId);

          expect(
            yield* refusal(toggle({ approvalId, as: "agt_agent-2" }))
          ).toEqual(forbidden("approval:invalid"));

          yield* asUser("chair", (access) =>
            access.revokeDelegation("delegation-first")
          );
          yield* delegate("delegation-renewed");

          expect(yield* refusal(toggle({ approvalId }))).toEqual(
            forbidden("approval:invalid")
          );
          expect(yield* taskDone(taskId)).toBe(false);
        })
      )
  );

  it.effect(
    "an unknown approval is refused by the agent and the approver",
    () =>
      inTree(
        Effect.gen(function* unknownApproval() {
          yield* seedTree;
          yield* delegate("delegation-unknown");

          expect(
            yield* refusal(toggle({ approvalId: "appr_missing" }))
          ).toEqual(forbidden("approval:not-found"));

          const missing = yield* refusal(approve("eastmember", "appr_missing"));

          expect(missing.tag).toBe("NotFound");
          expect(yield* taskDone(taskId)).toBe(false);
        })
      )
  );

  it.effect("an expired approval can neither be given nor used", () =>
    inTree(
      Effect.gen(function* expiredApproval() {
        yield* seedTree;
        yield* delegate("delegation-expiry");

        const late = yield* expectPending(toggle({}));

        yield* expireApproval(late.approvalId);

        expect(yield* refusal(approve("eastmember", late.approvalId))).toEqual(
          forbidden("approval:expired")
        );

        const given = yield* expectPending(toggle({}));

        yield* approve("eastmember", given.approvalId);
        yield* expireApproval(given.approvalId);

        expect(
          yield* refusal(toggle({ approvalId: given.approvalId }))
        ).toEqual(forbidden("approval:invalid"));
        expect(yield* taskDone(taskId)).toBe(false);
      })
    )
  );

  it.effect(
    "the approver must be allowed to do the action, then and later",
    () =>
      inTree(
        Effect.gen(function* approverRights() {
          yield* seedTree;
          yield* delegate("delegation-approver");

          const { approvalId } = yield* expectPending(toggle({}));

          expect(yield* refusal(approve("westmember", approvalId))).toEqual(
            forbidden("approval:approver-denied")
          );

          expect(yield* refusal(toggle({ approvalId }))).toEqual(
            forbidden("approval:invalid")
          );

          yield* approve("eastmember", approvalId);
          yield* inTenant((db) =>
            db
              .update(seats)
              .set({ validTo: DateTime.toDateUtc(DateTime.nowUnsafe()) })
              .where(eq(seats.id, "seat-east"))
          );

          expect(yield* refusal(toggle({ approvalId }))).toEqual(
            forbidden("approval:approver-denied")
          );
          expect(yield* taskDone(taskId)).toBe(false);
        })
      )
  );

  it.effect(
    "a write waits for a role or seat change in flight, then obeys it",
    () =>
      inTree(
        Effect.gen(function* overrideRemoved() {
          yield* seedTree;
          yield* wholeOrgToggle;

          const write = asUser("eastmember", (access) =>
            access.write(
              "task.toggle",
              { id: "task-east-other", type: "Task" },
              undefined,
              undefined,
              () => markDone("task-east-other")
            )
          );

          const { tag } = yield* refusal(
            duringChange(
              (db) => db.delete(roleOverrides).pipe(Effect.orDie),
              write
            )
          );

          expect(tag).toBe("Forbidden");
          expect(yield* taskDone("task-east-other")).toBe(false);

          const { tag: unseated } = yield* refusal(
            duringChange(
              (db) =>
                db
                  .delete(seats)
                  .where(eq(seats.id, "seat-east"))
                  .pipe(Effect.orDie),
              toggle({ as: "eastmember" })
            )
          );

          expect(["Forbidden", "NotFound"]).toContain(unseated);
          expect(yield* taskDone(taskId)).toBe(false);
        })
      )
  );

  it.effect(
    "an approved agent write waits for a change to the approver's role or seat, then obeys it",
    () =>
      inTree(
        Effect.gen(function* approverChanged() {
          yield* seedTree;
          yield* wholeOrgToggle;
          yield* delegate("delegation-approver-race");

          const byOverride = yield* expectPending(toggleOther());

          yield* approve("eastmember", byOverride.approvalId);

          expect(
            yield* refusal(
              duringChange(
                (db) => db.delete(roleOverrides).pipe(Effect.orDie),
                toggleOther(byOverride.approvalId)
              )
            )
          ).toEqual(forbidden("approval:approver-denied"));

          yield* wholeOrgToggle;

          const bySeat = yield* expectPending(toggleOther());

          yield* approve("eastmember", bySeat.approvalId);

          expect(
            yield* refusal(
              duringChange(
                (db) =>
                  db
                    .delete(seats)
                    .where(eq(seats.id, "seat-east"))
                    .pipe(Effect.orDie),
                toggleOther(bySeat.approvalId)
              )
            )
          ).toEqual(forbidden("approval:approver-denied"));
          expect(yield* taskDone("task-east-other")).toBe(false);
        })
      )
  );

  it.effect("an approval is dead at its exact expiry instant", () =>
    inTree(
      Effect.gen(function* expiryInstant() {
        yield* seedTree;
        yield* delegate("delegation-instant");

        const { approvalId } = yield* expectPending(toggle({}));
        const expiry = (yield* approvalOf(approvalId)).expiresAt.getTime();

        expect(
          yield* refusal(atInstant(expiry, approve("eastmember", approvalId)))
        ).toEqual(forbidden("approval:expired"));

        yield* atInstant(expiry - 1, approve("eastmember", approvalId));

        expect(
          yield* refusal(atInstant(expiry, toggle({ approvalId })))
        ).toEqual(forbidden("approval:invalid"));

        yield* atInstant(expiry - 1, toggle({ approvalId }));

        expect(yield* taskDone(taskId)).toBe(true);
      })
    )
  );

  it.effect("one approval spent twice at once writes only once", () =>
    inTree(
      Effect.gen(function* spentTwice() {
        yield* seedTree;
        yield* addOfficer("inviter");
        yield* delegate("delegation-twice");

        const single = yield* expectPending(toggle({}));
        const bulk = yield* expectPending(toggleBoth({}));

        for (const [approvalId, attempt] of [
          [single.approvalId, toggle],
          [bulk.approvalId, toggleBoth],
        ] as const) {
          yield* approve("inviter", approvalId);

          expect(
            yield* refusal(
              duringChange(
                (db) =>
                  db
                    .update(approvals)
                    .set({ status: "consumed" })
                    .where(eq(approvals.id, approvalId))
                    .pipe(Effect.orDie),
                attempt({ approvalId })
              )
            )
          ).toEqual(forbidden("approval:consumed"));
        }

        expect(yield* taskDone(taskId)).toBe(false);
      })
    )
  );

  it.effect("the first of two approvers at once decides", () =>
    inTree(
      Effect.gen(function* twoApprovers() {
        yield* seedTree;
        yield* delegate("delegation-two-approvers");

        const { approvalId } = yield* expectPending(toggle({}));

        expect(
          yield* refusal(
            duringChange(
              (db) =>
                db
                  .update(approvals)
                  .set({ approverId: "inviter" })
                  .where(eq(approvals.id, approvalId))
                  .pipe(Effect.orDie),
              approve("eastmember", approvalId)
            )
          )
        ).toEqual(forbidden("approval:decided"));

        expect((yield* approvalOf(approvalId)).approverId).toBe("inviter");
      })
    )
  );

  it.effect("a stored approval by the agent's own user is refused", () =>
    inTree(
      Effect.gen(function* ownUserApproved() {
        yield* seedTree;
        yield* delegate("delegation-own-user");

        const { approvalId } = yield* expectPending(toggle({}));

        yield* inTenant((db) =>
          db
            .update(approvals)
            .set({ approverId: "chair" })
            .where(eq(approvals.id, approvalId))
        );

        expect(yield* refusal(toggle({ approvalId }))).toEqual(
          forbidden("approval:self-approval")
        );
        expect(yield* taskDone(taskId)).toBe(false);
      })
    )
  );

  it.effect("a delegation follows the org's place in the named hierarchy", () =>
    inTree(
      Effect.gen(function* twoPlacements() {
        yield* seedTree;
        yield* inTenant((db) =>
          db
            .update(orgPaths)
            .set({ path: "root.west.east" })
            .where(
              and(
                eq(orgPaths.orgId, "east"),
                eq(orgPaths.hierarchy, "structure")
              )
            )
        );

        expect((yield* delegateEast("ledger")).anchors).toEqual([
          { hierarchy: "ledger", path: "root.east" },
        ]);
        expect((yield* delegateEast("structure")).anchors).toEqual([
          { hierarchy: "structure", path: "root.west.east" },
        ]);
      })
    )
  );

  it.effect("an approval is decided once, and never by an agent", () =>
    inTree(
      Effect.gen(function* decidedOnce() {
        yield* seedTree;
        yield* addOfficer("inviter");
        yield* delegate("delegation-once");

        const { approvalId } = yield* expectPending(toggle({}));

        expect(yield* refusal(approve(agentId, approvalId))).toEqual(
          forbidden("agent:human-required")
        );

        yield* approve("inviter", approvalId);

        expect(yield* refusal(approve("eastmember", approvalId))).toEqual(
          forbidden("approval:decided")
        );

        const [row] = yield* inTenant((db) =>
          db.select().from(approvals).where(eq(approvals.id, approvalId))
        );

        expect(row?.approverId).toBe("inviter");
      })
    )
  );

  it.effect(
    "an agent bulk write needs one approval for exactly those rows",
    () =>
      inTree(
        Effect.gen(function* bulkApproval() {
          yield* seedTree;
          yield* addOfficer("inviter");
          yield* delegate("delegation-bulk");

          const { approvalId } = yield* expectPending(toggleBoth({}));

          expect(yield* taskDone(taskId)).toBe(false);

          expect(yield* refusal(approve("eastmember", approvalId))).toEqual(
            forbidden("approval:approver-denied")
          );

          yield* approve("inviter", approvalId);

          expect(
            yield* refusal(toggleBoth({ approvalId, ids: [taskId] }))
          ).toEqual(forbidden("approval:invalid"));

          expect(
            yield* refusal(toggleBoth({ approvalId, payload: { done: false } }))
          ).toEqual(forbidden("approval:invalid"));

          expect(yield* taskDone(taskId)).toBe(false);

          yield* toggleBoth({ approvalId, ids: [taskId, "task-east-other"] });

          expect(yield* taskDone(taskId)).toBe(true);
          expect(yield* taskDone("task-east-other")).toBe(true);

          const written = yield* inTenant((db) =>
            db
              .select({
                actChain: accessDecisions.actChain,
                actorId: accessDecisions.actorId,
                approvalId: accessDecisions.approvalId,
                resourceId: accessDecisions.resourceId,
                subjectId: accessDecisions.subjectId,
              })
              .from(accessDecisions)
              .where(eq(accessDecisions.decision, "allow"))
              .orderBy(accessDecisions.resourceId)
          );

          expect(written).toEqual(
            Arr.map([taskId, "task-east-other"], (resourceId) => ({
              actChain: ["chair"],
              actorId: agentId,
              approvalId,
              resourceId,
              subjectId: "chair",
            }))
          );

          expect(yield* refusal(toggleBoth({ approvalId }))).toEqual(
            forbidden("approval:invalid")
          );
        })
      )
  );

  it.effect("a bulk write that misses a row changes nothing", () =>
    inTree(
      Effect.gen(function* missedRow() {
        yield* seedTree;

        const bulk = ["bulk:requested:2", "bulk:missing:1"];

        const absent = yield* refusal(
          asUser("chair", (access) =>
            access.writeMany(
              "task.toggle",
              { ids: [taskId, "task-gone"] },
              undefined,
              undefined,
              toggleMany
            )
          )
        );

        expect(absent).toEqual(forbidden(...bulk));

        const skipped = yield* refusal(
          asUser("chair", (access) =>
            access.writeMany(
              "task.toggle",
              { ids: [taskId, "task-west"] },
              undefined,
              undefined,
              (before) => toggleMany(before.slice(0, 1))
            )
          )
        );

        expect(skipped).toEqual(forbidden(...bulk));
        expect(yield* taskDone(taskId)).toBe(false);
        expect(yield* taskDone("task-west")).toBe(false);

        expect(yield* auditRows).toEqual(
          Array.from({ length: 2 }, () => ({
            action: "task.toggle",
            decision: "deny",
            reasons: bulk,
            resourceId: null,
            resourceType: "Task",
            subjectId: "chair",
          }))
        );
      })
    )
  );

  it.effect("a write records the row before and the value after", () =>
    inTree(
      Effect.gen(function* writeValues() {
        yield* seedTree;

        yield* asUser("chair", (access) =>
          access.write(
            "task.toggle",
            { id: taskId, type: "Task" },
            undefined,
            undefined,
            () => markDone(taskId).pipe(Effect.as({ done: true }))
          )
        );

        const [row] = yield* auditValues;

        expect(row?.before).toMatchObject({
          facts: { done: false },
          id: taskId,
        });
        expect(row?.after).toEqual({ done: true });
      })
    )
  );

  it.effect(
    "check answers per item and records what matters for each caller",
    () =>
      inTree(
        Effect.gen(function* checkItems() {
          yield* seedTree;
          yield* delegate("delegation-check");

          const items = [
            { action: "task.read", ref: { id: taskId, type: "Task" } },
            { action: "task.read", ref: { id: "task-west", type: "Task" } },
          ] as const;

          const human = yield* asUser("eastmember", (access) =>
            access.check(items)
          );

          expect(Arr.map(human, (decision) => decision.allowed)).toEqual([
            true,
            false,
          ]);

          const agent = yield* asUser(agentId, (access) => access.check(items));

          expect(Arr.map(agent, (decision) => decision.allowed)).toEqual([
            true,
            false,
          ]);

          const recorded = Arr.map(
            yield* auditRows,
            (row) => `${row.subjectId} ${row.decision} ${row.resourceId}`
          );

          expect(Arr.sort(recorded, Order.String)).toEqual([
            "chair allow task-east-mine",
            "chair deny task-west",
            "eastmember deny task-west",
          ]);
        })
      )
  );

  it.effect("an agent's allowed read is recorded, a person's is not", () =>
    inTree(
      Effect.gen(function* recordedRead() {
        yield* seedTree;
        yield* delegate("delegation-read");

        const read = (userId: string) =>
          asUser(userId, (access) =>
            access.require("task.read", { id: taskId, type: "Task" })
          );

        yield* read("eastmember");

        expect(yield* auditRows).toEqual([]);

        yield* read(agentId);

        expect(yield* auditRows).toMatchObject([
          {
            action: "task.read",
            decision: "allow",
            resourceId: taskId,
            resourceType: "Task",
            subjectId: "chair",
          },
        ]);
      })
    )
  );

  it.effect("a member of the workspace creates an agent, others cannot", () =>
    inTree(
      Effect.gen(function* createsAgent() {
        yield* seedWorkspace;

        const agent = yield* asUser("chair", (access) =>
          access.createAgent({ name: "helper" })
        );

        expect(agent).toMatchObject({
          name: "helper",
          ownerUserId: "chair",
          tenantId,
        });

        const stored = yield* inTenant((db) =>
          db.select().from(agents).where(eq(agents.id, agent.id))
        );

        expect(stored).toMatchObject([
          { name: "helper", ownerUserId: "chair" },
        ]);

        yield* refusal(
          asUser("eastmember", (access) => access.createAgent({ name: "no" }))
        );

        expect(
          yield* refusal(
            asUser(agentId, (access) => access.createAgent({ name: "no" }))
          )
        ).toEqual(forbidden("agent:human-required"));

        const refused = yield* inTenant((db) =>
          db.select().from(agents).where(eq(agents.name, "no"))
        );

        expect(refused).toEqual([]);
      })
    )
  );

  it.effect("only the owner issues and revokes an agent's credential", () =>
    inTree(
      Effect.gen(function* credentials() {
        yield* seedTree;

        const issue = (userId: string, id = agentId) =>
          asUser(userId, (access) => access.createAgentCredential(id));

        expect(yield* refusal(issue("eastmember"))).toEqual(
          forbidden("agent:owner-mismatch")
        );
        expect((yield* refusal(issue("chair", "agt_gone"))).tag).toBe(
          "NotFound"
        );

        const credential = yield* issue("chair");
        const other = yield* issue("chair");

        expect(credential).toMatchObject({ agentId, tenantId });
        expect(credential.token).not.toBe(other.token);
        expect(yield* tokenLookup(credential.token)).toMatchObject({
          agentId,
          disabledAt: null,
          id: credential.id,
        });

        expect(
          yield* refusal(revokeCredential("eastmember", credential.id))
        ).toEqual(forbidden("agent:owner-mismatch"));
        expect(yield* revokeCredential("chair", "cred_gone")).toBe(false);
        expect(yield* revokeCredential("chair", credential.id)).toBe(true);
        expect(yield* revokeCredential("chair", credential.id)).toBe(false);

        expect(
          (yield* tokenLookup(credential.token))?.disabledAt
        ).not.toBeNull();
        expect((yield* tokenLookup(other.token))?.disabledAt).toBeNull();
      })
    )
  );

  it.effect("only the owner revokes an agent, which ends its credentials", () =>
    inTree(
      Effect.gen(function* revokesAgent() {
        yield* seedTree;

        const credential = yield* asUser("chair", (access) =>
          access.createAgentCredential(agentId)
        );

        expect(yield* refusal(revokeAgent("eastmember"))).toEqual(
          forbidden("agent:owner-mismatch")
        );
        expect(yield* revokeAgent("chair", "agt_gone")).toBe(false);
        expect((yield* tokenLookup(credential.token))?.disabledAt).toBeNull();
        expect(yield* revokeAgent("chair")).toBe(true);
        expect(yield* revokeAgent("chair")).toBe(false);
        expect(
          (yield* tokenLookup(credential.token))?.disabledAt
        ).not.toBeNull();
      })
    )
  );

  it.effect(
    "a delegation gives the agent exactly the chosen org and actions",
    () =>
      inTree(
        Effect.gen(function* createsDelegation() {
          yield* seedTree;

          const created = yield* asUser("chair", (access) =>
            access.createDelegation(delegation())
          );

          expect(created).toMatchObject({
            allowedActions: ["task.read", "task.toggle"],
            anchors: [{ hierarchy: "ledger", path: "root.east" }],
            delegatingUserId: "chair",
            revokedAt: undefined,
          });
          expect(DateTime.toEpochMillis(created.expiresAt)).toBe(
            DateTime.toEpochMillis(farFuture)
          );
          expect(yield* auditRows).toMatchObject([
            {
              action: "delegation.create",
              decision: "allow",
              resourceId: "east",
              resourceType: "Org",
              subjectId: "chair",
            },
          ]);

          expect(yield* agentReads(taskId)).toBe(true);
          expect(yield* agentReads("task-west")).toBe(false);

          expect(
            yield* refusal(
              asUser("eastmember", (access) =>
                access.revokeDelegation(created.id)
              )
            )
          ).toEqual(forbidden("delegation:owner-mismatch"));
          expect(
            yield* asUser("chair", (access) =>
              access.revokeDelegation("del_gone")
            )
          ).toBe(false);
          expect(yield* agentReads(taskId)).toBe(true);
          expect(
            yield* asUser("chair", (access) =>
              access.revokeDelegation(created.id)
            )
          ).toBe(true);
          expect(yield* agentReads(taskId)).toBe(false);
        })
      )
  );

  it.effect("a delegation outside the owner's rights is refused", () =>
    inTree(
      Effect.gen(function* refusedDelegations() {
        yield* seedTree;
        yield* inTenant((db) =>
          db.insert(agents).values({
            id: "agt_east",
            name: "east agent",
            ownerUserId: "eastmember",
            tenantId,
          })
        );

        expect(yield* refusedDelegation("chair", { anchors: [] })).toEqual(
          forbidden("delegation:anchor-required")
        );
        expect(
          yield* refusedDelegation("chair", { expiresAt: DateTime.nowUnsafe() })
        ).toEqual(forbidden("delegation:expired"));
        expect(
          (yield* refusedDelegation("chair", { agentId: "agt_gone" })).tag
        ).toBe("NotFound");
        expect(yield* refusedDelegation("eastmember", {})).toEqual(
          forbidden("agent:owner-mismatch")
        );

        const outside = yield* refusedDelegation("eastmember", {
          agentId: "agt_east",
          anchors: [
            { hierarchy: "ledger", orgId: "east" },
            { hierarchy: "ledger", orgId: "west" },
          ],
        });

        expect(outside.tag).toBe("Forbidden");
        expect(
          Arr.map(
            yield* auditRows,
            ({ action, decision, resourceId, resourceType }) => ({
              action,
              decision,
              resourceId,
              resourceType,
            })
          )
        ).toEqual([
          {
            action: "delegation.create",
            decision: "deny",
            resourceId: "west",
            resourceType: "Org",
          },
        ]);

        const stored = yield* inTenant((db) =>
          db.select().from(agentDelegations)
        );

        expect(stored).toEqual([]);
      })
    )
  );

  it.effect("an agent seats a member once another manager approves", () =>
    inTree(
      Effect.gen(function* agentSeatsMember() {
        yield* seedTree;
        yield* addOfficer("inviter");
        yield* seatDelegation([
          { hierarchy: "ledger", path: "root.east" },
          { hierarchy: "structure", path: "root.east" },
        ]);

        const { approvalId } = yield* expectPending(assignSeat("invitee"));

        expect(yield* refusal(approve("eastmember", approvalId))).toEqual(
          forbidden("approval:approver-denied")
        );

        yield* approve("inviter", approvalId);

        expect(yield* refusal(assignSeat("westmember", approvalId))).toEqual(
          forbidden("approval:invalid")
        );
        expect(yield* assignSeat("invitee", approvalId)).toEqual([
          { id: "seat-east-invitee" },
        ]);
      })
    )
  );

  it.effect("nobody approves an agent's request to seat themselves", () =>
    inTree(
      Effect.gen(function* approverIsTarget() {
        yield* seedTree;
        yield* addOfficer("inviter");
        yield* seatDelegation([
          { hierarchy: "ledger", path: "root.east" },
          { hierarchy: "structure", path: "root.east" },
        ]);

        const { approvalId } = yield* expectPending(assignSeat("inviter"));

        expect(yield* refusal(approve("inviter", approvalId))).toEqual(
          forbidden("approval:approver-denied")
        );
      })
    )
  );

  it.effect("an approval holds only in the hierarchy it was asked for", () =>
    inTree(
      Effect.gen(function* oneHierarchy() {
        yield* seedTree;
        yield* inTenant((db) =>
          Effect.gen(function* splitHierarchies() {
            yield* db
              .insert(orgs)
              .values({ id: "books", kindId: "team", name: "Books", tenantId });
            yield* db.insert(orgPaths).values({
              hierarchy: "ledger",
              orgId: "books",
              path: "root.books",
              tenantId,
            });
            yield* db
              .update(orgPaths)
              .set({ path: "root.books.east" })
              .where(
                and(
                  eq(orgPaths.orgId, "east"),
                  eq(orgPaths.hierarchy, "ledger")
                )
              );
            yield* db.insert(seats).values({
              id: "seat-books-chair",
              orgId: "books",
              roleKey: "chair",
              tenantId,
              userId: "inviter",
              validFrom: since,
            });
          })
        );
        yield* seatDelegation([
          { hierarchy: "ledger", path: "root.books.east" },
          { hierarchy: "structure", path: "root.east" },
        ]);

        const structure = yield* expectPending(removeSeat("structure"));

        expect(
          yield* refusal(approve("inviter", structure.approvalId))
        ).toEqual(forbidden("approval:approver-denied"));

        const ledger = yield* expectPending(removeSeat("ledger"));

        yield* approve("inviter", ledger.approvalId);

        expect(
          yield* refusal(removeSeat("structure", ledger.approvalId))
        ).toEqual(forbidden("approval:invalid"));
        expect(yield* removeSeat("ledger", ledger.approvalId)).toBe("removed");
      })
    )
  );
});
