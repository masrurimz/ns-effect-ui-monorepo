import { layer } from "@effect/vitest";
import { Database, accessDecisions, invites, seats } from "@ns-effect-ui/db";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { and, eq, isNull } from "drizzle-orm";
import { DateTime, Effect, Schema } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as fc from "fast-check";

import {
  Accounts,
  call,
  decodeBody,
  inviteToken,
  openWorkspace,
  workspaceBridge,
} from "../support/oracle-workspace.ts";
import type { Workspace } from "../support/oracle-workspace.ts";
import { pinTestClock, setMailOutage, testClock } from "../support/test-api.ts";

const people = ["invitee", "stranger"] as const;

type Person = (typeof people)[number];

type Step =
  | {
      readonly kind: "invite";
      readonly to: Person;
      readonly mail: "down" | "sent";
    }
  | { readonly kind: "accept"; readonly invite: number; readonly by: Person }
  | { readonly kind: "revoke"; readonly invite: number }
  | {
      readonly kind: "expire";
      readonly invite: number;
      readonly exact: boolean;
    }
  | { readonly kind: "backlog"; readonly count: number; readonly hours: number }
  | { readonly kind: "preview"; readonly invite: number }
  | { readonly kind: "join"; readonly who: Person }
  | { readonly kind: "leave"; readonly who: Person }
  | { readonly kind: "schedule"; readonly who: Person };

interface History {
  readonly steps: readonly Step[];
}

const person = fc.constantFrom(...people);

const inviteIndex = fc.nat(2);

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    arbitrary: fc.record({
      kind: fc.constant("invite"),
      mail: fc.constantFrom("sent" as const, "sent" as const, "down" as const),
      to: person,
    }),
    weight: 3,
  },
  {
    arbitrary: fc.record({
      count: fc.constantFrom(48, 49, 50),
      hours: fc.constantFrom(23, 25),
      kind: fc.constant("backlog"),
    }),
    weight: 1,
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
      exact: fc.boolean(),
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
    arbitrary: fc.record({
      kind: fc.constantFrom(
        "join" as const,
        "leave" as const,
        "schedule" as const
      ),
      who: person,
    }),
    weight: 3,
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
  readonly expiryInclusive: boolean;
  readonly failedMailWithdraws: boolean;
  readonly dailyLimit: number;
  readonly windowHours: number;
  readonly endedSeatsIgnored: boolean;
  readonly scheduledSeatsAllowInvite: boolean;
}

const promised: Rules = {
  dailyLimit: 50,
  emailBound: true,
  endedSeatsIgnored: true,
  expiryBlocks: true,
  expiryInclusive: true,
  failedMailWithdraws: true,
  reinviteSupersedes: true,
  revokedBlocks: true,
  scheduledSeatsAllowInvite: true,
  usedBlocks: true,
  usedStaysUsed: true,
  windowHours: 24,
};

type Membership = "live" | "scheduled";

interface Invite {
  readonly to: Person;
  readonly mailed: boolean;
  used: boolean;
  revoked: boolean;
  expiry: "future" | "now" | "past";
}

interface Run {
  readonly outcomes: readonly string[];
  readonly joined: readonly string[];
  readonly pending: readonly string[];
  readonly audit: readonly string[];
}

const auditOf = (who: Person): string =>
  `org.seat.assign_member allow Org root by ${who}, role member: member seat`;

const inviteAuditOf = (
  change: "created member" | "revoked" | "withdrawn",
  to: Person
) =>
  Arr.map(
    ["org.invite", "org.seat.assign_member"],
    (action) => `${action} allow Org root by chair ${change} invite to ${to}`
  );

const previewOf = (invite: Invite, status: string): string =>
  `${status} ${invite.to} as member of the root team`;

interface Simulation extends Run {
  readonly states: readonly string[];
}

const isPending = (invite: Invite): boolean => !invite.used && !invite.revoked;

const isExpired = (invite: Invite, rules: Rules): boolean =>
  invite.expiry === "past" ||
  (invite.expiry === "now" && rules.expiryInclusive);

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

  if (rules.expiryBlocks && isExpired(invite, rules)) {
    return "422 invite-expired";
  }

  if (rules.emailBound && by !== invite.to) {
    return "422 invite-email-mismatch";
  }

  return member ? "422 already-member" : undefined;
};

