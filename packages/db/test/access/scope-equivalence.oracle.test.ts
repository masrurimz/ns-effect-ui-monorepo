import { layer } from "@effect/vitest";
import type { Condition, Override, Scope, Seat } from "@ns-effect-ui/domain";
import {
  and as allOf,
  model,
  not,
  or as anyOf,
  orgId,
  placement,
  resource,
  roleName,
  roles,
  seatId,
  subject,
  subjectId,
  userSubject,
} from "@ns-effect-ui/domain";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { and, inArray } from "drizzle-orm";
import {
  ConfigProvider,
  Context,
  DateTime,
  Effect,
  Layer,
  Match,
  Ref,
} from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Rec from "effect/Record";
import * as Str from "effect/String";
import * as fc from "fast-check";

import { roleOverrides, seats } from "../../src/access/schema.ts";
import { scopeWhere } from "../../src/access/scope-where.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { orgKinds, orgPaths, orgs } from "../../src/orgs/schema.ts";
import { tasks } from "../../src/tasks/schema.ts";
import { oracleBridge } from "../support/oracle-bridge.ts";
import { TestPostgres } from "../support/postgres.ts";

const rolesList = ["chair", "officer", "member"] as const;

const overrideScopes = ["self", "own_org", "subtree"] as const;

const actions = ["task.read", "task.toggle", "task.delete"] as const;

type TaskAction = (typeof actions)[number];

const users = ["u0", "u1", "u2"] as const;

const seatRoles = [...rolesList, "auditor"] as const;

const windows = [
  "current",
  "ends-now",
  "ends-later",
  "starts-now",
  "starts-later",
] as const;

type Window = (typeof windows)[number];

const liveWindows = new Set<Window>(["current", "ends-later", "starts-now"]);

const now = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const afterNow = DateTime.add(now, { seconds: 1 });

const epoch = DateTime.makeUnsafe("2020-01-01T00:00:00Z");

interface TreeHistory {
  readonly nodes: readonly (number | null)[];
  readonly seats: readonly {
    readonly node: number;
    readonly role: (typeof seatRoles)[number];
    readonly user: number;
    readonly window: Window;
  }[];
  readonly overrides: readonly {
    readonly node: number;
    readonly role: (typeof rolesList)[number];
    readonly action: TaskAction;
    readonly scope: (typeof overrideScopes)[number];
  }[];
  readonly tasks: readonly {
    readonly done: boolean;
    readonly node: number;
    readonly owner: number;
  }[];
}

interface TreeNode {
  readonly id: string;
  readonly parentId: string | null;
  readonly path: string;
}

interface Tree {
  readonly nodes: readonly TreeNode[];
  readonly seatRows: readonly {
    readonly id: string;
    readonly node: TreeNode;
    readonly role: string;
    readonly user: string;
    readonly window: Window;
  }[];
  readonly overrides: readonly {
    readonly action: TaskAction;
    readonly node: TreeNode;
    readonly role: string;
    readonly scope: (typeof overrideScopes)[number];
  }[];
  readonly taskRows: readonly {
    readonly done: boolean;
    readonly id: string;
    readonly node: TreeNode;
    readonly owner: string;
  }[];
}

const pick = <T>(items: readonly T[], index: number): T => {
  const item = items[index % items.length];

  if (item === undefined) {
    throw new Error("cannot choose from an empty list");
  }

  return item;
};

const treeHistory: fc.Arbitrary<TreeHistory> = fc.record({
  nodes: fc.array(fc.option(fc.nat(6), { freq: 4, nil: null }), {
    maxLength: 7,
    minLength: 1,
    size: "max",
  }),
  overrides: fc.array(
    fc.record({
      action: fc.constantFrom(...actions),
      node: fc.nat(9),
      role: fc.constantFrom(...rolesList),
      scope: fc.constantFrom(...overrideScopes),
    }),
    { maxLength: 2, size: "max" }
  ),
  seats: fc.array(
    fc.record({
      node: fc.nat(9),
      role: fc.constantFrom(...seatRoles),
      user: fc.nat(2),
      window: fc.constantFrom(...windows),
    }),
    { maxLength: 5, minLength: 1, size: "max" }
  ),
  tasks: fc.array(
    fc.record({ done: fc.boolean(), node: fc.nat(9), owner: fc.nat(2) }),
    { maxLength: 6, minLength: 1, size: "max" }
  ),
});

