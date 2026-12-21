import { expect, layer } from "@effect/vitest";
import type { Override, Scope, Seat } from "@ns-effect-ui/domain";
import {
  model,
  orgId,
  placement,
  roleName,
  roles,
  seatId,
  subjectId,
  userSubject,
} from "@ns-effect-ui/domain";
import { and, inArray } from "drizzle-orm";
import { ConfigProvider, DateTime, Effect } from "effect";

import { roleOverrides, seats } from "../../src/access/schema.ts";
import { scopeWhere } from "../../src/access/scope-where.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { orgKinds, orgPaths, orgs } from "../../src/orgs/schema.ts";
import { tasks } from "../../src/tasks/schema.ts";
import { TestPostgres } from "../support/postgres.ts";

const runs = 25;

const envInteger = (name: string, fallback: number): number => {
  const raw = process.env[name];

  if (raw === undefined) {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }

  return value;
};

interface Campaign {
  readonly label: string;
  readonly seed: number;
}

const drawnSeed =
  (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 1_000_000_000;

let campaigns: readonly Campaign[];

if (process.env.SCOPE_ORACLE_RANDOM === "1") {
  campaigns = [{ label: "random", seed: drawnSeed }];
} else if (
  process.env.SCOPE_ORACLE_SEED !== undefined ||
  process.env.SCOPE_ORACLE_RUN !== undefined
) {
  campaigns = [{ label: "replay", seed: envInteger("SCOPE_ORACLE_SEED", 0) }];
} else {
  campaigns = [
    { label: "fixed", seed: 0 },
    { label: "random", seed: drawnSeed },
  ];
}

const onlyRun =
  process.env.SCOPE_ORACLE_RUN === undefined
    ? undefined
    : envInteger("SCOPE_ORACLE_RUN", 0);

const runList =
  onlyRun === undefined
    ? Array.from({ length: runs }, (_, run) => run)
    : [onlyRun];

const rolesList = ["chair", "officer", "member"];

const overrideScopes: readonly Override["scope"][] = [
  "self",
  "own_org",
  "subtree",
];

const actions = ["task.read", "task.toggle", "task.delete"] as const;

type TaskAction = (typeof actions)[number];

const now = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const random = (seed: number) => {
  let state = seed;

  return (bound: number): number => {
    state =
      Math.abs(Math.imul(state, 1_664_525) + 1_013_904_223) % 4_294_967_296;

    return Math.floor(state / 256) % bound;
  };
};

const choose = <T>(items: readonly T[], index: number): T => {
  const item = items[index % items.length];

  if (item === undefined) {
    throw new Error("cannot choose from an empty list");
  }

  return item;
};

interface TreeNode {
  readonly id: string;
  readonly parentId: string | null;
  readonly path: string;
}

interface Tree {
  readonly nodes: readonly TreeNode[];
  readonly users: readonly string[];
  readonly seatRows: readonly {
    readonly id: string;
    readonly node: TreeNode;
    readonly role: string;
    readonly user: string;
  }[];
  readonly overrides: readonly Override[];
  readonly taskRows: readonly {
    readonly done: boolean;
    readonly id: string;
    readonly node: TreeNode;
    readonly owner: string;
  }[];
}

const buildTree = (run: number, seed: number): Tree => {
  const draw = random(seed + run + 1);
  const prefix = `r${run}`;
  const nodes: TreeNode[] = [];

  for (let index = 0; index < 1 + draw(7); index += 1) {
    const parent =
      index === 0 || draw(4) === 0
        ? undefined
        : choose(nodes, draw(nodes.length));

    const id = `${prefix}o${index}`;

    nodes.push({
      id,
      parentId: parent?.id ?? null,
      path: parent === undefined ? id : `${parent.path}.${id}`,
    });
  }

  const boundaryAnchor: TreeNode = {
    id: `${prefix}za`,
    parentId: null,
    path: `${prefix}za`,
  };

  const boundarySibling: TreeNode = {
    id: `${prefix}zax`,
    parentId: null,
    path: `${prefix}zax`,
  };

  const boundaryChild: TreeNode = {
    id: `${prefix}zb`,
    parentId: boundaryAnchor.id,
    path: `${boundaryAnchor.path}.${prefix}zb`,
  };

  nodes.push(boundaryAnchor, boundarySibling, boundaryChild);

  const users = [0, 1, 2].map((index) => `${prefix}u${index}`);

  const boundarySeats = [
    {
      id: `${prefix}bs0`,
      node: boundaryAnchor,
      role: "chair",
      user: choose(users, 0),
    },
    {
      id: `${prefix}bs1`,
      node: boundaryAnchor,
      role: "member",
      user: choose(users, 1),
    },
  ];

  const seatRows = [
    ...new Map([
      ...Array.from({ length: 1 + draw(5) }, (_, index) => {
        const seat = {
          id: `${prefix}s${index}`,
          node: choose(nodes, draw(nodes.length)),
          role: choose(rolesList, draw(rolesList.length)),
          user: choose(users, draw(users.length)),
        };

        return [`${seat.user}|${seat.node.id}|${seat.role}`, seat] as const;
      }),
      ...boundarySeats.map(
        (seat) => [`${seat.user}|${seat.node.id}|${seat.role}`, seat] as const
      ),
    ]).values(),
  ];

  const overrideRows = new Map<string, Override>();
  const overrideCount = draw(3);

  for (let index = 0; index < overrideCount; index += 1) {
    const node = choose(nodes, draw(nodes.length));
    const role = choose(rolesList, draw(rolesList.length));
    const action = choose(actions, draw(actions.length));
    const scope = choose(overrideScopes, draw(overrideScopes.length));

    overrideRows.set(`${node.id}|${role}|${action}`, {
      action,
      orgId: orgId(node.id),
      role: roleName(role),
      scope,
    });
  }

  const taskRows = [
    ...Array.from({ length: 1 + draw(6) }, (_, index) => ({
      done: draw(2) === 1,
      id: `${prefix}t${index}`,
      node: choose(nodes, draw(nodes.length)),
      owner: choose(users, draw(users.length)),
    })),
    {
      done: false,
      id: `${prefix}bt0`,
      node: boundarySibling,
      owner: choose(users, 0),
    },
    {
      done: true,
      id: `${prefix}bt1`,
      node: boundaryChild,
      owner: choose(users, 2),
    },
    {
      done: false,
      id: `${prefix}bt2`,
      node: boundaryAnchor,
      owner: choose(users, 2),
    },
    {
      done: true,
      id: `${prefix}bt3`,
      node: boundaryAnchor,
      owner: choose(users, 1),
    },
  ];

  return {
    nodes,
    overrides: [...overrideRows.values()],
    seatRows,
    taskRows,
    users,
  };
};

const domainSeats = (tree: Tree): readonly Seat[] =>
  tree.seatRows.map((seat) => ({
    id: seatId(seat.id),
    orgId: orgId(seat.node.id),
    placements: [placement("ledger", seat.node.path)],
    role: roleName(seat.role),
    userId: subjectId(seat.user),
    validFrom: DateTime.makeUnsafe("2020-01-01T00:00:00Z"),
  }));

const scopeRanks: Record<Scope, number> = {
  none: 0,
  own_org: 2,
  self: 1,
  subtree: 3,
  tree: 4,
};

const roleScope = (role: string, action: TaskAction): Scope => {
  const row = Object.entries(roles).find(([name]) => name === role)?.[1];

  return row?.[action] ?? "none";
};

type WrongCover =
  | "ownOrgAsSubtree"
  | "prefixSubtree"
  | "selfWithoutOwner"
  | undefined;

const coversTask = (
  scope: Scope,
  seatNode: TreeNode,
  userId: string,
  task: Tree["taskRows"][number],
  wrong: WrongCover
): boolean => {
  const withinSubtree =
    task.node.path === seatNode.path ||
    task.node.path.startsWith(`${seatNode.path}.`);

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
      ? task.node.path.startsWith(seatNode.path)
      : withinSubtree;
  }

  return task.node.path.split(".")[0] === seatNode.path.split(".")[0];
};

