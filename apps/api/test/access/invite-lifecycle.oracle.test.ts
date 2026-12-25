import { layer } from "@effect/vitest";
import { Database, accessDecisions, invites, seats } from "@ns-effect-ui/db";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect, Schema } from "effect";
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
import type { Workspace } from "../support/oracle-workspace.ts";

const people = ["invitee", "stranger"] as const;

type Person = (typeof people)[number];

type Step =
  | { readonly kind: "invite"; readonly to: Person }
  | { readonly kind: "accept"; readonly invite: number; readonly by: Person }
  | { readonly kind: "revoke"; readonly invite: number }
  | { readonly kind: "expire"; readonly invite: number }
  | { readonly kind: "preview"; readonly invite: number }
  | { readonly kind: "join"; readonly who: Person };

interface History {
  readonly steps: readonly Step[];
}

const person = fc.constantFrom(...people);

const inviteIndex = fc.nat(2);

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    arbitrary: fc.record({ kind: fc.constant("invite"), to: person }),
    weight: 3,
  },
  {
    arbitrary: fc.record({
      by: person,
      invite: inviteIndex,
      kind: fc.constant("accept"),
    }),
    weight: 4,
  },
  {
    arbitrary: fc.record({
      invite: inviteIndex,
      kind: fc.constant("revoke"),
    }),
    weight: 2,
  },
  {
    arbitrary: fc.record({
      invite: inviteIndex,
      kind: fc.constant("expire"),
    }),
    weight: 1,
  },
  {
    arbitrary: fc.record({
      invite: inviteIndex,
      kind: fc.constant("preview"),
    }),
    weight: 2,
  },
  {
    arbitrary: fc.record({ kind: fc.constant("join"), who: person }),
    weight: 1,
  }
);

const historyArbitrary: fc.Arbitrary<History> = fc.record({
  steps: fc.array(step, { maxLength: 7, minLength: 2, size: "max" }),
});

interface Rules {
  readonly revokedBlocks: boolean;
  readonly usedBlocks: boolean;
  readonly expiryBlocks: boolean;
  readonly emailBound: boolean;
  readonly reinviteSupersedes: boolean;
  readonly usedStaysUsed: boolean;
}

const promised: Rules = {
  emailBound: true,
  expiryBlocks: true,
  reinviteSupersedes: true,
  revokedBlocks: true,
  usedBlocks: true,
  usedStaysUsed: true,
};

interface Invite {
  readonly to: Person;
  used: boolean;
  revoked: boolean;
  expired: boolean;
}

interface Run {
  readonly outcomes: readonly string[];
  readonly joined: readonly string[];
  readonly audit: readonly string[];
}

const auditOf = (who: Person): string =>
  `org.seat.assign_member allow Org root by ${who}: member seat`;

const inviteAuditOf = (change: "created" | "revoked", to: Person) =>
  ["org.invite", "org.seat.assign_member"].map(
    (action) => `${action} allow Org root ${change} invite to ${to}`
  );

const previewOf = (invite: Invite, status: string): string =>
  `${status} ${invite.to} as member of the root team`;

interface Simulation extends Run {
  readonly states: readonly string[];
}

const isPending = (invite: Invite): boolean => !invite.used && !invite.revoked;

const rejectionFor = (
  invite: Invite,
  by: Person,
  member: boolean,
  rules: Rules
): string | undefined => {
  if (rules.revokedBlocks && invite.revoked) {
    return "422 invite-revoked";
  }

  if (rules.usedBlocks && invite.used) {
    return "422 invite-used";
  }

  if (rules.expiryBlocks && invite.expired) {
    return "422 invite-expired";
  }

  if (rules.emailBound && by !== invite.to) {
    return "422 invite-email-mismatch";
  }

  return member ? "422 already-member" : undefined;
};

const previewStatus = (invite: Invite): string => {
  if (invite.used) {
    return "used";
  }

  if (invite.revoked) {
    return "revoked";
  }

  return invite.expired ? "expired" : "pending";
};