const anchor: TreeNode = { id: "za", parentId: null, path: "za" };

const prefixSibling: TreeNode = { id: "zax", parentId: null, path: "zax" };

const anchorChild: TreeNode = { id: "zb", parentId: "za", path: "za.zb" };

const buildTree = (history: TreeHistory): Tree => {
  const drawn: TreeNode[] = [];

  for (const [index, parentIndex] of history.nodes.entries()) {
    const parent =
      index === 0 || parentIndex === null
        ? undefined
        : pick(drawn, parentIndex);

    const id = `o${index}`;

    drawn.push({
      id,
      parentId: parent?.id ?? null,
      path: parent === undefined ? id : `${parent.path}.${id}`,
    });
  }

  const nodes = [anchor, prefixSibling, anchorChild, ...drawn];

  const seatRows = [
    ...new Map(
      Arr.map(
        [
          ...Arr.map(history.seats, (seat, index) => ({
            id: `s${index}`,
            node: pick(nodes, seat.node),
            role: seat.role,
            user: pick(users, seat.user),
            window: seat.window,
          })),
          {
            id: "bs0",
            node: anchor,
            role: "chair",
            user: users[0],
            window: "current" as const,
          },
          {
            id: "bs1",
            node: anchor,
            role: "member",
            user: users[1],
            window: "current" as const,
          },
        ],
        (seat) => [`${seat.user}|${seat.node.id}|${seat.role}`, seat]
      )
    ).values(),
  ];

  const overrides = [
    ...new Map(
      Arr.map(history.overrides, (override) => {
        const node = pick(nodes, override.node);

        return [
          `${node.id}|${override.role}|${override.action}`,
          { ...override, node },
        ];
      })
    ).values(),
  ];

  const taskRows = [
    ...Arr.map(history.tasks, (task, index) => ({
      done: task.done,
      id: `t${index}`,
      node: pick(nodes, task.node),
      owner: pick(users, task.owner),
    })),
    { done: false, id: "bt0", node: prefixSibling, owner: users[0] },
    { done: true, id: "bt1", node: anchorChild, owner: users[2] },
    { done: false, id: "bt2", node: anchor, owner: users[2] },
    { done: true, id: "bt3", node: anchor, owner: users[1] },
  ];

  return { nodes, overrides, seatRows, taskRows };
};

const scopeRanks: Record<Scope, number> = {
  none: 0,
  own_org: 2,
  self: 1,
  subtree: 3,
  tree: 4,
};

const roleScope = (role: string, action: TaskAction): Scope => {
  const row = Option.getOrUndefined(
    Arr.findFirst(Rec.toEntries(roles), ([name]) => name === role)
  )?.[1];

  return row?.[action] ?? "none";
};

type WrongCover =
  | "ownOrgAsSubtree"
  | "prefixSubtree"
  | "selfWithoutOwner"
  | "overrideIgnored"
  | "windowIgnored"
  | undefined;

const coversTask = (
  scope: Scope,
  seatNode: TreeNode,
  userId: string,
  task: Tree["taskRows"][number],
  wrong?: WrongCover
): boolean => {
  const withinSubtree =
    task.node.path === seatNode.path ||
    Str.startsWith(task.node.path, `${seatNode.path}.`);

  if (scope === "none") {
    return false;
  }

  if (scope === "self") {
    return (
      task.node.id === seatNode.id &&
      (wrong === "selfWithoutOwner" || task.owner === userId)
    );
  }

  if (scope === "own_org") {
    return wrong === "ownOrgAsSubtree"
      ? withinSubtree
      : task.node.id === seatNode.id;
  }

  if (scope === "subtree") {
    return wrong === "prefixSubtree"
      ? Str.startsWith(task.node.path, seatNode.path)
      : withinSubtree;
  }

  return Str.split(task.node.path, ".")[0] === Str.split(seatNode.path, ".")[0];
};

