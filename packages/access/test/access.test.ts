import { expectTypeOf, it } from "@effect/vitest";
import {
  Access,
  agentSubject,
  and,
  AuthZenConfigurationSchema,
  AuthZenEvaluationSchema,
  AuthZenEvaluationsRequestSchema,
  compileGrants,
  DeniedSchema,
  evaluateCondition,
  formatTrace,
  hierarchy,
  isWithin,
  not,
  orgId,
  placement,
  resource as resourceField,
  roleName,
  scopeAtLeast,
  ScopeSchema,
  seatId,
  subjectId,
  userSubject,
  validKindEdge,
} from "@ns-effect-ui/access";
import type {
  CompiledGrants,
  Decision,
  Delegation,
  NoContextAction,
  Placement,
  ResourceValue,
  Scope,
  ScopeForAction,
  Seat,
  WriteAction,
} from "@ns-effect-ui/access";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { describe, expect } from "vitest";

const model = Access.model(
  {
    actions: {
      "delegation.create": { hierarchy: "ref", kind: "write", on: "Org" },
      "org.create": { hierarchy: "ref", kind: "create", on: "Org" },
      "org.invite": {
        allHierarchies: true,
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "org.read": { hierarchy: "ref", kind: "read", on: "Org" },
      "org.seat.assign_chair": {
        allHierarchies: true,
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "org.seat.assign_member": {
        allHierarchies: true,
        context: Schema.Struct({ targetUserId: Schema.String }),
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "org.seat.assign_officer": {
        allHierarchies: true,
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "task.create": { hierarchy: "ledger", kind: "create", on: "Org" },
      "task.delete": { hierarchy: "ledger", kind: "write", on: "Task" },
      "task.read": { hierarchy: "ledger", kind: "read", on: "Task" },
      "task.toggle": { hierarchy: "ledger", kind: "write", on: "Task" },
    },
    ceiling: "chair",
    hierarchies: {
      ledger: {
        board: [],
        committee: ["board"],
        team: ["board", "committee"],
      },
      structure: {
        board: [],
        committee: ["board"],
        team: ["board", "committee"],
      },
    },
    locked: ["org.create", "org.invite", "org.seat.assign_member"],
    resources: {
      Org: { read: "org.read" },
      Task: { facts: ["done"], owner: true, read: "task.read" },
    },
  },
  (policy) => ({
    forbids: [
      policy
        .forbid("org.seat.assign_member")
        .named("no-self-seat")
        .when(policy.context("targetUserId").eq(policy.subject("id"))),
    ],
    roles: {
      chair: {
        "delegation.create": "subtree",
        "org.invite": "subtree",
        "org.read": "tree",
        "org.seat.assign_chair": "subtree",
        "org.seat.assign_member": "subtree",
        "org.seat.assign_officer": "subtree",
        "task.create": "subtree",
        "task.delete": "subtree",
        "task.read": "subtree",
        "task.toggle": "subtree",
      },
      member: {
        "delegation.create": "own_org",
        "org.read": "tree",
        "task.create": "own_org",
        "task.delete": "self",
        "task.read": "own_org",
        "task.toggle": "self",
      },
    },
  })
);

type Config = typeof model.config;

const { roles } = model;

const now = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const validFrom = DateTime.makeUnsafe("2026-01-01T00:00:00Z");

const seat = (
  id: string,
  role: string,
  orgPath: string,
  userId = "u1",
  extra: {
    validTo?: DateTime.Utc;
    orgEndsAt?: DateTime.Utc;
    placements?: readonly Placement[];
  } = {}
): Seat => {
  const base = {
    id: seatId(id),
    orgId: orgId(Str.split(orgPath, ".")[0] ?? orgPath),
    placements: extra.placements ?? [placement("ledger", orgPath)],
    role: roleName(role),
    userId: subjectId(userId),
    validFrom,
  };

  if (extra.validTo === undefined && extra.orgEndsAt === undefined) {
    return base;
  }

  if (extra.validTo === undefined) {
    return { ...base, orgEndsAt: extra.orgEndsAt };
  }

  if (extra.orgEndsAt === undefined) {
    return { ...base, validTo: extra.validTo };
  }

  return { ...base, orgEndsAt: extra.orgEndsAt, validTo: extra.validTo };
};

const task = (
  id: string,
  placements: readonly string[],
  ownerId?: string,
  facts?: ResourceValue["facts"]
): ResourceValue => {
  const base: ResourceValue = {
    facts,
    id,
    placements: Arr.map(placements, (item) => placement("ledger", item)),
    type: "Task",
  };

  return ownerId === undefined
    ? base
    : { ...base, ownerId: subjectId(ownerId) };
};

const org = (id: string, placements: readonly string[]): ResourceValue => ({
  hierarchy: hierarchy("ledger"),
  id,
  placements: Arr.map(placements, (item) => placement("ledger", item)),
  type: "Org",
});

const orgWith = (
  id: string,
  placements: readonly Placement[],
  hierarchyName = "ledger"
): ResourceValue => ({
  hierarchy: hierarchy(hierarchyName),
  id,
  placements,
  type: "Org",
});

type Action =
  | "org.read"
  | "task.read"
  | "task.toggle"
  | "task.delete"
  | "org.create";

const decide = (
  grants: CompiledGrants,
  action: Action,
  resource: ResourceValue
): Decision => {
  const [decision, ...rest] = model.check(grants, [{ action, resource }]);

  expect(decision).toBeDefined();
  expect(rest).toHaveLength(0);

  return (
    decision ??
    DeniedSchema.make({
      allowed: false,
      decision: false,
      reasons: ["no_grant"],
    })
  );
};

it("keeps a negation that is composed as a plain condition", () => {
  const notDone = not(resourceField("done").eq(true)).condition;
  const values = { context: undefined, resource: { done: true }, subject: {} };

  expect(evaluateCondition(and(notDone).condition, values)).toBe(false);
  expect(evaluateCondition(not(notDone).condition, values)).toBe(true);
});

describe("decide", () => {
  it("denies by default", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);
    const decision = decide(grants, "task.toggle", task("t1", ["a"], "u2"));
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("no_grant");
  });

  it("allows via grant and explains it", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);

    const decision = model.decide(grants, {
      action: "task.read",
      resource: task("t1", ["a"], "u2"),
      subject: grants.subject,
    });

    expect(decision.allowed).toBe(true);
    expect(Arr.join(decision.reasons, " ")).toContain("grant:s1:role");
    expect(formatTrace(decision)).toContain("allow");
  });

  it("forbid wins over a grant", () => {
    const grants = model.compileGrants([seat("s1", "chair", "a")], [], now);

    const decision = model.decide(grants, {
      action: "org.seat.assign_member",
      context: { targetUserId: "u1" },
      resource: org("a", ["a"]),
      subject: grants.subject,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("forbid:no-self-seat");
    expect(formatTrace(decision)).toContain("deny");
  });

  it("missing context denies but a valid context allows", () => {
    const grants = model.compileGrants([seat("s1", "chair", "a")], [], now);

    const allowed = model.decide(grants, {
      action: "org.seat.assign_member",
      context: { targetUserId: "u2" },
      resource: org("a", ["a"]),
      subject: grants.subject,
    });

    expect(allowed.allowed).toBe(true);

    const [missing] = model.check(grants, [
      { action: "org.seat.assign_member", resource: org("a", ["a"]) },
    ]);

    expect(missing?.allowed).toBe(false);
    expect(missing?.reasons).toContain("missing_context");
  });

  it("denies when subject does not match the grants", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);

    const decision = model.decide(grants, {
      action: "task.read",
      resource: task("t1", ["a"], "u2"),
      subject: userSubject("other"),
    });

    expect(decision.allowed).toBe(false);
  });

  it("a.b does not cover a.bc", () => {
    const grants = model.compileGrants([seat("s1", "chair", "a.b")], [], now);
    expect(
      decide(grants, "task.read", task("t1", ["a.bc"], "u2")).allowed
    ).toBe(false);
    expect(decide(grants, "task.read", task("t2", ["a.b"], "u2")).allowed).toBe(
      true
    );
    expect(
      decide(grants, "task.read", task("t3", ["a.b.c"], "u2")).allowed
    ).toBe(true);
  });

  it("cross-root isolation", () => {
    const grants = model.compileGrants([seat("s1", "chair", "a")], [], now);
    expect(decide(grants, "org.read", org("b", ["b"])).allowed).toBe(false);
    expect(decide(grants, "org.read", org("a", ["a"])).allowed).toBe(true);
  });

  it("ended org seats grant nothing", () => {
    const grants = model.compileGrants(
      [
        seat("s1", "chair", "a", "u1", {
          orgEndsAt: DateTime.makeUnsafe("2026-06-01T00:00:00Z"),
        }),
      ],
      [],
      now
    );

    expect(grants.grants).toEqual([]);
    expect(decide(grants, "task.read", task("t1", ["a"], "u2")).allowed).toBe(
      false
    );
  });

  it("ended seats grant nothing", () => {
    const grants = model.compileGrants(
      [
        seat("s1", "chair", "a", "u1", {
          validTo: DateTime.makeUnsafe("2026-06-01T00:00:00Z"),
        }),
      ],
      [],
      now
    );

    expect(grants.grants).toEqual([]);
  });
});

