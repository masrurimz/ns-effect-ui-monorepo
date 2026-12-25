import { layer } from "@effect/vitest";
import {
  AccessRepo,
  Database,
  agents,
  orgKinds,
  orgs,
  seats,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { oracleBridge } from "@ns-effect-ui/db/testing/oracle-bridge";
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
  const distinct = [...new Set(held)].toSorted();

  if (wanted !== null) {
    return !rules.requestMustBeHeld || distinct.some((item) => item === wanted)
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

const windows = ["open", "ended", "ending-later"] as const;

interface SeatRow {
  readonly tenant: Tenant;
  readonly holder: "principal" | "other";
  readonly window: (typeof windows)[number];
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
    return history.agents
      .filter((row) => !rules.disabledAgentsDropped || !row.disabled)
      .map((row) => row.tenant);
  }

  return history.seats
    .filter(
      (seat) =>
        (!rules.ownSeatsOnly || seat.holder === "principal") &&
        (!rules.endedSeatsDropped || seat.window === "open")
    )
    .map((seat) => seat.tenant);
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

const epoch = DateTime.toDateUtc(DateTime.makeUnsafe("2020-01-01T00:00:00Z"));

const past = DateTime.toDateUtc(DateTime.makeUnsafe("2021-01-01T00:00:00Z"));

const future = DateTime.toDateUtc(DateTime.makeUnsafe("2999-01-01T00:00:00Z"));

const selectFromDatabase = (history: Membership) =>
  Effect.gen(function* runMembership() {
    const db = yield* Database;
    const repo = yield* AccessRepo;
    const sequence = yield* Ref.updateAndGet(yield* Histories, (n) => n + 1);
    const prefix = `t${sequence}x`;
    const owner = `${prefix}owner`;
    const other = `${prefix}other`;
    const agent = `agt_${prefix}`;
    const tenantId = (name: string) => `${prefix}${name}`;
    const principal = history.principal === "agent" ? agent : owner;

    yield* db.insert(user).values(
      [owner, other].map((id) => ({
        email: `${id}@example.com`,
        id,
        name: id,
      }))
    );

    const seeding = tenants.map((name) =>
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

          const agentRow = history.agents.find((row) => row.tenant === name);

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

          const rows = history.seats.flatMap((seat, index) =>
            seat.tenant === name
              ? [
                  {
                    id: `${prefix}s${index}`,
                    orgId: id,
                    roleKey: `member-${index}`,
                    tenantId: id,
                    userId: seat.holder === "principal" ? principal : other,
                    validFrom: epoch,
                    validTo: {
                      ended: past,
                      "ending-later": future,
                      open: null,
                    }[seat.window],
                  },
                ]
              : []
          );

          if (history.principal === "user" && rows.length > 0) {
            yield* db.insert(seats).values(rows);
          }
        })
      )
    );

    yield* Effect.all(seeding);

    const members = yield* repo.loadTenantMembers(principal);

    const wanted = Option.fromNullOr(history.requested).pipe(
      Option.map(tenantId),
      Option.getOrUndefined
    );

    const answer = yield* chosen(members, wanted);

    return answer.startsWith(prefix) ? answer.slice(prefix.length) : answer;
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
              history.memberships.map(member),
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
      calibrations: (
        [
          ["an ended seat", "endedSeatsDropped"],
          ["a disabled agent", "disabledAgentsDropped"],
          ["another user's seat", "ownSeatsOnly"],
        ] as const
      ).map(([name, rule]) => ({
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
      })),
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
          "tenant_members_by_user in packages/db/migrations and apps/api/src/access/tenant-selection.ts",
        limits:
          "Three workspaces. A user holds a workspace through a seat with no end date, so a seat with any end date, even a future one, does not count. An agent holds it while it is not disabled.",
        statement:
          "The tenant chosen for a principal is always one that its own open seats or enabled agent rows hold.",
      },
      model: (history) => expectedMembership(history, promised),
      owns: ["apps/api/src/access/tenant-selection.ts"],
      reached: membershipStates,
    });
  }
);
