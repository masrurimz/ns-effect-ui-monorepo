import { describe, expect, it } from "@effect/vitest";
import {
  hierarchy,
  model,
  orgId,
  placement,
  roleName,
  seatId,
  subjectId,
} from "@ns-effect-ui/domain";
import type { ResourceValue, Seat } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";

const now = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const validFrom = DateTime.makeUnsafe("2026-01-01T00:00:00Z");

const seat = (
  id: string,
  role: string,
  orgPath: string,
  userId = "u1"
): Seat => ({
  id: seatId(id),
  orgId: orgId(Str.split(orgPath, ".")[0] ?? orgPath),
  placements: [placement("ledger", orgPath), placement("structure", orgPath)],
  role: roleName(role),
  userId: subjectId(userId),
  validFrom,
});

const task = (
  id: string,
  placementPath: string,
  ownerId: string
): ResourceValue => ({
  hierarchy: hierarchy("ledger"),
  id,
  ownerId: subjectId(ownerId),
  placements: [placement("ledger", placementPath)],
  type: "Task",
});

const org = (id: string, placementPath: string): ResourceValue => ({
  hierarchy: hierarchy("ledger"),
  id,
  placements: [
    placement("ledger", placementPath),
    placement("structure", placementPath),
  ],
  type: "Org",
});

describe("worked example", () => {
  it("chair of A deletes a task in A.B owned by someone else", () => {
    const grants = model.compileGrants(
      [seat("chair-a", "chair", "a"), seat("member-ab", "member", "a.b")],
      [],
      now
    );

    const decision = model.decide(grants, {
      action: "task.delete",
      resource: task("t1", "a.b", "u2"),
      subject: grants.subject,
    });

    expect(decision.allowed).toBe(true);
    expect(Arr.join(decision.reasons, " ")).toContain("grant:chair-a:role");
  });

  it("member alone cannot delete a task they do not own, but can read it", () => {
    const grants = model.compileGrants(
      [seat("member-ab", "member", "a.b")],
      [],
      now
    );

    const resource = task("t1", "a.b", "u2");

    const decision = model.decide(grants, {
      action: "task.delete",
      resource,
      subject: grants.subject,
    });

    expect(decision.allowed).toBe(false);

    const read = model.secondPass(grants, {
      action: "task.delete",
      resource,
      subject: grants.subject,
    });

    expect(read.allowed).toBe(true);
  });
});

describe("no-self-seat forbid", () => {
  it("a chair cannot assign themselves", () => {
    const grants = model.compileGrants(
      [seat("chair-a", "chair", "a")],
      [],
      now
    );

    const decision = model.decide(grants, {
      action: "org.seat.assign_member",
      context: { targetUserId: "u1" },
      resource: org("a", "a"),
      subject: grants.subject,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("forbid:no-self-seat");
  });

  it("a chair can assign someone else", () => {
    const grants = model.compileGrants(
      [seat("chair-a", "chair", "a")],
      [],
      now
    );

    const decision = model.decide(grants, {
      action: "org.seat.assign_member",
      context: { targetUserId: "u2" },
      resource: org("a", "a"),
      subject: grants.subject,
    });

    expect(decision.allowed).toBe(true);
  });

  it.each([
    "org.seat.assign_chair",
    "org.seat.assign_member",
    "org.seat.assign_officer",
    "org.seat.remove",
  ] as const)(
    "%s covers someone else's seat, never the chair's own",
    (action) => {
      const grants = model.compileGrants(
        [seat("chair-a", "chair", "a")],
        [],
        now
      );

      const [own, other, unnamed] = model.check(grants, [
        { action, context: { targetUserId: "u1" }, resource: org("a", "a") },
        { action, context: { targetUserId: "u2" }, resource: org("a", "a") },
        { action, resource: org("a", "a") },
      ]);

      expect(own?.reasons).toEqual(["forbid:no-self-seat"]);
      expect(other?.allowed).toBe(true);
      expect(unnamed?.reasons).toEqual(["missing_context"]);
    }
  );

});