const simulate = (history: History, rules: Rules): Simulation => {
  const sent: Invite[] = [];
  const members = new Set<Person>();
  const accepted: Person[] = [];
  const withdrawn: Person[] = [];
  const states = new Set<string>();

  const pick = (index: number): Invite | undefined =>
    sent[index % Math.max(sent.length, 1)];

  const outcomes = history.steps.map((current) => {
    if (current.kind === "invite") {
      if (members.has(current.to)) {
        return "422 already-member";
      }

      for (const invite of sent) {
        if (
          rules.reinviteSupersedes &&
          invite.to === current.to &&
          isPending(invite)
        ) {
          invite.revoked = true;
          states.add("superseded");
        }
      }

      sent.push({
        expired: false,
        revoked: false,
        to: current.to,
        used: false,
      });

      return "200";
    }

    if (current.kind === "join") {
      members.add(current.who);

      return "done";
    }

    const invite = pick(current.invite);

    if (current.kind === "accept") {
      if (invite === undefined) {
        return "422 invite-not-found";
      }

      const rejection = rejectionFor(
        invite,
        current.by,
        members.has(current.by),
        rules
      );

      if (rejection !== undefined) {
        states.add(rejection);

        return rejection;
      }

      invite.used = true;
      members.add(current.by);
      accepted.push(current.by);

      return "200";
    }

    if (invite === undefined) {
      if (current.kind === "preview") {
        states.add("unknown-token");

        return "not-found";
      }

      return current.kind === "revoke" ? "404" : "none";
    }

    if (current.kind === "expire") {
      invite.expired = true;

      return "done";
    }

    if (current.kind === "preview") {
      return previewOf(invite, previewStatus(invite));
    }

    if (invite.used) {
      states.add("revoke-after-use");
    }

    const changed = isPending(invite);

    if (changed || !rules.usedStaysUsed) {
      invite.revoked = true;
      invite.used = false;
      withdrawn.push(invite.to);

      return "200 true";
    }

    return "200 false";
  });

  return {
    audit: [
      ...accepted.map(auditOf),
      ...sent.flatMap((invite) => inviteAuditOf("created", invite.to)),
      ...withdrawn.flatMap((to) => inviteAuditOf("revoked", to)),
    ].toSorted(),
    joined: people.filter((name) => members.has(name)),
    outcomes,
    states: [...states],
  };
};

const expected = (history: History, rules: Rules): Run => {
  const { audit, joined, outcomes } = simulate(history, rules);

  return { audit, joined, outcomes };
};

const CreatedSchema = Schema.Struct({ id: Schema.String });

const PreviewSchema = Schema.NullOr(
  Schema.Struct({
    email: Schema.String,
    roleKey: Schema.String,
    status: Schema.String,
    tenantId: Schema.String,
    workspaceName: Schema.String,
  })
);

const AcceptedSchema = Schema.Struct({ seatId: Schema.String });

const ReasonsSchema = Schema.Array(Schema.String);

const InviteChangeSchema = Schema.Struct({
  email: Schema.optional(Schema.String),
  inviteId: Schema.String,
});

interface Sent {
  readonly to: Person;
  readonly id: string;
  readonly token: string;
}

const bridge = workspaceBridge();

const sendInvite = (workspace: Workspace, sent: Sent[], to: Person) =>
  Effect.gen(function* performInvite() {
    const { email } = (yield* Accounts)[to];

    const created = yield* call({
      by: "chair",
      method: "POST",
      path: "/api/access/invites",
      payload: { email, roleKey: "member" },
      tenantId: workspace.tenantId,
    });

    if (created.outcome === "200") {
      const { id } = yield* decodeBody(CreatedSchema, created.text);
      sent.push({ id, to, token: inviteToken(email) });
    }

    return created.outcome;
  });

const joinDirectly = (workspace: Workspace, who: Person) =>
  Effect.gen(function* performJoin() {
    const accounts = yield* Accounts;
    const db = yield* Database;
    const { tenantId } = workspace;

    const rows = yield* db.withTenant(
      tenantId,
      db
        .select({ id: seats.id })
        .from(seats)
        .where(
          and(
            eq(seats.userId, accounts[who].userId),
            eq(seats.tenantId, tenantId)
          )
        )
    );

    if (rows.length === 0) {
      yield* addSeats(
        workspace,
        [{ account: who, org: 0, role: "member" }],
        who
      );
    }

    return "done";
  });