const previewStatus = (invite: Invite, rules: Rules): string => {
  if (invite.used) {
    return "used";
  }

  if (invite.revoked) {
    return "revoked";
  }

  return isExpired(invite, rules) ? "expired" : "pending";
};

const simulate = (history: History, rules: Rules): Simulation => {
  const issued: Invite[] = [];
  const members = new Map<Person, Membership>();
  const formerMembers = new Set<Person>();
  const accepted: Person[] = [];
  const revokedByChair: Person[] = [];
  const unmailed: Person[] = [];
  const backlog: { count: number; hours: number }[] = [];
  const states = new Set<string>();

  const pick = (index: number): Invite | undefined => {
    const mailed = Arr.filter(issued, (invite) => invite.mailed);

    return mailed[index % Math.max(mailed.length, 1)];
  };

  const sendTo = (to: Person, mail: "down" | "sent"): string => {
    const recent = Arr.reduce(
      Arr.filter(backlog, (seeded) => seeded.hours < rules.windowHours),
      issued.length,
      (total, seeded) => total + seeded.count
    );

    if (recent >= rules.dailyLimit) {
      states.add("422 invite-limit");

      return "422 invite-limit";
    }

    const held = members.get(to);

    if (
      held === "live" ||
      (held === "scheduled" && !rules.scheduledSeatsAllowInvite) ||
      (formerMembers.has(to) && !rules.endedSeatsIgnored)
    ) {
      return "422 already-member";
    }

    if (formerMembers.has(to)) {
      states.add("ended-seat-invited");
    }

    if (Arr.reduce(backlog, 0, (total, seeded) => total + seeded.count) >= 50) {
      states.add("backlog-aged-out");
    }

    for (const invite of issued) {
      if (rules.reinviteSupersedes && invite.to === to && isPending(invite)) {
        invite.revoked = true;
        states.add("superseded");
      }
    }

    const invite: Invite = {
      expiry: "future",
      mailed: mail === "sent",
      revoked: false,
      to,
      used: false,
    };

    issued.push(invite);

    if (mail === "sent") {
      return "200";
    }

    states.add("mail-failed");

    if (rules.failedMailWithdraws) {
      invite.revoked = true;
      unmailed.push(to);
    }

    return "502 mail-failed";
  };

  const seat = (who: Person, membership: Membership): string => {
    if (!members.has(who)) {
      members.set(who, membership);
    }

    return "done";
  };

  const accept = (invite: Invite | undefined, by: Person): string => {
    if (invite === undefined) {
      return "422 invite-not-found";
    }

    const rejection = rejectionFor(
      invite,
      by,
      members.has(by) || (formerMembers.has(by) && !rules.endedSeatsIgnored),
      rules
    );

    if (rejection !== undefined) {
      states.add(rejection);

      if (members.get(by) === "scheduled") {
        states.add("scheduled-seat-held");
      }

      return rejection;
    }

    invite.used = true;
    members.set(by, "live");
    accepted.push(by);

    return "200";
  };

  const actOn = (
    current: Extract<Step, { readonly kind: "expire" | "preview" | "revoke" }>,
    invite: Invite | undefined
  ): string => {
    if (invite === undefined) {
      if (current.kind === "preview") {
        states.add("unknown-token");

        return "not-found";
      }

      return current.kind === "revoke" ? "404" : "none";
    }

    if (current.kind === "expire") {
      invite.expiry = current.exact ? "now" : "past";

      if (current.exact) {
        states.add("exact-expiry");
      }

      return "done";
    }

    if (current.kind === "preview") {
      return previewOf(invite, previewStatus(invite, rules));
    }

    if (invite.used) {
      states.add("revoke-after-use");
    }

    const changed = isPending(invite);

    if (changed || !rules.usedStaysUsed) {
      invite.revoked = true;
      invite.used = false;
      revokedByChair.push(invite.to);

      return "200 true";
    }

    return "200 false";
  };

  const outcomes = Arr.map(history.steps, (current) => {
    if (current.kind === "invite") {
      return sendTo(current.to, current.mail);
    }

    if (current.kind === "backlog") {
      backlog.push(current);

      return "done";
    }

    if (current.kind === "join") {
      return seat(current.who, "live");
    }

    if (current.kind === "schedule") {
      return seat(current.who, "scheduled");
    }

    if (current.kind === "leave") {
      if (members.delete(current.who)) {
        formerMembers.add(current.who);
      }

      return "done";
    }

    if (current.kind === "accept") {
      return accept(pick(current.invite), current.by);
    }

    return actOn(current, pick(current.invite));
  });

  return {
    audit: Arr.sort(
      [
        ...Arr.map(accepted, auditOf),
        ...Arr.flatMap(issued, (invite) =>
          inviteAuditOf("created member", invite.to)
        ),
        ...Arr.flatMap(revokedByChair, (to) => inviteAuditOf("revoked", to)),
        ...Arr.flatMap(unmailed, (to) => inviteAuditOf("withdrawn", to)),
      ],
      Order.String
    ),
    joined: Arr.flatMap(people, (name) => {
      const held = members.get(name);

      return held === undefined ? [] : [`${name} ${held}`];
    }),
    outcomes,
    pending: Arr.sort(
      Arr.flatMap(issued, (invite) =>
        isPending(invite) && !isExpired(invite, rules) ? [invite.to] : []
      ),
      Order.String
    ),
    states: [...states],
  };
};

