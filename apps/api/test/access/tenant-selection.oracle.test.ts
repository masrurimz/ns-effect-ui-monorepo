import { layer } from "@effect/vitest";
import {
  AccessRepo,
  Database,
  agents,
  orgKinds,
  orgPaths,
  orgs,
  seats,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { oracleBridge } from "@ns-effect-ui/db/testing/oracle-bridge";
import { model, userSubject } from "@ns-effect-ui/domain";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import {
  ConfigProvider,
  Context,
  DateTime,
  Effect,
  Layer,
  Option,
  Ref,
} from "effect";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Order from "effect/Order";
import * as Str from "effect/String";
import { TestClock } from "effect/testing";
import * as fc from "fast-check";

import { selectTenant } from "../../src/access/tenant-selection.ts";

const tenants = ["a", "b", "c"] as const;

type Tenant = (typeof tenants)[number];

type Requested = Tenant | "forged" | null;

const tenant = fc.constantFrom(...tenants);

const requested: fc.Arbitrary<Requested> = fc.option(
  fc.constantFrom(...tenants, "forged" as const),
  { nil: null }
);

interface Selection {
  readonly memberships: readonly Tenant[];
  readonly requested: Requested;
}

const selection: fc.Arbitrary<Selection> = fc.record({
  memberships: fc.array(tenant, { maxLength: 4, size: "max" }),
  requested,
});

interface Rules {
  readonly requestMustBeHeld: boolean;
  readonly severalNeedRequest: boolean;
  readonly endedSeatsDropped: boolean;
  readonly disabledAgentsDropped: boolean;
  readonly ownSeatsOnly: boolean;
}

const promised: Rules = {
  disabledAgentsDropped: true,
  endedSeatsDropped: true,
  ownSeatsOnly: true,
  requestMustBeHeld: true,
  severalNeedRequest: true,
};

const choose = (
  held: readonly Tenant[],
  wanted: Requested,
  rules: Rules
): string => {
  const distinct = Arr.sort([...new Set(held)], Order.String);

  if (wanted !== null) {
    return !rules.requestMustBeHeld ||
      Arr.some(distinct, (item) => item === wanted)
      ? wanted
      : "selection-required";
  }

  const [first] = distinct;

  if (
    first === undefined ||
    (rules.severalNeedRequest && distinct.length > 1)
  ) {
    return "selection-required";
  }

  return first;
};

const at = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const epoch = DateTime.toDateUtc(DateTime.makeUnsafe("2020-01-01T00:00:00Z"));

const past = DateTime.toDateUtc(DateTime.makeUnsafe("2021-01-01T00:00:00Z"));

const now = DateTime.toDateUtc(at);

const justAfter = DateTime.toDateUtc(DateTime.add(at, { milliseconds: 1 }));

const windows = [
  "open",
  "ended",
  "ends-now",
  "ends-later",
  "starts-now",
  "starts-later",
  "org-ends-now",
  "org-ends-later",
] as const;

type Window = (typeof windows)[number];

const liveWindows = new Set<Window>([
  "open",
  "ends-later",
  "starts-now",
  "org-ends-later",
]);

const windowRows: Readonly<
  Record<
    Window,
    {
      readonly validFrom: Date;
      readonly validTo: Date | null;
      readonly orgEndsAt: Date | null;
    }
  >
> = {
  ended: { orgEndsAt: null, validFrom: epoch, validTo: past },
  "ends-later": { orgEndsAt: null, validFrom: epoch, validTo: justAfter },
  "ends-now": { orgEndsAt: null, validFrom: epoch, validTo: now },
  open: { orgEndsAt: null, validFrom: epoch, validTo: null },
  "org-ends-later": { orgEndsAt: justAfter, validFrom: epoch, validTo: null },
  "org-ends-now": { orgEndsAt: now, validFrom: epoch, validTo: null },
  "starts-later": { orgEndsAt: null, validFrom: justAfter, validTo: null },
  "starts-now": { orgEndsAt: null, validFrom: now, validTo: null },
};

interface SeatRow {
  readonly tenant: Tenant;
  readonly holder: "principal" | "other";
  readonly window: Window;
}

interface AgentRow {
  readonly tenant: Tenant;
  readonly disabled: boolean;
}

interface Membership {
  readonly principal: "user" | "agent";
  readonly seats: readonly SeatRow[];
  readonly agents: readonly AgentRow[];
  readonly requested: Requested;
}

const membership: fc.Arbitrary<Membership> = fc.record({
  agents: fc.uniqueArray(fc.record({ disabled: fc.boolean(), tenant }), {
    maxLength: 3,
    selector: (row) => row.tenant,
    size: "max",
  }),
  principal: fc.constantFrom("user" as const, "agent" as const),
  requested,
  seats: fc.array(
    fc.record({
      holder: fc.constantFrom("principal" as const, "other" as const),
      tenant,
      window: fc.constantFrom(...windows),
    }),
    { maxLength: 5, size: "max" }
  ),
});

const heldTenants = (history: Membership, rules: Rules): readonly Tenant[] => {
  if (history.principal === "agent") {
    return Arr.map(
      Arr.filter(
        history.agents,
        (row) => !rules.disabledAgentsDropped || !row.disabled
      ),
      (row) => row.tenant
    );
  }

  return Arr.map(
    Arr.filter(
      history.seats,
      (seat) =>
        (!rules.ownSeatsOnly || seat.holder === "principal") &&
        (!rules.endedSeatsDropped || liveWindows.has(seat.window))
    ),
    (seat) => seat.tenant
  );
};

const expectedMembership = (history: Membership, rules: Rules): string =>
  choose(heldTenants(history, rules), history.requested, rules);

const membershipStates = (history: Membership): readonly string[] => {
  const held = new Set(heldTenants(history, promised));

  const lapsed = new Set(
    heldTenants(history, {
      ...promised,
      disabledAgentsDropped: false,
      endedSeatsDropped: false,
    })
  );

  return [
    ...(held.size > 1 ? ["several-tenants"] : []),
    ...(held.size === 1 && history.requested === null ? ["only-tenant"] : []),
    ...(lapsed.size > held.size ? ["lapsed-membership"] : []),
    ...(history.requested === "forged" ? ["forged-tenant"] : []),
  ];
};

const chosen = (
  members: Parameters<typeof selectTenant>[0],
  wanted: string | undefined
) =>
  selectTenant(members, wanted).pipe(
    Effect.catchTag("TenantSelectionRequired", () =>
      Effect.succeed("selection-required")
    )
  );

class Histories extends Context.Service<Histories, Ref.Ref<number>>()(
  "test/TenantHistories"
) {}

const database = Layer.unwrap(
  Effect.gen(function* oracleDatabase() {
    const url = yield* (yield* TestPostgres).database;

    return AccessRepo.layer.pipe(
      Layer.provideMerge(Database.layer),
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

const atSeatInstant = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  TestClock.setTime(DateTime.toEpochMillis(at)).pipe(
    Effect.andThen(effect),
    Effect.provide(TestClock.layer())
  );

const names = Effect.gen(function* nameHistory() {
  const sequence = yield* Ref.updateAndGet(yield* Histories, Num.increment);
  const prefix = `t${sequence}x`;

  return {
    agent: `agt_${prefix}`,
    other: `${prefix}other`,
    owner: `${prefix}owner`,
    prefix,
    tenantId: (name: string) => `${prefix}${name}`,
  };
});

const seatWorkspace = (
  tenantId: string,
  held: readonly {
    readonly id: string;
    readonly userId: string;
    readonly window: Window;
  }[]
) =>
  Effect.gen(function* seedSeats() {
    const db = yield* Database;

    for (const seat of held) {
      const window = windowRows[seat.window];
      const orgId = `${seat.id}o`;

      yield* db.insert(orgs).values({
        endsAt: window.orgEndsAt,
        id: orgId,
        kindId: "team",
        name: orgId,
        tenantId,
      });
      yield* db.insert(orgPaths).values({
        hierarchy: "ledger",
        orgId,
        path: `${tenantId}.${orgId}`,
        tenantId,
      });
      yield* db.insert(seats).values({
        id: seat.id,
        orgId,
        roleKey: "member",
        tenantId,
        userId: seat.userId,
        validFrom: window.validFrom,
        validTo: window.validTo,
      });
    }
  });

const insertUsers = (ids: readonly string[]) =>
  Effect.gen(function* seedUsers() {
    const db = yield* Database;

    yield* db
      .insert(user)
      .values(
        Arr.map(ids, (id) => ({ email: `${id}@example.com`, id, name: id }))
      );
  });

const selectFromDatabase = (history: Membership) =>
  Effect.gen(function* runMembership() {
    const db = yield* Database;
    const repo = yield* AccessRepo;
    const { agent, other, owner, prefix, tenantId } = yield* names;
    const principal = history.principal === "agent" ? agent : owner;

    yield* insertUsers([owner, other]);

    const seeding = Arr.map(tenants, (name) =>
      db.withTenant(
        tenantId(name),
        Effect.gen(function* seedTenant() {
          const id = tenantId(name);

          yield* db
            .insert(orgKinds)
            .values([{ baseKind: "team", id: "team", tenantId: id }]);
          yield* db
            .insert(orgs)
            .values([{ id, kindId: "team", name: id, tenantId: id }]);

          const agentRow = Option.getOrUndefined(
            Arr.findFirst(history.agents, (row) => row.tenant === name)
          );

          if (agentRow !== undefined) {
            yield* db.insert(agents).values([
              {
                disabledAt: agentRow.disabled ? past : null,
                id: agent,
                name: agent,
                ownerUserId: owner,
                tenantId: id,
              },
            ]);
          }

          if (history.principal === "user") {
            yield* seatWorkspace(
              id,
              Arr.flatMap(history.seats, (seat, index) =>
                seat.tenant === name
                  ? [
                      {
                        id: `${prefix}s${index}`,
                        userId: seat.holder === "principal" ? principal : other,
                        window: seat.window,
                      },
                    ]
                  : []
              )
            );
          }
        })
      )
    );

    yield* Effect.all(seeding);

    const members = yield* atSeatInstant(repo.loadTenantMembers(principal));

    const wanted = Option.fromNullOr(history.requested).pipe(
      Option.map(tenantId),
      Option.getOrUndefined
    );

    const answer = yield* chosen(members, wanted);

    return Str.startsWith(answer, prefix)
      ? Str.slice(answer, prefix.length)
      : answer;
  });

const surfaces = ["membership", "grants", "member-list"] as const;

type Surface = (typeof surfaces)[number];

interface Seating {
  readonly held: readonly Window[];
}

const seating: fc.Arbitrary<Seating> = fc.record({
  held: fc.array(fc.constantFrom(...windows), {
    maxLength: windows.length,
    minLength: 1,
    size: "max",
  }),
});

const everyWindow: Seating = { held: windows };

const liveSeats = (history: Seating, live: ReadonlySet<Window>): string =>
  Arr.join(
    Arr.flatMap(history.held, (window, index) =>
      live.has(window) ? [`${index}`] : []
    ),
    ","
  );

const observeSeating = (history: Seating) =>
  Effect.gen(function* runSeating() {
    const db = yield* Database;
    const repo = yield* AccessRepo;
    const { owner, prefix, tenantId } = yield* names;

    const workspaces = Arr.map(history.held, (window, index) => ({
      index,
      tenantId: tenantId(`w${index}`),
      window,
    }));

    yield* insertUsers([owner]);

    for (const workspace of workspaces) {
      yield* db.withTenant(
        workspace.tenantId,
        Effect.gen(function* seedSeating() {
          yield* db.insert(orgKinds).values({
            baseKind: "team",
            id: "team",
            tenantId: workspace.tenantId,
          });
          yield* seatWorkspace(workspace.tenantId, [
            {
              id: `${prefix}s${workspace.index}`,
              userId: owner,
              window: workspace.window,
            },
          ]);
        })
      );
    }

    return yield* atSeatInstant(
      Effect.gen(function* readSurfaces() {
        const members = yield* repo.loadTenantMembers(owner);
        const granted: number[] = [];
        const listed: number[] = [];

        for (const workspace of workspaces) {
          const [held, listing] = yield* db.withTenant(
            workspace.tenantId,
            Effect.all([repo.loadSeats(owner), repo.listTenantMembers])
          );

          const compiled = model.compileGrants(
            held,
            [],
            at,
            userSubject(owner)
          );

          if (compiled.grants.length > 0) {
            granted.push(workspace.index);
          }

          if (Arr.some(listing, (member) => member.userId === owner)) {
            listed.push(workspace.index);
          }
        }

        const answers: Readonly<Record<Surface, string>> = {
          grants: Arr.join(
            Arr.map(granted, (index) => `${index}`),
            ","
          ),
          "member-list": Arr.join(
            Arr.map(listed, (index) => `${index}`),
            ","
          ),
          membership: Arr.join(
            Arr.map(
              Arr.filter(workspaces, (workspace) =>
                Arr.some(members, (row) => row.tenantId === workspace.tenantId)
              ),
              (workspace) => `${workspace.index}`
            ),
            ","
          ),
        };

        return answers;
      })
    );
  });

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

const member = (name: Tenant) => ({
  orgId: null,
  roleKey: null,
  tenantId: name,
});

const forgedRequest: Selection = { memberships: ["a"], requested: "forged" };

const twoMemberships: Selection = { memberships: ["b", "a"], requested: null };

const endedSeat: Membership = {
  agents: [],
  principal: "user",
  requested: null,
  seats: [
    { holder: "principal", tenant: "a", window: "open" },
    { holder: "principal", tenant: "b", window: "ended" },
  ],
};

const disabledAgent: Membership = {
  agents: [
    { disabled: false, tenant: "a" },
    { disabled: true, tenant: "b" },
  ],
  principal: "agent",
  requested: null,
  seats: [],
};

const foreignSeat: Membership = {
  agents: [],
  principal: "user",
  requested: "b",
  seats: [
    { holder: "principal", tenant: "a", window: "open" },
    { holder: "other", tenant: "b", window: "open" },
  ],
};

layer(bridge.layer, { excludeTestServices: true, timeout: "180 seconds" })(
  "tenant selection only ever picks a held workspace",
  () => {
    oracleProperty({
      calibrations: [
        {
          corrupt: (_trace, history) => [
            {
              checkpoint: "tenant",
              value: choose(history.memberships, history.requested, {
                ...promised,
                requestMustBeHeld: false,
              }),
            },
          ],
          history: { fixed: "a forged request" },
          law: "tenant",
          name: "any requested tenant is trusted",
        },
        {
          corrupt: (_trace, history) => [
            {
              checkpoint: "tenant",
              value: choose(history.memberships, history.requested, {
                ...promised,
                severalNeedRequest: false,
              }),
            },
          ],
          history: { fixed: "two memberships" },
          law: "tenant",
          name: "one of several tenants is guessed",
        },
      ],
      check: (_history, observations, owed) =>
        differs("tenant", "tenant", observations[0]?.value, owed) ?? pass,
      driver: (history, observe) =>
        bridge.run(
          observed(
            observe,
            "tenant",
            chosen(
              Arr.map(history.memberships, member),
              history.requested ?? undefined
            )
          )
        ),
      histories: {
        arbitrary: selection,
        fixed: [
          { history: forgedRequest, name: "a forged request" },
          { history: twoMemberships, name: "two memberships" },
        ],
        fixedSeeds: [0],
        runs: 200,
      },
      id: "tenant-choice",
      law: {
        authority: "apps/api/src/access/tenant-selection.ts",
        limits: "The pure choice over an already loaded membership list.",
        statement:
          "A requested tenant is used only if it is in the membership list, and without a request only a sole tenant is chosen.",
      },
      model: (history) =>
        choose(history.memberships, history.requested, promised),
      owns: ["apps/api/src/access/tenant-selection.ts"],
    });

    oracleProperty({
      calibrations: Arr.map(
        [
          ["an ended seat", "endedSeatsDropped"],
          ["a disabled agent", "disabledAgentsDropped"],
          ["another user's seat", "ownSeatsOnly"],
        ] as const,
        ([name, rule]) => ({
          corrupt: (_trace: readonly Observation[], history: Membership) => [
            {
              checkpoint: "tenant",
              value: expectedMembership(history, {
                ...promised,
                [rule]: false,
              }),
            },
          ],
          history: { fixed: name },
          law: "tenant",
          name: `${name} grants membership`,
        })
      ),
      check: (_history, observations, owed) =>
        differs("tenant", "tenant", observations[0]?.value, owed) ?? pass,
      driver: (history, observe) =>
        bridge.run(observed(observe, "tenant", selectFromDatabase(history))),
      histories: {
        arbitrary: membership,
        constructed: [
          {
            build: (generated) => ({
              ...generated,
              principal: "user",
              seats: [
                { holder: "principal", tenant: "a", window: "open" },
                { holder: "principal", tenant: "b", window: "open" },
              ],
            }),
            enters: ["several-tenants"],
            name: "seats in two workspaces",
          },
          {
            build: (generated) => ({
              ...endedSeat,
              agents: generated.agents,
            }),
            enters: ["lapsed-membership", "only-tenant"],
            name: "a lapsed seat beside an open one",
          },
          {
            build: (generated) => ({ ...generated, requested: "forged" }),
            enters: ["forged-tenant"],
            name: "a forged tenant",
          },
        ],
        fixed: [
          { history: endedSeat, name: "an ended seat" },
          { history: disabledAgent, name: "a disabled agent" },
          { history: foreignSeat, name: "another user's seat" },
        ],
        fixedSeeds: [0],
        runs: 20,
        states: [
          "several-tenants",
          "only-tenant",
          "lapsed-membership",
          "forged-tenant",
        ],
      },
      id: "tenant-membership",
      law: {
        authority:
          "seatLive in packages/access/src/grants.ts and apps/api/src/access/tenant-selection.ts",
        limits:
          "Three workspaces. A user holds a workspace through a seat that is live at the fixed instant. An agent holds it while it is not disabled.",
        statement:
          "The tenant chosen for a principal is always one that its own live seats or enabled agent rows hold.",
      },
      model: (history) => expectedMembership(history, promised),
      owns: ["apps/api/src/access/tenant-selection.ts"],
      reached: membershipStates,
    });

    oracleProperty({
      calibrations: Arr.map(
        [
          [
            "membership drops every dated seat",
            "membership",
            [
              "open",
              "starts-now",
              "starts-later",
              "org-ends-now",
              "org-ends-later",
            ],
          ],
          [
            "the member list drops every dated seat",
            "member-list",
            [
              "open",
              "starts-now",
              "starts-later",
              "org-ends-now",
              "org-ends-later",
            ],
          ],
          [
            "grants ignore the org end date",
            "grants",
            [
              "open",
              "ends-later",
              "starts-now",
              "org-ends-now",
              "org-ends-later",
            ],
          ],
          [
            "a seat lives through its end instant",
            "membership",
            ["open", "ends-now", "ends-later", "starts-now", "org-ends-later"],
          ],
        ] as const,
        ([name, surface, live]) => ({
          corrupt: (trace: readonly Observation[], history: Seating) =>
            Arr.map(trace, (observation) =>
              observation.checkpoint === surface
                ? {
                    checkpoint: surface,
                    value: liveSeats(history, new Set<Window>(live)),
                  }
                : observation
            ),
          history: { fixed: "every window" },
          law: "seat-window",
          name,
        })
      ),
      check: (_history, observations, owed) => {
        for (const surface of surfaces) {
          const failure = differs(
            surface,
            "seat-window",
            Option.getOrUndefined(
              Arr.findFirst(observations, (item) => item.checkpoint === surface)
            )?.value,
            owed
          );

          if (failure !== undefined) {
            return failure;
          }
        }

        return pass;
      },
      driver: (history, observe) =>
        bridge.run(
          observeSeating(history).pipe(
            Effect.flatMap((answers) =>
              Effect.sync(() => {
                for (const surface of surfaces) {
                  observe(surface, answers[surface]);
                }
              })
            )
          )
        ),
      histories: {
        arbitrary: seating,
        constructed: [
          {
            build: () => everyWindow,
            enters: windows,
            name: "one seat in every window",
          },
        ],
        fixed: [{ history: everyWindow, name: "every window" }],
        fixedSeeds: [0],
        runs: 20,
        states: windows,
      },
      id: "seat-window",
      law: {
        authority: "seatLive in packages/access/src/grants.ts",
        limits:
          "One user seat per workspace, no overrides, instants one millisecond apart at the threshold. Agent rows have no window.",
        statement:
          "Tenant membership, compiled grants and the member list count a seat exactly when it has started, has not ended and its org has not ended.",
      },
      model: (history) => liveSeats(history, liveWindows),
      owns: ["apps/api/src/access/tenant-selection.ts"],
      reached: (history) => history.held,
    });
  }
);