const overrideApplies = (
  override: Tree["overrides"][number],
  seat: Tree["seatRows"][number],
  action: TaskAction
): boolean =>
  override.action === action &&
  override.node.id === seat.node.id &&
  override.role === seat.role &&
  seat.role !== "chair" &&
  scopeRanks[override.scope] <= scopeRanks[roleScope("chair", action)];

const expectedIds = (
  tree: Tree,
  userId: string,
  action: TaskAction,
  wrong?: WrongCover
): readonly string[] =>
  Arr.sort(
    Arr.map(
      Arr.filter(tree.taskRows, (task) =>
        Arr.some(
          Arr.filter(
            tree.seatRows,
            (seat) =>
              seat.user === userId &&
              (wrong === "windowIgnored" || liveWindows.has(seat.window))
          ),
          (seat) => {
            const scopes: Scope[] = [roleScope(seat.role, action)];

            if (wrong !== "overrideIgnored") {
              for (const override of tree.overrides) {
                if (overrideApplies(override, seat, action)) {
                  scopes.push(override.scope);
                }
              }
            }

            return Arr.some(scopes, (scope) =>
              coversTask(scope, seat.node, userId, task, wrong)
            );
          }
        )
      ),
      (task) => task.id
    ),
    Order.String
  );

type Visible = Record<string, Record<string, readonly string[]>>;

const visibleFor = (
  answer: (userId: string, action: TaskAction) => readonly string[]
): Visible =>
  Rec.fromEntries(
    Arr.map(users, (userId) => [
      userId,
      Rec.fromEntries(
        Arr.map(actions, (action) => [action, answer(userId, action)])
      ),
    ])
  );

const corrupted = (value: Visible): readonly Observation[] => [
  { checkpoint: "visible", value },
];

const treeStates = (tree: Tree): readonly string[] => {
  const widens = Arr.some(tree.overrides, (override) =>
    Arr.some(
      tree.seatRows,
      (seat) =>
        overrideApplies(override, seat, override.action) &&
        scopeRanks[override.scope] >
          scopeRanks[roleScope(seat.role, override.action)]
    )
  );

  const onChair = Arr.some(tree.overrides, (override) =>
    Arr.some(
      tree.seatRows,
      (seat) =>
        seat.role === "chair" &&
        override.role === "chair" &&
        override.node.id === seat.node.id
    )
  );

  const selfBesideOwnOrg = Arr.some(tree.seatRows, (seat) =>
    Arr.some(
      tree.seatRows,
      (other) =>
        seat.user === other.user &&
        seat.node.id === other.node.id &&
        liveWindows.has(seat.window) &&
        liveWindows.has(other.window) &&
        Arr.some(
          actions,
          (action) =>
            roleScope(seat.role, action) === "self" &&
            roleScope(other.role, action) === "own_org"
        )
    )
  );

  return [
    ...(widens ? ["override-widens"] : []),
    ...(onChair ? ["override-on-chair"] : []),
    ...(selfBesideOwnOrg ? ["self-beside-own-org"] : []),
  ];
};

const boundaryHistory: TreeHistory = {
  nodes: [null],
  overrides: [],
  seats: [{ node: 0, role: "chair", user: 2, window: "ends-now" }],
  tasks: [{ done: false, node: 3, owner: 0 }],
};

class Histories extends Context.Service<Histories, Ref.Ref<number>>()(
  "test/Histories"
) {}

const database = Layer.unwrap(
  Effect.gen(function* oracleDatabase() {
    const url = yield* (yield* TestPostgres).database;

    return Database.layer.pipe(
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromEnv({ env: { DATABASE_URL: url } })
        )
      )
    );
  })
).pipe(Layer.provide(TestPostgres.layer));