const expected = (history: History, rules: Rules): Run => {
  const { audit, joined, outcomes, pending } = simulate(history, rules);

  return { audit, joined, outcomes, pending };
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

const AcceptedSchema = Schema.Struct({
  roleKey: Schema.String,
  seatId: Schema.String,
});

const ReasonsSchema = Schema.Array(Schema.String);

const InviteChangeSchema = Schema.Struct({
  email: Schema.optional(Schema.String),
  inviteId: Schema.String,
  roleKey: Schema.optional(Schema.String),
});

const PendingSchema = Schema.Array(Schema.Struct({ email: Schema.String }));

interface Sent {
  readonly to: Person;
  readonly id: string;
  readonly token: string;
}

const bridge = workspaceBridge();

const sendInvite = (
  workspace: Workspace,
  sent: Sent[],
  { mail, to }: { readonly to: Person; readonly mail: "down" | "sent" }
) =>
  Effect.gen(function* performInvite() {
    const { email } = (yield* Accounts)[to];
    setMailOutage(mail === "down");

    const created = yield* call({
      by: "chair",
      method: "POST",
      path: "/api/access/invites",
      payload: { email, roleKey: "member" },
      tenantId: workspace.tenantId,
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          setMailOutage(false);
        })
      )
    );

    if (created.outcome === "200") {
      const { id } = yield* decodeBody(CreatedSchema, created.text);
      sent.push({ id, to, token: inviteToken(email) });
    }

    return created.outcome;
  });

const clockNow = DateTime.now.pipe(
  Effect.map((now) =>
    DateTime.makeUnsafe(testClock.pinned ?? DateTime.toEpochMillis(now))
  )
);

const unendedSeatsOf = (workspace: Workspace, who: Person) =>
  Effect.gen(function* loadUnended() {
    const accounts = yield* Accounts;

    return and(
      eq(seats.userId, accounts[who].userId),
      eq(seats.tenantId, workspace.tenantId),
      isNull(seats.validTo)
    );
  });

const seatDirectly = (
  workspace: Workspace,
  { kind, who }: { readonly kind: "join" | "schedule"; readonly who: Person },
  index: number
) =>
  Effect.gen(function* performSeat() {
    const accounts = yield* Accounts;
    const db = yield* Database;
    const { orgIds, tenantId } = workspace;
    const unended = yield* unendedSeatsOf(workspace, who);

    const rows = yield* db.withTenant(
      tenantId,
      db.select({ id: seats.id }).from(seats).where(unended)
    );

    if (rows.length === 0) {
      const now = yield* clockNow;

      yield* db.withTenant(
        tenantId,
        db.insert(seats).values({
          id: `${tenantId}-${who}-${index}`,
          orgId: orgIds[0] ?? "",
          roleKey: "member",
          tenantId,
          userId: accounts[who].userId,
          validFrom: DateTime.toDateUtc(
            kind === "join"
              ? DateTime.subtract(now, { minutes: 5 })
              : DateTime.add(now, { days: 1 })
          ),
        })
      );
    }

    return "done";
  });