describe("compileGrants", () => {
  it("overrides never narrow", () => {
    const grants = model.compileGrants(
      [seat("s1", "member", "a")],
      [
        {
          action: "task.read",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "self",
        },
      ],
      now
    );

    expect(decide(grants, "task.read", task("t1", ["a"], "u2")).allowed).toBe(
      true
    );
  });

  it("lock-breaking overrides change nothing", () => {
    const grants = model.compileGrants(
      [seat("s1", "member", "a")],
      [
        {
          action: "org.create",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "subtree",
        },
        {
          action: "task.toggle",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "tree",
        },
        {
          action: "org.read",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "self",
        },
      ],
      now
    );

    expect(
      Option.getOrUndefined(
        Arr.findFirst(grants.grants, (g) => g.action === "org.create")
      )
    ).toBeUndefined();
    expect(
      Option.getOrUndefined(
        Arr.findFirst(
          grants.grants,
          (g) => g.action === "task.toggle" && g.scope === "tree"
        )
      )
    ).toBeUndefined();
    expect(
      Option.getOrUndefined(
        Arr.findFirst(
          grants.grants,
          (g) => g.action === "org.read" && g.scope === "self"
        )
      )
    ).toBeUndefined();
  });

  it("no override exceeds the chair scope", () => {
    const grants = model.compileGrants(
      [seat("s1", "member", "a")],
      [
        {
          action: "task.toggle",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "tree",
        },
        {
          action: "task.toggle",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "subtree",
        },
      ],
      now
    );

    const overrides = Arr.filter(
      grants.grants,
      (g) => g.action === "task.toggle" && g.source === "override"
    );

    expect(overrides).toHaveLength(1);
    expect(overrides[0]?.scope).toBe("subtree");
  });

  it("an override grants an open action but never a locked or tree-wide one", () => {
    const { grants } = model.compileGrants(
      [seat("s1", "member", "a")],
      Arr.map(
        [
          ["org.invite", "own_org"],
          ["org.seat.assign_member", "own_org"],
          ["org.read", "tree"],
          ["org.seat.assign_officer", "own_org"],
        ] as const,
        ([action, scope]) => ({
          action,
          orgId: orgId("a"),
          role: roleName("member"),
          scope,
        })
      ),
      now
    );

    expect(
      Arr.map(
        Arr.filter(grants, (grant) => grant.source === "override"),
        (grant) => [grant.action, grant.scope]
      )
    ).toEqual([["org.seat.assign_officer", "own_org"]]);
  });

  it("an override stops at the chair's own scope, or at nothing", () => {
    const narrow = Access.model(model.config, () => ({
      forbids: [],
      roles: {
        chair: { "task.read": "own_org", "task.toggle": "own_org" },
        member: { "task.toggle": "self" },
      },
    }));

    const overridden = (
      action: "task.delete" | "task.read" | "task.toggle",
      scope: Scope
    ) =>
      Arr.map(
        Arr.filter(
          narrow.compileGrants(
            [seat("s1", "member", "a")],
            [{ action, orgId: orgId("a"), role: roleName("member"), scope }],
            now
          ).grants,
          (grant) => grant.source === "override"
        ),
        (grant) => grant.scope
      );

    expect(overridden("task.toggle", "own_org")).toEqual(["own_org"]);
    expect(overridden("task.read", "self")).toEqual(["self"]);
    expect(overridden("task.toggle", "subtree")).toEqual([]);
    expect(overridden("task.delete", "self")).toEqual([]);
  });

  it("unknown roles and actions grant nothing and are reported", () => {
    const grants = model.compileGrants(
      [seat("s1", "ghost", "a"), seat("s2", "member", "a")],
      [
        {
          action: "task.nope",
          orgId: orgId("a"),
          role: roleName("member"),
          scope: "own_org",
        },
      ],
      now
    );

    expect(grants.unknownRoles).toContain("ghost");
    expect(grants.unknownActions).toContain("task.nope");
    expect(Arr.every(grants.grants, (g) => g.seatId !== "s1")).toBe(true);
  });

  it("an override on the chair role is dropped", () => {
    const grants = model.compileGrants(
      [seat("s1", "chair", "a")],
      [
        {
          action: "task.toggle",
          orgId: orgId("a"),
          role: roleName("chair"),
          scope: "own_org",
        },
      ],
      now
    );

    expect(
      Arr.filter(grants.grants, (g) => g.source === "override")
    ).toHaveLength(0);
  });

  it.prop(
    "overrides never change an allow into a deny",
    [Schema.Literals(["org.create", "task.toggle", "task.read", "org.read"])],
    (values) => {
      const [action] = values;

      const grants = model.compileGrants(
        [seat("s1", "member", "a")],
        [
          {
            action,
            orgId: orgId("a"),
            role: roleName("member"),
            scope: "self",
          },
        ],
        now
      );

      return decide(grants, "task.read", task("t1", ["a"], "u2")).allowed;
    }
  );
});