const bridge = oracleBridge(
  Layer.merge(database, Layer.effect(Histories, Ref.make(0)))
);

interface Physical {
  readonly id: (logical: string) => string;
  readonly path: (logical: string) => string;
  readonly tenantId: string;
}

const physical = Effect.gen(function* nameNextHistory() {
  const sequence = yield* Ref.updateAndGet(yield* Histories, (n) => n + 1);
  const prefix = `h${sequence}x`;
  const id = (logical: string) => `${prefix}${logical}`;

  return {
    id,
    path: (logical: string) =>
      Arr.join(Arr.map(Str.split(logical, "."), id), "."),
    tenantId: prefix,
  } satisfies Physical;
});

const insertTree = (tree: Tree, names: Physical) =>
  Effect.gen(function* insertTreeRows() {
    const db = yield* Database;
    const { id, path, tenantId } = names;

    yield* db.insert(user).values(
      Arr.map(users, (userId) => ({
        email: `${id(userId)}@example.com`,
        id: id(userId),
        name: userId,
      }))
    );

    yield* db.withTenant(
      tenantId,
      Effect.gen(function* insertTenantTree() {
        yield* db
          .insert(orgKinds)
          .values([{ baseKind: "team", id: "team", tenantId }]);
        yield* db.insert(orgs).values(
          Arr.map(tree.nodes, (node) => ({
            id: id(node.id),
            kindId: "team",
            name: node.id,
            tenantId,
          }))
        );
        yield* db.insert(orgPaths).values(
          Arr.map(tree.nodes, (node) => ({
            hierarchy: "ledger",
            orgId: id(node.id),
            path: path(node.path),
            tenantId,
          }))
        );
        yield* db.insert(seats).values(
          Arr.map(tree.seatRows, (seat) => ({
            id: id(seat.id),
            orgId: id(seat.node.id),
            roleKey: seat.role,
            tenantId,
            userId: id(seat.user),
            validFrom: DateTime.toDateUtc(epoch),
          }))
        );

        if (tree.overrides.length > 0) {
          yield* db.insert(roleOverrides).values(
            Arr.map(tree.overrides, (override) => ({
              action: override.action,
              orgId: id(override.node.id),
              roleKey: override.role,
              scope: override.scope,
              tenantId,
            }))
          );
        }

        yield* db.insert(tasks).values(
          Arr.map(tree.taskRows, (task) => ({
            done: task.done,
            id: id(task.id),
            ledgerPath: path(task.node.path),
            orgId: id(task.node.id),
            ownerId: id(task.owner),
            priority: "low",
            tag: "core",
            tenantId,
            title: task.id,
          }))
        );
      })
    );
  });

const listIds = (
  tree: Tree,
  names: Physical,
  filter: Parameters<typeof scopeWhere>[1]
) =>
  Effect.gen(function* listVisible() {
    const db = yield* Database;

    const rows = yield* db.withTenant(
      names.tenantId,
      db
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(
            inArray(
              tasks.id,
              Arr.map(tree.taskRows, (task) => names.id(task.id))
            ),
            scopeWhere(tasks, filter)
          )
        )
    );

    return Arr.sort(
      Arr.map(rows, (row) => Str.slice(row.id, names.tenantId.length)),
      Order.String
    );
  });