const leave = (workspace: Workspace, who: Person) =>
  Effect.gen(function* performLeave() {
    const db = yield* Database;
    const unended = yield* unendedSeatsOf(workspace, who);
    const now = yield* clockNow;

    yield* db.withTenant(
      workspace.tenantId,
      db
        .update(seats)
        .set({
          validFrom: DateTime.toDateUtc(DateTime.subtract(now, { days: 2 })),
          validTo: DateTime.toDateUtc(DateTime.subtract(now, { days: 1 })),
        })
        .where(unended)
    );

    return "done";
  });

const seedBacklog = (
  workspace: Workspace,
  batch: number,
  { count, hours }: { readonly count: number; readonly hours: number }
) =>
  Effect.gen(function* insertBacklog() {
    const accounts = yield* Accounts;
    const db = yield* Database;
    const { orgIds, tenantId } = workspace;
    const now = yield* clockNow;
    const targetOrgId = orgIds[0] ?? "";

    yield* db.withTenant(
      tenantId,
      db.insert(invites).values(
        Array.from({ length: count }, (_, index) => ({
          createdAt: DateTime.toDateUtc(DateTime.subtract(now, { hours })),
          email: `backlog-${batch}-${index}@example.com`,
          expiresAt: DateTime.toDateUtc(DateTime.add(now, { days: 7 })),
          id: `invite-${tenantId}-${batch}-${index}`,
          invitedBy: accounts.chair.userId,
          roleKey: "member",
          targetOrgId,
          tenantId,
          tokenHash: `hash-${tenantId}-${batch}-${index}`,
        }))
      )
    );

    return "done";
  });

const expireInvite = (
  workspace: Workspace,
  id: string,
  { exact }: { readonly exact: boolean }
) =>
  Effect.gen(function* moveExpiry() {
    const db = yield* Database;

    if (exact && testClock.pinned === undefined) {
      pinTestClock(DateTime.toEpochMillis(yield* DateTime.now) + 60_000);
    }

    const now = yield* clockNow;

    yield* db.withTenant(
      workspace.tenantId,
      db
        .update(invites)
        .set({
          expiresAt: DateTime.toDateUtc(
            exact ? now : DateTime.subtract(now, { seconds: 1 })
          ),
        })
        .where(eq(invites.id, id))
    );

    return "done";
  });