const perform = (workspace: Workspace, sent: Sent[], current: Step) =>
  Effect.gen(function* performStep() {
    const accounts = yield* Accounts;
    const db = yield* Database;
    const { tenantId } = workspace;

    if (current.kind === "invite") {
      return yield* sendInvite(workspace, sent, current.to);
    }

    if (current.kind === "join") {
      return yield* joinDirectly(workspace, current.who);
    }

    const invite = sent[current.invite % Math.max(sent.length, 1)];

    if (current.kind === "accept") {
      const accepted = yield* call({
        by: current.by,
        method: "POST",
        path: "/api/access/invites/accept",
        payload: { token: invite?.token ?? "inv_unknown" },
      });

      return accepted.outcome;
    }

    if (current.kind === "revoke") {
      const revoked = yield* call({
        by: "chair",
        method: "DELETE",
        path: `/api/access/invites/${invite?.id ?? "invite-unknown"}`,
        tenantId,
      });

      return revoked.outcome === "200"
        ? `200 ${revoked.text}`
        : revoked.outcome;
    }

    if (invite === undefined && current.kind === "expire") {
      return "none";
    }

    if (current.kind === "expire") {
      const now = yield* DateTime.now;

      yield* db.withTenant(
        tenantId,
        db
          .update(invites)
          .set({
            expiresAt: DateTime.toDateUtc(
              DateTime.subtract(now, { seconds: 1 })
            ),
          })
          .where(eq(invites.id, invite?.id ?? ""))
      );

      return "done";
    }

    const preview = yield* call({
      method: "GET",
      path: `/api/access/invites/preview?token=${encodeURIComponent(invite?.token ?? "inv_unknown")}`,
    });

    const body = yield* decodeBody(PreviewSchema, preview.text);

    if (body === null) {
      return "not-found";
    }

    const to = people.find((name) => accounts[name].email === body.email);

    const team =
      body.tenantId === tenantId && body.workspaceName === `team ${tenantId}`
        ? "the root team"
        : `${body.workspaceName} of ${body.tenantId}`;

    return `${body.status} ${to} as ${body.roleKey} of ${team}`;
  });

const play = (history: History) =>
  Effect.gen(function* playLifecycle() {
    const accounts = yield* Accounts;
    const db = yield* Database;

    const workspace = yield* openWorkspace([
      { account: "chair", org: 0, role: "chair" },
    ]);

    const sent: Sent[] = [];

    const outcomes = yield* Effect.all(
      history.steps.map((current) => perform(workspace, sent, current))
    );

    const rows = yield* db.withTenant(
      workspace.tenantId,
      db
        .select({ id: seats.id, userId: seats.userId })
        .from(seats)
        .where(eq(seats.tenantId, workspace.tenantId))
    );

    const decisions = yield* db.withTenant(
      workspace.tenantId,
      db
        .select()
        .from(accessDecisions)
        .where(eq(accessDecisions.tenantId, workspace.tenantId))
    );

    const audit = yield* Effect.all(
      decisions.map((row) =>
        Effect.gen(function* readDecision() {
          const reasons = yield* Schema.decodeUnknownEffect(ReasonsSchema)(
            row.reasons
          );

          const resource =
            row.resourceId === workspace.tenantId ? "root" : row.resourceId;

          const head = `${row.action} ${row.decision} ${row.resourceType} ${resource}`;

          if (reasons.includes("invite:accepted")) {
            const after = yield* Schema.decodeUnknownEffect(AcceptedSchema)(
              row.after
            );

            const seat = rows.find((item) => item.id === after.seatId);

            const who = people.find(
              (name) => accounts[name].userId === row.subjectId
            );

            const by = row.actorId === row.subjectId ? who : "someone else";

            const held =
              seat?.userId === row.subjectId ? "member seat" : "no seat";

            return `${head} by ${by}: ${held}`;
          }

          const after = yield* Schema.decodeUnknownEffect(InviteChangeSchema)(
            row.after
          );

          const to = sent.find((item) => item.id === after.inviteId)?.to;

          const change = after.email === undefined ? "revoked" : "created";

          return `${head} ${change} invite to ${to}`;
        })
      )
    );

    return {
      audit: audit.toSorted(),
      joined: people.filter((name) =>
        rows.some((row) => row.userId === accounts[name].userId)
      ),
      outcomes,
    } satisfies Run;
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
    checkpoint: "run",
    value: expected(history, { ...promised, ...rules }),
  },
];

const invite: Step = { kind: "invite", to: "invitee" };

const accept: Step = { by: "invitee", invite: 0, kind: "accept" };

const revokedThenAccepted: History = {
  steps: [invite, { invite: 0, kind: "revoke" }, accept],
};

const acceptedTwice: History = { steps: [invite, accept, accept] };