const expectedIds = (
  tree: Tree,
  userId: string,
  action: TaskAction,
  wrong?: WrongCover
): readonly string[] => {
  const chairRank = scopeRanks[roleScope("chair", action)];

  return tree.taskRows
    .filter((task) =>
      tree.seatRows
        .filter((seat) => seat.user === userId)
        .some((seat) => {
          const scopes: Scope[] = [roleScope(seat.role, action)];

          for (const override of tree.overrides) {
            if (
              override.action === action &&
              override.orgId === seat.node.id &&
              override.role === seat.role &&
              seat.role !== "chair" &&
              override.scope !== "tree" &&
              scopeRanks[override.scope] <= chairRank
            ) {
              scopes.push(override.scope);
            }
          }

          return scopes.some((scope) =>
            coversTask(scope, seat.node, userId, task, wrong)
          );
        })
    )
    .map((task) => task.id)
    .toSorted();
};

const insertTree = (tree: Tree) =>
  Effect.gen(function* insertTreeRows() {
    const db = yield* Database;

    yield* db.insert(user).values(
      tree.users.map((id) => ({
        email: `${id}@example.com`,
        id,
        name: id,
      }))
    );

    yield* db.withTenant(
      "tenant",
      Effect.gen(function* insertTenantTree() {
        yield* db
          .insert(orgKinds)
          .values([{ baseKind: "team", id: "team", tenantId: "tenant" }])
          .onConflictDoNothing();
        yield* db.insert(orgs).values(
          tree.nodes.map((node) => ({
            id: node.id,
            kindId: "team",
            name: node.id,
            tenantId: "tenant",
          }))
        );
        yield* db.insert(orgPaths).values(
          tree.nodes.flatMap((node) => [
            {
              hierarchy: "ledger",
              orgId: node.id,
              path: node.path,
              tenantId: "tenant",
            },
          ])
        );

        yield* db.insert(seats).values(
          tree.seatRows.map((seat) => ({
            id: seat.id,
            orgId: seat.node.id,
            roleKey: seat.role,
            tenantId: "tenant",
            userId: seat.user,
            validFrom: DateTime.toDateUtc(
              DateTime.makeUnsafe("2020-01-01T00:00:00Z")
            ),
          }))
        );

        if (tree.overrides.length > 0) {
          yield* db.insert(roleOverrides).values(
            tree.overrides.map((override) => ({
              action: override.action,
              orgId: override.orgId,
              roleKey: override.role,
              scope: override.scope,
              tenantId: "tenant",
            }))
          );
        }

        yield* db.insert(tasks).values(
          tree.taskRows.map((task) => ({
            done: task.done,
            id: task.id,
            ledgerPath: task.node.path,
            orgId: task.node.id,
            ownerId: task.owner,
            priority: "low",
            tag: "core",
            tenantId: "tenant",
            title: task.id,
          }))
        );
      })
    );
  });