const perform = (
  workspace: Workspace,
  sent: Sent[],
  current: Step,
  index: number
) =>
  Effect.gen(function* performStep() {
    const accounts = yield* Accounts;
    const { tenantId } = workspace;

    if (current.kind === "invite") {
      return yield* sendInvite(workspace, sent, current);
    }

    if (current.kind === "backlog") {
      return yield* seedBacklog(workspace, index, current);
    }

    if (current.kind === "join" || current.kind === "schedule") {
      return yield* seatDirectly(
        workspace,
        { kind: current.kind, who: current.who },
        index
      );
    }

    if (current.kind === "leave") {
      return yield* leave(workspace, current.who);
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

    if (current.kind === "expire") {
      return invite === undefined
        ? "none"
        : yield* expireInvite(workspace, invite.id, current);
    }

    const preview = yield* call({
      method: "GET",
      path: `/api/access/invites/preview?token=${encodeURIComponent(invite?.token ?? "inv_unknown")}`,
    });

    const body = yield* decodeBody(PreviewSchema, preview.text);

    if (body === null) {
      return "not-found";
    }

    const to = Option.getOrUndefined(
      Arr.findFirst(people, (name) => accounts[name].email === body.email)
    );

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
      Arr.map(history.steps, (current, index) =>
        perform(workspace, sent, current, index)
      )
    );

    const listed = yield* call({
      by: "chair",
      method: "GET",
      path: "/api/access/invites",
      tenantId: workspace.tenantId,
    });

    const stored = yield* db.withTenant(
      workspace.tenantId,
      db
        .select({ email: invites.email, id: invites.id })
        .from(invites)
        .where(eq(invites.tenantId, workspace.tenantId))
    );

    const personOf = (email: string | undefined) =>
      Option.getOrUndefined(
        Arr.findFirst(people, (name) => accounts[name].email === email)
      );

    const rows = yield* db.withTenant(
      workspace.tenantId,
      db
        .select({
          id: seats.id,
          roleKey: seats.roleKey,
          userId: seats.userId,
          validFrom: seats.validFrom,
          validTo: seats.validTo,
        })
        .from(seats)
        .where(eq(seats.tenantId, workspace.tenantId))
    );

    const endOfRun = DateTime.toDateUtc(yield* clockNow);

    const decisions = yield* db.withTenant(
      workspace.tenantId,
      db
        .select()
        .from(accessDecisions)
        .where(eq(accessDecisions.tenantId, workspace.tenantId))
    );

    const audit = yield* Effect.all(
      Arr.map(decisions, (row) =>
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

            const seat = Option.getOrUndefined(
              Arr.findFirst(rows, (item) => item.id === after.seatId)
            );

            const who = Option.getOrUndefined(
              Arr.findFirst(
                people,
                (name) => accounts[name].userId === row.subjectId
              )
            );

            const by = row.actorId === row.subjectId ? who : "someone else";

            const held =
              seat?.userId === row.subjectId
                ? `${seat.roleKey} seat`
                : "no seat";

            return `${head} by ${by}, role ${after.roleKey}: ${held}`;
          }

          const after = yield* Schema.decodeUnknownEffect(InviteChangeSchema)(
            row.after
          );

          const to = personOf(
            Option.getOrUndefined(
              Arr.findFirst(stored, (item) => item.id === after.inviteId)
            )?.email
          );

          let change =
            after.email === undefined ? "revoked" : `created ${after.roleKey}`;

          if (reasons.includes("invite:mail-failed")) {
            change = "withdrawn";
          }

          const actor =
            row.subjectId === accounts.chair.userId &&
            row.actorId === row.subjectId
              ? "chair"
              : "someone else";

          return `${head} by ${actor} ${change} invite to ${to}`;
        })
      )
    );

    const pending = Arr.sort(
      Arr.filter(
        Arr.map(yield* decodeBody(PendingSchema, listed.text), (item) =>
          personOf(item.email)
        ),
        (name) => name !== undefined
      ),
      Order.String
    );

    return {
      audit: Arr.sort(audit, Order.String),
      joined: Arr.flatMap(people, (name) => {
        const held = Option.getOrUndefined(
          Arr.findFirst(
            rows,
            (row) =>
              row.userId === accounts[name].userId && row.validTo === null
          )
        );

        if (held === undefined) {
          return [];
        }

        return [`${name} ${held.validFrom > endOfRun ? "scheduled" : "live"}`];
      }),
      outcomes,
      pending,
    } satisfies Run;
  }).pipe(
    Effect.ensuring(
      Effect.sync(() => {
        pinTestClock(undefined);
      })
    )
  );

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

const invite: Step = { kind: "invite", mail: "sent", to: "invitee" };

const accept: Step = { by: "invitee", invite: 0, kind: "accept" };

const revokedThenAccepted: History = {
  steps: [invite, { invite: 0, kind: "revoke" }, accept],
};

const acceptedTwice: History = { steps: [invite, accept, accept] };