describe("authorization properties", () => {
  it.prop(
    "an override never narrows a grant",
    [ScopeSchema, Schema.Literals(["a", "a.child", "other"])],
    ([scope, placementPath]) => {
      const seats = [seat("s1", "member", "a")];
      const baseline = model.compileGrants(seats, [], now);

      const overridden = model.compileGrants(
        seats,
        [
          {
            action: "task.read",
            orgId: orgId("a"),
            role: roleName("member"),
            scope,
          },
        ],
        now
      );

      const resource = task("t1", [placementPath], "u2");

      if (model.can(baseline, "task.read", resource)) {
        expect(model.can(overridden, "task.read", resource)).toBe(true);
      }
    }
  );

  it.prop(
    "a locked action is never widened by an override",
    [ScopeSchema],
    ([scope]) => {
      const seats = [seat("s1", "member", "a")];
      const baseline = model.compileGrants(seats, [], now);

      const overridden = model.compileGrants(
        seats,
        [
          {
            action: "org.create",
            orgId: orgId("a"),
            role: roleName("member"),
            scope,
          },
        ],
        now
      );

      expect(model.can(overridden, "org.create", org("a", ["a"]))).toBe(
        model.can(baseline, "org.create", org("a", ["a"]))
      );
    }
  );

  it.prop(
    "a subtree grant never matches outside its org path",
    [Schema.Literals(["a.bc", "a.c", "b", "b.a"])],
    ([placementPath]) => {
      const grants = model.compileGrants([seat("s1", "chair", "a.b")], [], now);
      expect(model.can(grants, "task.read", task("t1", [placementPath]))).toBe(
        false
      );
    }
  );

  it.prop(
    "a forbid always beats a permit",
    [Schema.Literals(["a", "a.child"])],
    ([placementPath]) => {
      const grants = model.compileGrants([seat("s1", "chair", "a")], [], now);
      const resource = org("a", [placementPath]);

      const permitted = model.decide(grants, {
        action: "org.seat.assign_member",
        context: { targetUserId: "u2" },
        resource,
        subject: grants.subject,
      });

      const forbidden = model.decide(grants, {
        action: "org.seat.assign_member",
        context: { targetUserId: grants.subject.id },
        resource,
        subject: grants.subject,
      });

      expect(permitted.allowed).toBe(true);
      expect(forbidden.allowed).toBe(false);
      expect(forbidden.reasons).toContain("forbid:no-self-seat");
    }
  );
});

