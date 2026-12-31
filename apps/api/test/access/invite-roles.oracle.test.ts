import { layer } from "@effect/vitest";
import { Database, accessDecisions, seats } from "@ns-effect-ui/db";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import { and, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import * as fc from "fast-check";

import {
  Accounts,
  addSeats,
  call,
  decodeBody,
  inviteToken,
  openWorkspace,
  workspaceBridge,
} from "../support/oracle-workspace.ts";
import type { AccountName, Workspace } from "../support/oracle-workspace.ts";

const inviteRoles = ["chair", "officer", "member"] as const;

const requestable = [...inviteRoles, "owner"] as const;

interface HeldSeat {
  readonly org: number;
  readonly role: (typeof inviteRoles)[number];
}

interface History {
  readonly seats: readonly HeldSeat[];
  readonly requested: (typeof requestable)[number];
  readonly recipient: "self" | "stranger" | "teammate";
  readonly later: readonly HeldSeat[] | null;
  readonly followUp: "accept" | "revoke";
}

const heldSeat = fc.record({
  org: fc.nat(3),
  role: fc.constantFrom(...inviteRoles),
});

const historyArbitrary: fc.Arbitrary<History> = fc.record({
  later: fc.option(fc.array(heldSeat, { maxLength: 2 }), { nil: null }),
  recipient: fc.constantFrom(
    "self" as const,
    "stranger" as const,
    "teammate" as const
  ),
  requested: fc.constantFrom(...requestable),
  seats: fc.array(heldSeat, { maxLength: 3, minLength: 1, size: "max" }),
  followUp: fc.constantFrom("accept" as const, "revoke" as const),
});

const distinct = (held: readonly HeldSeat[]): readonly HeldSeat[] => [
  ...new Map(held.map((seat) => [`${seat.org}|${seat.role}`, seat])).values(),
];

const ancestorsOfOrg = [[0], [0, 1], [0, 1, 2], [0, 3]] as const;

const roleOrder = { chair: 0, member: 2, officer: 1 } as const;

interface Rules {
  readonly officerAssigns: readonly string[];
  readonly selfRefused: boolean;
  readonly inviterRechecked: boolean;
  readonly nearestTopFirst: boolean;
  readonly chairCoversSubtree: boolean;
  readonly revokeChecked: boolean;
}

const promised: Rules = {
  chairCoversSubtree: true,
  inviterRechecked: true,
  nearestTopFirst: true,
  officerAssigns: ["member"],
  revokeChecked: true,
  selfRefused: true,
};

const covers = (seat: HeldSeat, target: number, rules: Rules): boolean =>
  rules.chairCoversSubtree
    ? (ancestorsOfOrg[target]?.some((org) => org === seat.org) ?? false)
    : seat.org === target;

const mayAssign = (
  held: readonly HeldSeat[],
  target: number,
  role: string,
  rules: Rules
): boolean =>
  held.some(
    (seat) =>
      (seat.role === "chair" && covers(seat, target, rules)) ||
      (seat.role === "officer" &&
        seat.org === target &&
        rules.officerAssigns.includes(role))
  );

const mayInvite = (
  held: readonly HeldSeat[],
  target: number,
  rules: Rules
): boolean =>
  held.some(
    (seat) =>
      (seat.role === "chair" && covers(seat, target, rules)) ||
      (seat.role === "officer" && seat.org === target)
  );

const depthOf = (org: number): number => ancestorsOfOrg[org]?.length ?? 0;

const homeSeat = (
  held: readonly HeldSeat[],
  rules: Rules
): HeldSeat | undefined =>
  held.toSorted(
    (a, b) =>
      (rules.nearestTopFirst ? depthOf(a.org) - depthOf(b.org) : 0) ||
      roleOrder[a.role] - roleOrder[b.role] ||
      a.org - b.org
  )[0];

interface Outcome {
  readonly myRoleKey: string;
  readonly canInvite: boolean;
  readonly assignableRoles: readonly string[];
  readonly create: string;
  readonly answer: string | null;
  readonly joined: readonly string[];
  readonly denials: readonly string[];
}

const denialOf = (
  held: readonly HeldSeat[],
  target: number,
  role: string,
  rules: Rules
): string =>
  `${mayInvite(held, target, rules) ? `org.seat.assign_${role}` : "org.invite"} deny Org ${target} by chair`;

const createOutcome = (
  history: History,
  held: readonly HeldSeat[],
  target: number,
  rules: Rules
): string => {
  if (history.requested === "owner") {
    return "400";
  }

  const selfAssigned = rules.selfRefused && history.recipient === "self";

  if (
    !mayInvite(held, target, rules) ||
    !mayAssign(held, target, history.requested, rules) ||
    selfAssigned
  ) {
    return "403";
  }

  return history.recipient === "stranger" ? "200" : "422 already-member";
};

const expected = (history: History, rules: Rules): Outcome => {
  const held = distinct(history.seats);
  const home = homeSeat(held, rules);
  const target = home?.org ?? 0;
  const create = createOutcome(history, held, target, rules);

  const view = {
    assignableRoles: inviteRoles.filter((role) =>
      mayAssign(held, target, role, rules)
    ),
    canInvite: mayInvite(held, target, rules),
    myRoleKey: home?.role ?? "",
  };

  if (create !== "200") {
    return {
      ...view,
      answer: null,
      create,
      denials:
        create === "403"
          ? [denialOf(held, target, history.requested, rules)]
          : [],
      joined: [],
    };
  }

  const current =
    rules.inviterRechecked && history.later !== null
      ? distinct(history.later)
      : held;

  const allowed =
    mayInvite(current, target, rules) &&
    mayAssign(current, target, history.requested, rules);

  if (history.followUp === "revoke") {
    const answer = revokeOutcome(current, allowed || !rules.revokeChecked);

    return {
      ...view,
      answer,
      create,
      denials:
        answer === "403"
          ? [denialOf(current, target, history.requested, rules)]
          : [],
      joined: [],
    };
  }

  return {
    ...view,
    answer: allowed ? "200" : "422 invite-not-allowed",
    create,
    denials: [],
    joined: allowed ? [`${history.requested} at ${target}`] : [],
  };
};

const revokeOutcome = (
  current: readonly HeldSeat[],
  allowed: boolean
): string => {
  if (current.length === 0) {
    return "400";
  }

  return allowed ? "200" : "403";
};

const recipients: Record<History["recipient"], AccountName> = {
  self: "chair",
  stranger: "invitee",
  teammate: "member",
};

const MembersViewSchema = Schema.Struct({
  assignableRoles: Schema.Array(Schema.String),
  canInvite: Schema.Boolean,
  myRoleKey: Schema.String,
});

const CreatedSchema = Schema.Struct({ id: Schema.String });

const joinedSeats = (workspace: Workspace) =>
  Effect.gen(function* readInviteeSeats() {
    const db = yield* Database;
    const people = yield* Accounts;

    const rows = yield* db.withTenant(
      workspace.tenantId,
      db
        .select({ orgId: seats.orgId, roleKey: seats.roleKey })
        .from(seats)
        .where(
          and(
            eq(seats.userId, people.invitee.userId),
            eq(seats.tenantId, workspace.tenantId)
          )
        )
    );

    return rows.map(
      (row) => `${row.roleKey} at ${workspace.orgIds.indexOf(row.orgId)}`
    );
  });

const deniedDecisions = (workspace: Workspace) =>
  Effect.gen(function* readDenials() {
    const db = yield* Database;
    const people = yield* Accounts;

    const rows = yield* db.withTenant(
      workspace.tenantId,
      db
        .select()
        .from(accessDecisions)
        .where(
          and(
            eq(accessDecisions.decision, "deny"),
            eq(accessDecisions.tenantId, workspace.tenantId)
          )
        )
    );

    return rows
      .map((row) => {
        const actor =
          row.subjectId === people.chair.userId && row.actorId === row.subjectId
            ? "chair"
            : "someone else";

        return `${row.action} deny ${row.resourceType} ${workspace.orgIds.indexOf(`${row.resourceId}`)} by ${actor}`;
      })
      .toSorted();
  });

const bridge = workspaceBridge();

const play = (history: History) =>
  Effect.gen(function* playInvite() {
    const people = yield* Accounts;
    const db = yield* Database;

    const workspace = yield* openWorkspace([
      ...distinct(history.seats).map((seat) => ({
        ...seat,
        account: "chair" as const,
      })),
      { account: "member", org: 3, role: "member" },
    ]);

    const { tenantId } = workspace;

    const members = yield* call({
      by: "chair",
      method: "GET",
      path: "/api/access/members",
      tenantId,
    });

    const view = yield* decodeBody(MembersViewSchema, members.text);
    const recipient = people[recipients[history.recipient]];

    const created = yield* call({
      by: "chair",
      method: "POST",
      path: "/api/access/invites",
      payload: { email: recipient.email, roleKey: history.requested },
      tenantId,
    });

    let answer: string | null = null;

    if (created.outcome === "200") {
      const token = inviteToken(recipient.email);
      const { id } = yield* decodeBody(CreatedSchema, created.text);

      if (history.later !== null) {
        yield* db.withTenant(
          tenantId,
          db.delete(seats).where(eq(seats.userId, people.chair.userId))
        );
        yield* addSeats(
          workspace,
          distinct(history.later).map((seat) => ({
            ...seat,
            account: "chair" as const,
          })),
          "later"
        );
      }

      const answered = yield* call(
        history.followUp === "revoke"
          ? {
              by: "chair",
              method: "DELETE",
              path: `/api/access/invites/${id}`,
              tenantId,
            }
          : {
              by: recipients[history.recipient],
              method: "POST",
              path: "/api/access/invites/accept",
              payload: { token },
            }
      );

      answer = answered.outcome;
    }

    return {
      answer,
      assignableRoles: view.assignableRoles,
      canInvite: view.canInvite,
      create: created.outcome,
      denials: yield* deniedDecisions(workspace),
      joined: yield* joinedSeats(workspace),
      myRoleKey: view.myRoleKey,
    } satisfies Outcome;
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

const corrupted = (history: History, rules: Partial<Rules>) => [
  {
    checkpoint: "outcome",
    value: expected(history, { ...promised, ...rules }),
  },
];

const states = (history: History): readonly string[] => {
  const outcome = expected(history, promised);
  const held = distinct(history.seats);
  const role = homeSeat(held, promised)?.role;

  return [
    ...(role === "officer" && outcome.create === "200"
      ? ["officer-invites"]
      : []),
    ...(role === "officer" && outcome.create === "403"
      ? ["officer-refused"]
      : []),
    ...(role === "member" ? ["member-refused"] : []),
    ...(homeSeat(held, promised) ===
    homeSeat(held, { ...promised, nearestTopFirst: false })
      ? []
      : ["stronger-seat-below"]),
    ...(outcome.answer === "422 invite-not-allowed" ? ["inviter-demoted"] : []),
    ...(history.followUp === "accept" &&
    outcome.answer === "200" &&
    history.later !== null
      ? ["inviter-moved"]
      : []),
    ...(history.followUp === "revoke" && outcome.answer === "403"
      ? ["revoke-refused"]
      : []),
    ...(history.recipient === "self" && history.requested !== "owner"
      ? ["self-invite"]
      : []),
  ];
};

const officerAtRoot: History = {
  later: null,
  recipient: "stranger",
  requested: "officer",
  seats: [{ org: 0, role: "officer" }],
  followUp: "accept",
};

const demoted: History = {
  later: [{ org: 0, role: "member" }],
  recipient: "stranger",
  requested: "member",
  seats: [{ org: 0, role: "chair" }],
  followUp: "accept",
};

const demotedToOfficer: History = {
  later: [{ org: 0, role: "officer" }],
  recipient: "stranger",
  requested: "officer",
  seats: [{ org: 0, role: "chair" }],
  followUp: "accept",
};

const movedUp: History = {
  later: [{ org: 0, role: "chair" }],
  recipient: "stranger",
  requested: "officer",
  seats: [{ org: 1, role: "chair" }],
  followUp: "accept",
};

const strongerBelow: History = {
  later: null,
  recipient: "stranger",
  requested: "member",
  seats: [
    { org: 0, role: "officer" },
    { org: 1, role: "chair" },
  ],
  followUp: "accept",
};

const selfInvite: History = {
  later: null,
  recipient: "self",
  requested: "member",
  seats: [{ org: 0, role: "chair" }],
  followUp: "accept",
};

const selfChairInvite: History = { ...selfInvite, requested: "chair" };

const revokedByDemoted: History = { ...demotedToOfficer, followUp: "revoke" };

layer(bridge.layer, { excludeTestServices: true, timeout: "180 seconds" })(
  "invite role assignment matches the role table",
  () => {
    oracleProperty({
      calibrations: [
        {
          corrupt: (_trace, history) =>
            corrupted(history, { officerAssigns: ["member", "officer"] }),
          history: { fixed: "an officer invites an officer" },
          law: "outcome",
          name: "officers may assign officers",
        },
        {
          corrupt: (_trace, history) =>
            corrupted(history, { inviterRechecked: false }),
          history: { fixed: "a demoted inviter" },
          law: "outcome",
          name: "acceptance ignores the inviter's current seats",
        },
        {
          corrupt: (_trace, history) =>
            corrupted(history, { chairCoversSubtree: false }),
          history: { fixed: "an inviter moved up" },
          law: "outcome",
          name: "a chair covers only its own org",
        },
        {
          corrupt: (_trace, history) =>
            corrupted(history, { revokeChecked: false }),
          history: { fixed: "a demoted revoker" },
          law: "outcome",
          name: "revoke ignores the revoker's current seats",
        },
        {
          corrupt: (_trace, history) =>
            corrupted(history, { nearestTopFirst: false }),
          history: { fixed: "a stronger seat lower down" },
          law: "outcome",
          name: "invites go to the strongest seat instead of the nearest the top",
        },
        {
          corrupt: (_trace, history) =>
            corrupted(history, { selfRefused: false }),
          history: { fixed: "a self invite" },
          law: "outcome",
          name: "self assignment is allowed",
        },
      ],
      check: (_history, observations, owed) =>
        differs("outcome", "outcome", observations[0]?.value, owed) ?? pass,
      driver: (history, observe) =>
        bridge.run(observed(observe, "outcome", play(history))),
      histories: {
        arbitrary: historyArbitrary,
        constructed: [
          {
            build: (generated) => ({
              ...generated,
              recipient: "stranger",
              requested: "member",
              seats: [{ org: 0, role: "officer" }],
              followUp: "accept",
            }),
            enters: ["officer-invites"],
            name: "officer invites a member",
          },
          {
            build: (generated) => ({
              ...generated,
              requested: "chair",
              seats: [{ org: 0, role: "officer" }],
            }),
            enters: ["officer-refused"],
            name: "officer invites a chair",
          },
          {
            build: (generated) => ({
              ...generated,
              seats: [{ org: 0, role: "member" }],
            }),
            enters: ["member-refused"],
            name: "member invites",
          },
          {
            build: (generated) => ({ ...generated, ...demoted }),
            enters: ["inviter-demoted"],
            name: "demoted before acceptance",
          },
          {
            build: (generated) => ({ ...generated, ...demotedToOfficer }),
            enters: ["inviter-demoted"],
            name: "demoted to officer before acceptance",
          },
          {
            build: (generated) => ({ ...generated, ...movedUp }),
            enters: ["inviter-moved"],
            name: "moved up before acceptance",
          },
          {
            build: (generated) => ({ ...generated, ...strongerBelow }),
            enters: ["stronger-seat-below"],
            name: "officer at the top who chairs an org below",
          },
          {
            build: (generated) => ({ ...generated, ...selfInvite }),
            enters: ["self-invite"],
            name: "chair invites self as member",
          },
          {
            build: (generated) => ({ ...generated, ...selfChairInvite }),
            enters: ["self-invite"],
            name: "chair invites self as chair",
          },
          {
            build: (generated) => ({ ...generated, ...revokedByDemoted }),
            enters: ["revoke-refused"],
            name: "revoke after demotion",
          },
        ],
        fixed: [
          { history: officerAtRoot, name: "an officer invites an officer" },
          { history: demoted, name: "a demoted inviter" },
          { history: movedUp, name: "an inviter moved up" },
          { history: strongerBelow, name: "a stronger seat lower down" },
          { history: selfInvite, name: "a self invite" },
          { history: selfChairInvite, name: "a self chair invite" },
          { history: revokedByDemoted, name: "a demoted revoker" },
        ],
        fixedSeeds: [0],
        runs: 20,
        states: [
          "officer-invites",
          "officer-refused",
          "member-refused",
          "inviter-demoted",
          "inviter-moved",
          "stronger-seat-below",
          "self-invite",
          "revoke-refused",
        ],
      },
      id: "invite-role-assignment",
      law: {
        authority:
          "packages/domain/src/access.ts role table, roleRank, defaultPlace and assignActionForRole",
        limits:
          "One org tree of four orgs, one inviter with up to three seats, invites sent to the inviter's seat nearest the top, the stronger role first at equal depth. No delegations, agents, role overrides or concurrent writers.",
        statement:
          "A chair may invite and assign every role in its subtree, an officer only members in its own org, a member nobody, nobody may assign any seat to themselves, and both acceptance and revocation apply the inviter's current seats.",
      },
      model: (history) => expected(history, promised),
      owns: [
        "apps/api/src/access/access-live.ts#createInvite",
        "apps/api/src/access/access-live.ts#listMembers",
        "apps/api/src/access/access-live.ts#revokeInvite",
        "apps/api/src/access/invites-live.ts#acceptInviteInternal",
        "packages/domain/src/access.ts#defaultPlace",
        "packages/domain/src/access.ts#roleRank",
        "packages/domain/src/access.ts#assignActionForRole",
      ],
      reached: (history) => states(history),
    });
  }
);