const expiredThenAccepted: History = {
  steps: [
    invite,
    { invite: 0, kind: "expire" },
    { invite: 0, kind: "preview" },
    accept,
  ],
};

const wrongAccount: History = {
  steps: [invite, { by: "stranger", invite: 0, kind: "accept" }],
};

const invitedAgain: History = { steps: [invite, invite, accept] };

const revokedAfterUse: History = {
  steps: [
    invite,
    accept,
    { invite: 0, kind: "revoke" },
    { invite: 0, kind: "preview" },
  ],
};

const joinedElsewhere: History = {
  steps: [invite, { kind: "join", who: "invitee" }, accept, invite],
};

const unknownToken: History = {
  steps: [{ invite: 0, kind: "preview" }, accept],
};

const constructed = [
  { enters: "unknown-token", history: unknownToken },
  { enters: "422 invite-revoked", history: revokedThenAccepted },
  { enters: "422 invite-used", history: acceptedTwice },
  { enters: "422 invite-expired", history: expiredThenAccepted },
  { enters: "422 invite-email-mismatch", history: wrongAccount },
  { enters: "superseded", history: invitedAgain },
  { enters: "revoke-after-use", history: revokedAfterUse },
  { enters: "422 already-member", history: joinedElsewhere },
];

layer(bridge.layer, { excludeTestServices: true, timeout: "180 seconds" })(
  "invite lifecycle matches the invite state machine",
  () => {
    oracleProperty({
      calibrations: (
        [
          [
            "revoked invites are accepted",
            "revokedBlocks",
            revokedThenAccepted,
          ],
          ["used invites are accepted again", "usedBlocks", acceptedTwice],
          ["expiry is ignored", "expiryBlocks", expiredThenAccepted],
          ["any account may accept", "emailBound", wrongAccount],
          ["an old invite stays pending", "reinviteSupersedes", invitedAgain],
          ["revoke reopens a used invite", "usedStaysUsed", revokedAfterUse],
        ] as const
      ).map(([name, rule, history]) => ({
        corrupt: (_trace: readonly Observation[], run: History) =>
          corrupted(run, { [rule]: false }),
        history: { fixed: name },
        law: "run",
        name: `${name} is rejected: ${history.steps.length} steps`,
      })),
      check: (_history, observations, owed) =>
        differs("run", "run", observations[0]?.value, owed) ?? pass,
      driver: (history, observe) =>
        bridge.run(observed(observe, "run", play(history))),
      histories: {
        arbitrary: historyArbitrary,
        constructed: constructed.map(({ enters, history }) => ({
          build: (generated: History) => ({
            steps: [...history.steps, ...generated.steps.slice(0, 2)],
          }),
          enters: [enters],
          name: enters,
        })),
        fixed: [
          {
            history: revokedThenAccepted,
            name: "revoked invites are accepted",
          },
          { history: acceptedTwice, name: "used invites are accepted again" },
          { history: expiredThenAccepted, name: "expiry is ignored" },
          { history: wrongAccount, name: "any account may accept" },
          { history: invitedAgain, name: "an old invite stays pending" },
          { history: revokedAfterUse, name: "revoke reopens a used invite" },
        ],
        fixedSeeds: [0],
        runs: 20,
        states: constructed.map(({ enters }) => enters),
      },
      id: "invite-lifecycle",
      law: {
        authority:
          "apps/api/src/access/invites-live.ts accept rules and the invite revoke and re-invite rules in access-live.ts",
        limits:
          "One workspace, one chair inviter, member invites to two existing accounts, steps run one after another. No concurrency, mail failure, invite limit, inviter demotion or exact expiry instant. Expiry is set by moving expires_at into the past.",
        statement:
          "An invite is accepted once, only by the invited account while it is pending, unexpired and not a member; re-inviting revokes the older pending invite, revoke changes only pending invites, preview reports the invite without accepting it, and each create, revoke and acceptance that changes state is audited.",
      },
      model: (history) => expected(history, promised),
      owns: [
        "apps/api/src/access/invites-live.ts#acceptInviteInternal",
        "apps/api/src/access/invites-live.ts#previewInvite",
        "apps/api/src/access/access-live.ts#revokeInvite",
        "apps/api/src/access/access-live.ts#createInvite",
        "packages/db/src/access/access-repo.ts#revokeInvite",
        "packages/db/src/access/access-repo.ts#revokePendingByEmail",
      ],
      reached: (history) => simulate(history, promised).states,
    });
  }
);