describe("scope", () => {
  it.prop(
    "scope order containment",
    [
      Schema.Literals(["none", "self", "own_org", "subtree", "tree"]),
      Schema.Literals(["none", "self", "own_org", "subtree", "tree"]),
    ],
    (values) => {
      const [left, right] = values;

      return scopeAtLeast(left, right) || scopeAtLeast(right, left);
    }
  );

  it("path prefix uses the dot boundary", () => {
    expect(isWithin("a.b", "a.bc")).toBe(false);
    expect(isWithin("a.b", "a.b.c")).toBe(true);
    expect(isWithin("a.b", "a.b")).toBe(true);
  });
});

describe("second pass", () => {
  it("distinguishes Forbidden from NotFound inputs", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);

    const denied = model.decide(grants, {
      action: "task.toggle",
      resource: task("t1", ["a"], "u2"),
      subject: grants.subject,
    });

    expect(denied.allowed).toBe(false);

    const read = model.secondPass(grants, {
      action: "task.toggle",
      resource: task("t1", ["a"], "u2"),
      subject: grants.subject,
    });

    expect(read.allowed).toBe(true);

    const hidden = model.secondPass(grants, {
      action: "task.toggle",
      resource: task("t2", ["b"], "u2"),
      subject: grants.subject,
    });

    expect(hidden.allowed).toBe(false);
  });

  it("can answers the client without a server call", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);
    expect(model.can(grants, "task.read", task("t1", ["a"], "u2"))).toBe(true);
    expect(model.can(grants, "task.toggle", task("t1", ["a"], "u2"))).toBe(
      false
    );
  });
});