const grantedVisible = (tree: Tree) =>
  Effect.gen(function* composeLikeTasksRepository() {
    const names = yield* physical;

    yield* insertTree(tree, names);

    const domainSeats: readonly Seat[] = Arr.map(tree.seatRows, (seat) => ({
      id: seatId(names.id(seat.id)),
      orgId: orgId(names.id(seat.node.id)),
      placements: [placement("ledger", names.path(seat.node.path))],
      role: roleName(seat.role),
      userId: subjectId(names.id(seat.user)),
      validFrom: {
        current: epoch,
        "ends-later": epoch,
        "ends-now": epoch,
        "starts-later": afterNow,
        "starts-now": now,
      }[seat.window],
      validTo: {
        current: undefined,
        "ends-later": afterNow,
        "ends-now": now,
        "starts-later": undefined,
        "starts-now": undefined,
      }[seat.window],
    }));

    const overrides: readonly Override[] = Arr.map(
      tree.overrides,
      (override) => ({
        action: override.action,
        orgId: orgId(names.id(override.node.id)),
        role: roleName(override.role),
        scope: override.scope,
      })
    );

    const answers: Visible = {};

    for (const userId of users) {
      const grants = model.compileGrants(
        domainSeats,
        overrides,
        now,
        userSubject(names.id(userId))
      );

      const byAction: Record<string, readonly string[]> = {};

      for (const action of actions) {
        byAction[action] = yield* listIds(
          tree,
          names,
          model.scopeFilter(grants, action)
        );
      }

      answers[userId] = byAction;
    }

    return answers;
  });

type ConditionHistory =
  | { readonly kind: "done"; readonly equal: boolean; readonly value: boolean }
  | {
      readonly kind: "owner";
      readonly equal: boolean;
      readonly user: number;
    }
  | { readonly kind: "self"; readonly equal: boolean }
  | { readonly kind: "org"; readonly equal: boolean; readonly node: number }
  | { readonly kind: "ownerIn"; readonly users: readonly number[] }
  | {
      readonly kind: "and";
      readonly parts: readonly ConditionHistory[];
    }
  | {
      readonly kind: "or";
      readonly parts: readonly ConditionHistory[];
    }
  | { readonly kind: "not"; readonly part: ConditionHistory };

interface FilterHistory {
  readonly tree: TreeHistory;
  readonly subject: number;
  readonly grants: readonly {
    readonly node: number;
    readonly scope: "self" | "own_org" | "subtree" | "tree";
  }[];
  readonly forbids: readonly ConditionHistory[];
}

const { condition: conditionHistory } = fc.letrec<{
  condition: ConditionHistory;
}>((tie) => ({
  condition: fc.oneof(
    { depthSize: "small", maxDepth: 2, withCrossShrink: true },
    fc.record({
      equal: fc.boolean(),
      kind: fc.constant("done" as const),
      value: fc.boolean(),
    }),
    fc.record({
      equal: fc.boolean(),
      kind: fc.constant("owner" as const),
      user: fc.nat(2),
    }),
    fc.record({ equal: fc.boolean(), kind: fc.constant("self" as const) }),
    fc.record({
      equal: fc.boolean(),
      kind: fc.constant("org" as const),
      node: fc.nat(9),
    }),
    fc.record({
      kind: fc.constant("ownerIn" as const),
      users: fc.array(fc.nat(2), { maxLength: 2, minLength: 1 }),
    }),
    fc.record({
      kind: fc.constant("and" as const),
      parts: fc.array(tie("condition"), { maxLength: 3 }),
    }),
    fc.record({
      kind: fc.constant("or" as const),
      parts: fc.array(tie("condition"), { maxLength: 3 }),
    }),
    fc.record({
      kind: fc.constant("not" as const),
      part: tie("condition"),
    })
  ),
}));

const filterHistory: fc.Arbitrary<FilterHistory> = fc.record({
  forbids: fc.array(conditionHistory, { maxLength: 2, size: "max" }),
  grants: fc.array(
    fc.record({
      node: fc.nat(9),
      scope: fc.constantFrom(
        "self" as const,
        "own_org" as const,
        "subtree" as const,
        "tree" as const
      ),
    }),
    { maxLength: 3, size: "max" }
  ),
  subject: fc.nat(2),
  tree: treeHistory,
});

interface FilterPlan {
  readonly tree: Tree;
  readonly subject: string;
  readonly grants: readonly {
    readonly node: TreeNode;
    readonly scope: "self" | "own_org" | "subtree" | "tree";
  }[];
  readonly forbids: readonly ConditionHistory[];
}

