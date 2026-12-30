import { describe, expect, it } from "@effect/vitest";
import { Access, CurrentSubject } from "@ns-effect-ui/contracts";
import type { FactStore } from "@ns-effect-ui/contracts";
import {
  model,
  orgId,
  placement,
  roleName,
  seatId,
  subjectId,
  userSubject,
} from "@ns-effect-ui/domain";
import { DateTime, Effect, Layer } from "effect";
import * as Arr from "effect/Array";

const now = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const validFrom = DateTime.makeUnsafe("2026-01-01T00:00:00Z");

const memberGrants = model.compileGrants(
  [
    {
      id: seatId("member-ab"),
      orgId: orgId("a"),
      placements: [placement("ledger", "a.b")],
      role: roleName("member"),
      userId: subjectId("u2"),
      validFrom,
    },
  ],
  [],
  now
);

const chairGrants = model.compileGrants(
  [
    {
      id: seatId("chair-a"),
      orgId: orgId("a"),
      placements: [placement("ledger", "a")],
      role: roleName("chair"),
      userId: subjectId("u1"),
      validFrom,
    },
  ],
  [],
  now
);

const memberFacts: FactStore = {
  "Task:t1": { facts: { done: false }, ownerId: "u9", placements: ["a.b"] },
  "Task:t2": { facts: { done: false }, ownerId: "u9", placements: ["z"] },
  "Task:t3": { facts: { done: false }, ownerId: "u2", placements: ["a.b"] },
};

const chairFacts: FactStore = {
  "Task:t1": { facts: { done: false }, ownerId: "u9", placements: ["a.b"] },
};

const subjectLayer = (userId: string) =>
  Layer.succeed(CurrentSubject, {
    subject: userSubject(userId),
    tenantId: "a",
  });

const asMember = Effect.provide(
  Layer.merge(Access.layerTest(memberGrants, memberFacts), subjectLayer("u2"))
);

const asChair = Effect.provide(
  Layer.merge(Access.layerTest(chairGrants, chairFacts), subjectLayer("u1"))
);

describe("Access service", () => {
  it.effect("require resolves an allowed resource", () =>
    Effect.gen(function* requireAllowed() {
      const access = yield* Access;

      const resource = yield* access.require("task.read", {
        id: "t1",
        type: "Task",
      });

      expect(resource.id).toBe("t1");
    }).pipe(asMember)
  );

  it.effect("require fails Forbidden when the read is allowed", () =>
    Effect.gen(function* requireForbidden() {
      const access = yield* Access;

      const error = yield* Effect.flip(
        access.require("task.toggle", { id: "t1", type: "Task" })
      );

      expect(error._tag).toBe("Forbidden");
    }).pipe(asMember)
  );

  it.effect("require fails NotFound when even the read is denied", () =>
    Effect.gen(function* requireNotFound() {
      const access = yield* Access;

      const error = yield* Effect.flip(
        access.require("task.read", { id: "t2", type: "Task" })
      );

      expect(error._tag).toBe("NotFound");
    }).pipe(asMember)
  );

  it.effect("write runs the body with the authorized resource", () =>
    Effect.gen(function* writeBody() {
      const access = yield* Access;

      const id = yield* access.write(
        "task.toggle",
        { id: "t3", type: "Task" },
        undefined,
        {},
        (resource) => Effect.succeed(resource.id)
      );

      expect(id).toBe("t3");
    }).pipe(asMember)
  );

  it.effect("writeMany passes locked before rows and returns after rows", () =>
    Effect.gen(function* writeManyBody() {
      const access = yield* Access;

      const changed = yield* access.writeMany(
        "task.toggle",
        { ids: ["t3"] },
        undefined,
        {},
        (before) =>
          Effect.succeed(
            Arr.map(before, (resource) => ({
              after: resource,
              id: resource.id,
            }))
          )
      );

      expect(Arr.map(changed, (change) => change.id)).toEqual(["t3"]);
    }).pipe(asMember)
  );

  it.effect("writeMany fails Forbidden when an id is refused", () =>
    Effect.gen(function* writeManyRefused() {
      const access = yield* Access;

      const error = yield* Effect.flip(
        access.writeMany(
          "task.toggle",
          { ids: ["t3", "t1"] },
          undefined,
          {},
          (before) =>
            Effect.succeed(
              Arr.map(
                Arr.filter(before, (resource) => resource.id === "t3"),
                (resource) => ({ after: resource, id: resource.id })
              )
            )
        )
      );

      expect(error._tag).toBe("Forbidden");
      expect(error.message).toContain("1 of 2");
    }).pipe(asMember)
  );

  it.effect("check evaluates a batch", () =>
    Effect.gen(function* checkBatch() {
      const access = yield* Access;

      const decisions = yield* access.check([
        { action: "task.read", ref: { id: "t1", type: "Task" } },
        { action: "task.toggle", ref: { id: "t2", type: "Task" } },
      ]);

      expect(decisions[0]?.allowed).toBe(true);
      expect(decisions[1]?.allowed).toBe(false);
    }).pipe(asMember)
  );

  it.effect("filter returns the scope and grants", () =>
    Effect.gen(function* filterScope() {
      const access = yield* Access;
      const filter = yield* access.filter("task.read");

      expect(filter.subjectId).toBe("u1");
      expect(filter.action).toBe("task.read");
    }).pipe(asChair)
  );

  it.effect("grants returns the snapshot", () =>
    Effect.gen(function* grantsSnapshot() {
      const access = yield* Access;
      const snapshot = yield* access.grants;

      expect(snapshot.subject.id).toBe("u2");
    }).pipe(asMember)
  );
});