describe("scope filter", () => {
  it("returns grants for the action and forbids for the action", () => {
    const grants = model.compileGrants([seat("s1", "chair", "a")], [], now);
    const filter = model.scopeFilter(grants, "task.read");
    expect(filter.subjectId).toBe("u1");
    expect(Arr.every(filter.grants, (g) => g.action === "task.read")).toBe(
      true
    );
    expect(Arr.map(filter.forbids, (f) => f.name)).not.toContain(
      "no-self-seat"
    );
  });

  it("drops grants covered by a wider grant", () => {
    const grants = model.compileGrants(
      [seat("s1", "member", "a"), seat("s2", "chair", "a")],
      [],
      now
    );

    const filter = model.scopeFilter(grants, "task.read");
    expect(filter.grants).toHaveLength(1);
    expect(filter.grants[0]?.scope).toBe("subtree");
  });
});

describe("AuthZEN schemas", () => {
  const evaluation = {
    action: { name: "task.read" },
    resource: { id: "t1", type: "Task" },
    subject: { id: "u1", type: "user" },
  };

  it("round-trips the evaluation example", () => {
    const decoded = Schema.decodeSync(AuthZenEvaluationSchema)(evaluation);

    expect(Schema.encodeSync(AuthZenEvaluationSchema)(decoded)).toEqual(
      evaluation
    );
  });

  it("round-trips the evaluations batch with semantics", () => {
    const batch = {
      evaluations: [evaluation],
      options: { evaluations_semantic: "execute_all" as const },
    };

    const decoded = Schema.decodeSync(AuthZenEvaluationsRequestSchema)(batch);

    expect(Schema.encodeSync(AuthZenEvaluationsRequestSchema)(decoded)).toEqual(
      batch
    );
  });

  it("round-trips the well-known configuration", () => {
    const configuration = {
      access_evaluation_endpoint:
        "https://api.example.com/access/v1/evaluation",
      access_evaluations_endpoint:
        "https://api.example.com/access/v1/evaluations",
      policy_decision_point: "https://api.example.com",
    };

    const decoded = Schema.decodeSync(AuthZenConfigurationSchema)(
      configuration
    );

    expect(Schema.encodeSync(AuthZenConfigurationSchema)(decoded)).toEqual(
      configuration
    );
  });
});

describe("type-level rules", () => {
  it("self is not a scope for resources without an owner", () => {
    expectTypeOf<ScopeForAction<Config, "org.read">>().toEqualTypeOf<
      Exclude<"none" | "self" | "own_org" | "subtree" | "tree", "self">
    >();
  });

  it("owner resources accept self", () => {
    expectTypeOf<ScopeForAction<Config, "task.toggle">>().toEqualTypeOf<
      "none" | "self" | "own_org" | "subtree" | "tree"
    >();
  });

  it("write actions are write kind without context", () => {
    expectTypeOf<WriteAction<Config>>().toEqualTypeOf<
      | "delegation.create"
      | "org.invite"
      | "org.seat.assign_chair"
      | "org.seat.assign_officer"
      | "task.delete"
      | "task.toggle"
    >();
  });

  it("no-context actions exclude context actions", () => {
    expectTypeOf<NoContextAction<Config>>().toEqualTypeOf<
      | "delegation.create"
      | "org.create"
      | "org.invite"
      | "org.read"
      | "org.seat.assign_chair"
      | "org.seat.assign_officer"
      | "task.create"
      | "task.delete"
      | "task.read"
      | "task.toggle"
    >();
  });

  it("decision values carry a boolean", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);

    const decision: Decision = model.decide(grants, {
      action: "task.read",
      resource: task("t1", ["a"], "u2"),
      subject: grants.subject,
    });

    expectTypeOf(decision.allowed).toEqualTypeOf<boolean>();
  });
});