const resolveFilter = (history: FilterHistory): FilterPlan => {
  const tree = buildTree(history.tree);

  return {
    forbids: history.forbids,
    grants: Arr.map(history.grants, (grant) => ({
      node: pick(tree.nodes, grant.node),
      scope: grant.scope,
    })),
    subject: pick(users, history.subject),
    tree,
  };
};

const holds = (
  condition: ConditionHistory,
  task: Tree["taskRows"][number],
  plan: FilterPlan
): boolean =>
  Match.value(condition).pipe(
    Match.discriminatorsExhaustive("kind")({
      and: (node) => Arr.every(node.parts, (part) => holds(part, task, plan)),
      done: (node) => (task.done === node.value) === node.equal,
      not: (node) => !holds(node.part, task, plan),
      or: (node) => Arr.some(node.parts, (part) => holds(part, task, plan)),
      org: (node) =>
        (task.node.id === pick(plan.tree.nodes, node.node).id) === node.equal,
      owner: (node) => (task.owner === pick(users, node.user)) === node.equal,
      ownerIn: (node) =>
        Arr.some(node.users, (index) => task.owner === pick(users, index)),
      self: (node) => (task.owner === plan.subject) === node.equal,
    })
  );

type WrongFilter = "forbidsIgnored" | "grantsIgnored" | undefined;

const filteredIds = (
  plan: FilterPlan,
  wrong?: WrongFilter
): readonly string[] =>
  Arr.sort(
    Arr.map(
      Arr.filter(
        plan.tree.taskRows,
        (task) =>
          (wrong === "grantsIgnored" ||
            Arr.some(plan.grants, (grant) =>
              coversTask(grant.scope, grant.node, plan.subject, task)
            )) &&
          (wrong === "forbidsIgnored" ||
            !Arr.some(plan.forbids, (condition) =>
              holds(condition, task, plan)
            ))
      ),
      (task) => task.id
    ),
    Order.String
  );

const comparison = (
  field: string,
  value: string | boolean,
  equal: boolean
): Condition =>
  equal
    ? resource(field).eq(value).condition
    : resource(field).neq(value).condition;

const productionCondition = (
  condition: ConditionHistory,
  plan: FilterPlan,
  names: Physical
): Condition =>
  Match.value(condition).pipe(
    Match.discriminatorsExhaustive("kind")({
      and: (node) =>
        allOf(
          ...Arr.map(node.parts, (part) =>
            productionCondition(part, plan, names)
          )
        ).condition,
      done: (node) => comparison("done", node.value, node.equal),
      not: (node) => not(productionCondition(node.part, plan, names)).condition,
      or: (node) =>
        anyOf(
          ...Arr.map(node.parts, (part) =>
            productionCondition(part, plan, names)
          )
        ).condition,
      org: (node) =>
        comparison(
          "orgId",
          names.id(pick(plan.tree.nodes, node.node).id),
          node.equal
        ),
      owner: (node) =>
        comparison("ownerId", names.id(pick(users, node.user)), node.equal),
      ownerIn: (node) =>
        resource("ownerId").in(
          Arr.map(node.users, (index) => names.id(pick(users, index)))
        ).condition,
      self: (node) =>
        node.equal
          ? resource("ownerId").eq(subject("id")).condition
          : resource("ownerId").neq(subject("id")).condition,
    })
  );

const filtered = (plan: FilterPlan) =>
  Effect.gen(function* runFilter() {
    const names = yield* physical;

    yield* insertTree(plan.tree, names);

    return yield* listIds(plan.tree, names, {
      action: "task.read",
      forbids: Arr.map(plan.forbids, (condition, index) => ({
        actions: ["task.read"],
        condition: productionCondition(condition, plan, names),
        name: `forbid-${index}`,
      })),
      grants: Arr.map(plan.grants, (grant, index) => ({
        action: "task.read",
        anchor: {
          ...placement("ledger", names.path(grant.node.path)),
          kind: "org",
        },
        scope: grant.scope,
        seatId: seatId(`g${index}`),
        source: "role",
      })),
      subjectId: names.id(plan.subject),
    });
  });