const expiredThenAccepted: History = {
  steps: [
    invite,
    { exact: false, invite: 0, kind: "expire" },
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

const expiringNow: History = {
  steps: [
    invite,
    { exact: true, invite: 0, kind: "expire" },
    { invite: 0, kind: "preview" },
    accept,
  ],
};

const mailFailed: History = {
  steps: [
    invite,
    { kind: "invite", mail: "down", to: "invitee" },
    accept,
    { invite: 0, kind: "preview" },
  ],
};

const atTheLimit: History = {
  steps: [
    { count: 49, hours: 23, kind: "backlog" },
    invite,
    { kind: "invite", mail: "sent", to: "stranger" },
  ],
};

const agedBacklog: History = {
  steps: [{ count: 50, hours: 25, kind: "backlog" }, invite, accept],
};

const invitedBackAfterLeaving: History = {
  steps: [invite, accept, { kind: "leave", who: "invitee" }, invite, accept],
};

const scheduledSeat: History = {
  steps: [{ kind: "schedule", who: "invitee" }, invite, accept],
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
  { enters: "exact-expiry", history: expiringNow },
  { enters: "mail-failed", history: mailFailed },
  { enters: "422 invite-limit", history: atTheLimit },
  { enters: "backlog-aged-out", history: agedBacklog },
  { enters: "ended-seat-invited", history: invitedBackAfterLeaving },
  { enters: "scheduled-seat-held", history: scheduledSeat },
];

layer(bridge.layer, { excludeTestServices: true, timeout: "180 seconds" })(
  "invite lifecycle matches the invite state machine",
  () => {
    oracleProperty({
      calibrations: Arr.map(
        [
          [
            "revoked invites are accepted",
            "revokedBlocks",
            revokedThenAccepted,
            false,
          ],
          [
            "used invites are accepted again",
            "usedBlocks",
            acceptedTwice,
            false,
          ],
          ["expiry is ignored", "expiryBlocks", expiredThenAccepted, false],
          ["any account may accept", "emailBound", wrongAccount, false],
          [
            "an old invite stays pending",
            "reinviteSupersedes",
            invitedAgain,
            false,
          ],
          [
            "revoke reopens a used invite",
            "usedStaysUsed",
            revokedAfterUse,
            false,
          ],
          [
            "an invite lives at its expiry",
            "expiryInclusive",
            expiringNow,
            false,
          ],
          [
            "unmailed invites stay pending",
            "failedMailWithdraws",
            mailFailed,
            false,
          ],
          ["one invite over the limit is sent", "dailyLimit", atTheLimit, 51],
          ["old invites count forever", "windowHours", agedBacklog, 1e6],
          [
            "an ended seat still counts as membership",
            "endedSeatsIgnored",
            invitedBackAfterLeaving,
            false,
          ],
          [
            "a scheduled seat blocks the invite",
            "scheduledSeatsAllowInvite",
            scheduledSeat,
            false,
          ],
        ] as const,
        ([name, rule, history, wrong]) => ({
          corrupt: (_trace: readonly Observation[], run: History) =>
            corrupted(run, { [rule]: wrong }),
          history: { fixed: name },
          law: "run",
          name: `${name} is rejected: ${history.steps.length} steps`,
        })
      ),
      check: (_history, observations, owed) =>
        differs("run", "run", observations[0]?.value, owed) ?? pass,
      driver: (history, observe) =>
        bridge.run(observed(observe, "run", play(history))),
      histories: {
        arbitrary: historyArbitrary,
        constructed: Arr.map(constructed, ({ enters, history }) => ({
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
          { history: expiringNow, name: "an invite lives at its expiry" },
          { history: mailFailed, name: "unmailed invites stay pending" },
          { history: atTheLimit, name: "one invite over the limit is sent" },
          { history: agedBacklog, name: "old invites count forever" },
          {
            history: invitedBackAfterLeaving,
            name: "an ended seat still counts as membership",
          },
          {
            history: scheduledSeat,
            name: "a scheduled seat blocks the invite",
          },
        ],
        fixedSeeds: [0],
        runs: 20,
        states: Arr.map(constructed, ({ enters }) => enters),
      },
      id: "invite-lifecycle",
      law: {
        authority:
          "apps/api/src/access/invites-live.ts accept rules and the invite revoke and re-invite rules in access-live.ts",
        limits:
          "One workspace, one chair inviter, member invites to two existing accounts, steps run one after another. No concurrency or inviter demotion. Expiry is set by moving expires_at into the past, or to an instant the clock is then held at. Older invites for the daily limit are inserted rows, 23 or 25 hours old. Seats that are joined, scheduled or ended are inserted or moved rows at the root org.",
        statement:
          "An invite is accepted once, only by the invited account while it is pending, before its expiry instant and holding no live or scheduled seat; a user whose seat ended can be invited and accept again; a workspace sends at most 50 invites in 24 hours; an invite whose mail fails is withdrawn; re-inviting revokes the older pending invite, revoke changes only pending invites, preview reports the invite without accepting it, and each create, revoke, withdrawal and acceptance that changes state is audited.",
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