describe("compileGrants helper", () => {
  it("exposes the standalone compiler", () => {
    const grants = compileGrants(
      model,
      roles,
      [seat("s1", "member", "a")],
      [],
      now
    );

    expect(grants.grants.length).toBeGreaterThan(0);
  });
});

const delegation = (
  anchors: Delegation["anchors"],
  allowedActions: Delegation["allowedActions"],
  extra: Pick<Delegation, "expiresAt" | "revokedAt">
): Delegation => ({ allowedActions, anchors, ...extra });

describe("delegated agents", () => {
  it.each([
    ["subtree", "task.read", "a", "a.b", "subtree", "a.b"],
    ["tree", "org.read", "a", "a.b", "subtree", "a.b"],
    ["own_org", "task.read", "a", "a.b", undefined, undefined],
    ["own_org", "task.read", "a.b", "a", "own_org", "a.b"],
    ["self", "task.delete", "a.b", "a", "self", "a.b"],
    ["subtree", "task.read", "a.b", "a.c", undefined, undefined],
  ] as const)(
    "intersection row %s at %s with %s gives %s at %s",
    (
      scope,
      action,
      userAnchor,
      delegationAnchor,
      expectedScope,
      expectedAnchor
    ) => {
      const role = scope === "own_org" || scope === "self" ? "member" : "chair";

      const userGrants = model.compileGrants(
        [seat("s1", role, userAnchor, "u1")],
        [],
        now
      );

      const agentGrants = model.compileGrants(
        [seat("s1", role, userAnchor, "u1")],
        [],
        now,
        agentSubject("agent1", "u1"),
        delegation([placement("ledger", delegationAnchor)], [action], {
          expiresAt: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        })
      );

      const grants = Arr.filter(
        agentGrants.grants,
        (grant) => grant.action === action
      );

      if (expectedScope === undefined || expectedAnchor === undefined) {
        expect(grants).toEqual([]);
      } else {
        const [grant] = grants;

        expect(grant?.scope).toBe(expectedScope);
        expect(grant?.anchor.path).toBe(expectedAnchor);
        expect(grant?.anchor.hierarchy).toBe("ledger");
      }

      expect(userGrants.grants.length).toBeGreaterThan(0);
    }
  );

  it("an agent without a delegation gets no grants", () => {
    const grants = model.compileGrants(
      [seat("s1", "chair", "a")],
      [],
      now,
      agentSubject("agent1", "u1")
    );

    expect(grants.grants).toEqual([]);
  });

  it("an expired or revoked delegation gets no grants", () => {
    const expired = model.compileGrants(
      [seat("s1", "chair", "a")],
      [],
      now,
      agentSubject("agent1", "u1"),
      delegation([placement("ledger", "a")], ["task.read"], {
        expiresAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
      })
    );

    const revoked = model.compileGrants(
      [seat("s1", "chair", "a")],
      [],
      now,
      agentSubject("agent1", "u1"),
      delegation([placement("ledger", "a")], ["task.read"], {
        expiresAt: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        revokedAt: DateTime.makeUnsafe("2026-06-01T00:00:00Z"),
      })
    );

    expect(expired.grants).toEqual([]);
    expect(revoked.grants).toEqual([]);
  });

  it("is dead at the exact expiry and revocation instants", () => {
    const atExpiry = model.compileGrants(
      [seat("s1", "chair", "a")],
      [],
      now,
      agentSubject("agent1", "u1"),
      delegation([placement("ledger", "a")], ["task.read"], {
        expiresAt: now,
      })
    );

    const atRevocation = model.compileGrants(
      [seat("s1", "chair", "a")],
      [],
      now,
      agentSubject("agent1", "u1"),
      delegation([placement("ledger", "a")], ["task.read"], {
        expiresAt: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        revokedAt: now,
      })
    );

    const justAlive = model.compileGrants(
      [seat("s1", "chair", "a")],
      [],
      now,
      agentSubject("agent1", "u1"),
      delegation([placement("ledger", "a")], ["task.read"], {
        expiresAt: DateTime.makeUnsafe("2026-12-08T00:00:01Z"),
      })
    );

    expect(atExpiry.grants).toEqual([]);
    expect(atRevocation.grants).toEqual([]);
    expect(justAlive.grants.length).toBeGreaterThan(0);
  });

  it.prop(
    "an agent's grants never exceed its user's grants",
    [
      Schema.Literals(["a", "a.b", "a.c", "other"]),
      Schema.Literals(["a", "a.b", "a.c", "other"]),
    ],
    ([userAnchor, delegationAnchor]) => {
      const userGrants = model.compileGrants(
        [seat("s1", "chair", userAnchor)],
        [],
        now
      );

      const agentGrants = model.compileGrants(
        [seat("s1", "chair", userAnchor)],
        [],
        now,
        agentSubject("agent1", "u1"),
        delegation([placement("ledger", delegationAnchor)], ["task.read"], {
          expiresAt: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        })
      );

      for (const grant of agentGrants.grants) {
        expect(
          Arr.some(
            userGrants.grants,
            (userGrant) =>
              userGrant.action === grant.action &&
              userGrant.anchor.hierarchy === grant.anchor.hierarchy &&
              userGrant.seatId === grant.seatId
          )
        ).toBe(true);
      }
    }
  );
});