const filterStates = (plan: FilterPlan): readonly string[] => [
  ...(Arr.some(plan.grants, (grant) => grant.scope === "tree")
    ? ["tree-grant"]
    : []),
  ...(Arr.some(plan.forbids, (condition) => condition.kind === "ownerIn")
    ? ["in-condition"]
    : []),
  ...(Arr.some(
    plan.forbids,
    (condition) => condition.kind === "and" || condition.kind === "or"
  )
    ? ["compound-condition"]
    : []),
];

const observed = <A, E, R>(
  observe: (checkpoint: string, value: A | "production failed") => void,
  checkpoint: string,
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.catchCause(() => Effect.succeed("production failed" as const)),
    Effect.flatMap((value) =>
      Effect.sync(() => {
        observe(checkpoint, value);
      })
    )
  );

layer(bridge.layer, { excludeTestServices: true, timeout: "180 seconds" })(
  "scopeWhere agrees with the independent scope rule",
  () => {
    oracleProperty({
      calibrations: [
        {
          corrupt: (_trace, tree) =>
            corrupted(
              visibleFor(() =>
                Arr.sort(
                  Arr.map(tree.taskRows, (task) => task.id),
                  Order.String
                )
              )
            ),
          history: { fixed: "boundary witness" },
          law: "visible",
          name: "allow-all",
        },
        {
          corrupt: () => corrupted(visibleFor(() => [])),
          history: { fixed: "boundary witness" },
          law: "visible",
          name: "deny-all",
        },
        ...Arr.map(
          ["ownOrgAsSubtree", "prefixSubtree", "selfWithoutOwner"] as const,
          (wrong) => ({
            corrupt: (_trace: readonly Observation[], tree: Tree) =>
              corrupted(
                visibleFor((userId, action) =>
                  expectedIds(tree, userId, action, wrong)
                )
              ),
            history: { fixed: "boundary witness" },
            law: "visible",
            name: wrong,
          })
        ),
        {
          corrupt: (_trace, tree) =>
            corrupted(
              visibleFor((userId, action) =>
                expectedIds(tree, userId, action, "overrideIgnored")
              )
            ),
          history: { constructed: "widening override" },
          law: "visible",
          name: "override ignored",
        },
        {
          corrupt: (_trace, tree) =>
            corrupted(
              visibleFor((userId, action) =>
                expectedIds(tree, userId, action, "windowIgnored")
              )
            ),
          history: { fixed: "boundary witness" },
          law: "visible",
          name: "ended seats still grant",
        },
      ],
      check: (_tree, observations, expected) =>
        differs("visible", "visible", observations[0]?.value, expected) ?? pass,
      driver: (tree, observe) =>
        bridge.run(observed(observe, "visible", grantedVisible(tree))),
      histories: {
        arbitrary: treeHistory,
        constructed: [
          {
            build: (generated) => ({
              ...generated,
              overrides: [
                ...generated.overrides.slice(0, 1),
                {
                  action: "task.read",
                  node: 0,
                  role: "member",
                  scope: "subtree",
                },
              ],
            }),
            enters: ["override-widens"],
            name: "widening override",
          },
          {
            build: (generated) => ({
              ...generated,
              overrides: [
                ...generated.overrides.slice(0, 1),
                { action: "task.read", node: 0, role: "chair", scope: "self" },
              ],
            }),
            enters: ["override-on-chair"],
            name: "override on a chair",
          },
          {
            build: (generated) => ({
              ...generated,
              overrides: [],
              seats: [
                { node: 0, role: "member", user: 2, window: "current" },
                { node: 0, role: "officer", user: 2, window: "current" },
              ],
              tasks: [{ done: false, node: 0, owner: 0 }],
            }),
            enters: ["self-beside-own-org"],
            name: "own-only seat beside a unit seat",
          },
        ],
        fixed: [{ history: boundaryHistory, name: "boundary witness" }],
        fixedSeeds: [0],
        runs: 25,
        states: ["override-widens", "override-on-chair", "self-beside-own-org"],
      },
      id: "scope-filter-equivalence",
      law: {
        authority:
          "packages/domain/src/access.ts role table and packages/access/src/grants.ts override rules",
        limits:
          "Task read, toggle and delete on the ledger hierarchy and user subjects. No delegation, agent subject or context. Sorted id sets, so no row order.",
        statement:
          "scopeWhere over compileGrants and scopeFilter returns exactly the tasks that the role table and the applicable overrides of each seat live at the instant allow each user for each task action.",
      },
      model: (tree) =>
        visibleFor((userId, action) => expectedIds(tree, userId, action)),
      owns: [
        "packages/db/src/access/scope-where.ts",
        "packages/access/src/scope-filter.ts",
        "packages/access/src/grants.ts#compileGrants",
      ],
      reached: (tree) => treeStates(tree),
      resolve: buildTree,
    });

    oracleProperty({
      calibrations: [
        {
          corrupt: (_trace, plan) => [
            { checkpoint: "ids", value: filteredIds(plan, "forbidsIgnored") },
          ],
          history: { fixed: "tree grant with a list condition" },
          law: "ids",
          name: "forbids ignored",
        },
        {
          corrupt: (_trace, plan) => [
            { checkpoint: "ids", value: filteredIds(plan, "grantsIgnored") },
          ],
          history: { fixed: "tree grant with a list condition" },
          law: "ids",
          name: "grants ignored",
        },
      ],
      check: (_plan, observations, expected) =>
        differs("ids", "ids", observations[0]?.value, expected) ?? pass,
      driver: (plan, observe) =>
        bridge.run(observed(observe, "ids", filtered(plan))),
      histories: {
        arbitrary: filterHistory,
        constructed: [
          {
            build: (generated) => ({
              ...generated,
              grants: [
                ...generated.grants.slice(0, 2),
                { node: 2, scope: "tree" },
              ],
            }),
            enters: ["tree-grant"],
            name: "tree grant",
          },
          {
            build: (generated) => ({
              ...generated,
              forbids: [
                ...generated.forbids.slice(0, 1),
                { kind: "ownerIn", users: [1, 2] },
              ],
            }),
            enters: ["in-condition"],
            name: "list condition",
          },
          {
            build: (generated) => ({
              ...generated,
              forbids: [
                ...generated.forbids.slice(0, 1),
                {
                  kind: "and",
                  parts: [
                    { equal: true, kind: "done", value: true },
                    { equal: false, kind: "self" },
                  ],
                },
              ],
            }),
            enters: ["compound-condition"],
            name: "compound condition",
          },
        ],
        fixed: [
          {
            history: {
              forbids: [{ kind: "ownerIn", users: [2] }],
              grants: [{ node: 0, scope: "tree" }],
              subject: 1,
              tree: boundaryHistory,
            },
            name: "tree grant with a list condition",
          },
        ],
        fixedSeeds: [0],
        runs: 25,
        states: ["tree-grant", "in-condition", "compound-condition"],
      },
      id: "scope-filter-translation",
      law: {
        authority:
          "packages/access/src/grants.ts scopes and packages/access/src/condition.ts evaluateCondition",
        limits:
          "Task rows only, with conditions over done, ownerId, orgId and the subject id. Context conditions are refused by the separate scope-where tests.",
        statement:
          "scopeWhere keeps a task when some grant covers it and no forbid condition holds for it.",
      },
      model: (plan) => filteredIds(plan),
      owns: ["packages/db/src/access/scope-where.ts"],
      reached: (plan) => filterStates(plan),
      resolve: resolveFilter,
    });
  }
);