const sameIds = (
  actual: readonly string[],
  expected: readonly string[]
): boolean =>
  actual.length === expected.length &&
  actual.every((id, index) => id === expected[index]);

const checkRun = (campaign: Campaign, run: number) =>
  Effect.gen(function* checkOneRun() {
    const tree = buildTree(run, campaign.seed);
    const db = yield* Database;

    yield* insertTree(tree);

    const ids = tree.taskRows.map((task) => task.id);

    for (const userId of tree.users) {
      const grants = model.compileGrants(
        domainSeats(tree),
        tree.overrides,
        now,
        userSubject(userId)
      );

      for (const action of actions) {
        const expected = expectedIds(tree, userId, action);
        const filter = model.scopeFilter(grants, action);

        const visible = yield* db.withTenant(
          "tenant",
          db
            .select({ id: tasks.id })
            .from(tasks)
            .where(and(inArray(tasks.id, ids), scopeWhere(tasks, filter)))
        );

        expect(
          visible.map((row) => row.id).toSorted(),
          `SCOPE_ORACLE_SEED=${campaign.seed} SCOPE_ORACLE_RUN=${run} campaign=${campaign.label} user=${userId} action=${action} replay: SCOPE_ORACLE_SEED=${campaign.seed} SCOPE_ORACLE_RUN=${run} bun run test packages/db/test/access/scope-equivalence.oracle.test.ts`
        ).toEqual(expected);
      }
    }
  });

const wrongRules = [
  "allowAll",
  "denyAll",
  "ownOrgAsSubtree",
  "prefixSubtree",
  "selfWithoutOwner",
] as const;

type WrongRule = (typeof wrongRules)[number];

const wrongIds = (
  tree: Tree,
  userId: string,
  action: TaskAction,
  wrong: WrongRule
): readonly string[] => {
  if (wrong === "allowAll") {
    return tree.taskRows.map((task) => task.id).toSorted();
  }

  if (wrong === "denyAll") {
    return [];
  }

  return expectedIds(tree, userId, action, wrong);
};

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("scopeWhere agrees with the independent scope rule", (it) => {
  it.effect(
    "returns the rows the independent rule allows on generated org trees",
    () =>
      Effect.gen(function* checkTrees() {
        for (const campaign of campaigns) {
          const url = yield* (yield* TestPostgres).database;

          const provider = ConfigProvider.fromEnv({
            env: { DATABASE_URL: url },
          });

          yield* Effect.log(
            `scope oracle campaign=${campaign.label} seed=${campaign.seed} runs=${runList.join(",")} replay: SCOPE_ORACLE_SEED=${campaign.seed} SCOPE_ORACLE_RUN=<run> bun run test packages/db/test/access/scope-equivalence.oracle.test.ts`
          );

          yield* Effect.forEach(runList, (run) => checkRun(campaign, run), {
            discard: true,
          }).pipe(
            Effect.provide(Database.layer),
            Effect.provideService(ConfigProvider.ConfigProvider, provider)
          );
        }
      }),
    120_000
  );

  it.effect(
    "rejects wrong scope answers at the comparison checkpoint",
    () =>
      Effect.sync(() => {
        const counts: Record<WrongRule, number> = {
          allowAll: 0,
          denyAll: 0,
          ownOrgAsSubtree: 0,
          prefixSubtree: 0,
          selfWithoutOwner: 0,
        };

        for (const campaign of campaigns) {
          for (const run of runList) {
            const tree = buildTree(run, campaign.seed);

            for (const userId of tree.users) {
              for (const action of actions) {
                const expected = expectedIds(tree, userId, action);

                for (const wrong of wrongRules) {
                  if (
                    !sameIds(wrongIds(tree, userId, action, wrong), expected)
                  ) {
                    counts[wrong] += 1;
                  }
                }
              }
            }
          }
        }

        for (const wrong of wrongRules) {
          expect(
            counts[wrong],
            `calibration ${wrong} must be rejected on the generated trees`
          ).toBeGreaterThan(0);
        }
      }),
    120_000
  );
});