describe("hierarchies and kinds", () => {
  it("a grant never covers a placement in another hierarchy", () => {
    const grants = model.compileGrants([seat("s1", "chair", "a")], [], now);

    const resource = {
      facts: {},
      id: "t1",
      placements: [placement("structure", "a")],
      type: "Task",
    } satisfies ResourceValue;

    expect(model.can(grants, "task.read", resource)).toBe(false);
  });

  it.each(["org.invite", "org.seat.assign_member"] as const)(
    "assign and invite actions require every placement hierarchy for %s",
    (action) => {
      const seatPlacements = [
        placement("ledger", "a"),
        placement("structure", "a"),
      ];

      const grants = model.compileGrants(
        [seat("s1", "chair", "a", "u1", { placements: seatPlacements })],
        [],
        now
      );

      const both = orgWith("a", seatPlacements);

      const ledgerOnly = model.compileGrants(
        [
          seat("s1", "chair", "a", "u1", {
            placements: [placement("ledger", "a")],
          }),
        ],
        [],
        now
      );

      if (action === "org.seat.assign_member") {
        expect(
          model.decide(grants, {
            action,
            context: { targetUserId: "u2" },
            resource: both,
            subject: grants.subject,
          }).allowed
        ).toBe(true);
        expect(
          model.decide(ledgerOnly, {
            action,
            context: { targetUserId: "u2" },
            resource: both,
            subject: ledgerOnly.subject,
          }).allowed
        ).toBe(false);
      } else {
        expect(
          model.decide(grants, {
            action,
            resource: both,
            subject: grants.subject,
          }).allowed
        ).toBe(true);
        expect(
          model.decide(ledgerOnly, {
            action,
            resource: both,
            subject: ledgerOnly.subject,
          }).allowed
        ).toBe(false);
      }
    }
  );

  it("delegation.create compiles as a hierarchy-reference action", () => {
    const grants = model.compileGrants([seat("s1", "member", "a")], [], now);

    const grant = Option.getOrUndefined(
      Arr.findFirst(
        grants.grants,
        (item) => item.action === "delegation.create"
      )
    );

    expect(grant?.anchor.hierarchy).toBe("ledger");
    expect(grant?.anchor.path).toBe("a");
    expect(grant?.scope).toBe("own_org");
  });

  it.each([
    ["ledger", "board", "committee", true],
    ["ledger", "committee", "team", true],
    ["ledger", "team", "committee", false],
    ["structure", "team", "team", false],
  ] as const)(
    "kind edge %s %s to %s is %s",
    (hierarchyName, parent, child, expected) => {
      expect(model.validKindEdge(hierarchyName, parent, child)).toBe(expected);
      expect(
        validKindEdge(model.hierarchies, hierarchyName, parent, child)
      ).toBe(expected);
    }
  );

  it.prop(
    "edge validation rejects disallowed nesting",
    [
      Schema.Literals(["board", "committee", "team"]),
      Schema.Literals(["board", "committee", "team"]),
    ],
    ([parent, child]) => {
      const allowed =
        model.hierarchies["ledger"]?.[child]?.includes(parent) ?? false;

      expect(model.validKindEdge("ledger", parent, child)).toBe(allowed);
    }
  );
});
