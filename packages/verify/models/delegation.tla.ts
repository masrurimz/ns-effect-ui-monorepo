import { DateTime } from "effect";

import {
  Access,
  agentSubject,
  compileGrants,
  orgId,
  placement,
  roleName,
  seatId,
  subjectId,
} from "../../access/src/index.ts";

const access = Access.model(
  {
    actions: { "task.read": { hierarchy: "ledger", kind: "read", on: "Task" } },
    ceiling: "chair",
    hierarchies: { ledger: { team: [] } },
    locked: [],
    resources: { Task: { owner: true, read: "task.read" } },
  },
  () => ({ forbids: [], roles: { chair: { "task.read": "subtree" } } })
);

const expiresAt = 2;

const lastInstant = 3;

const instant = (hour: number) => DateTime.makeUnsafe(hour * 3_600_000);

let now = 0;

let revokedAt: number | null = null;

let usedAfterExpiry = false;

let usedAfterRevocation = false;

let refusedWhileLive = false;

const granted = (): boolean =>
  compileGrants(
    access,
    access.roles,
    [
      {
        id: seatId("s1"),
        orgId: orgId("o1"),
        placements: [placement("ledger", "a")],
        role: roleName("chair"),
        userId: subjectId("u1"),
        validFrom: instant(0),
      },
    ],
    [],
    instant(now),
    agentSubject("agent1", "u1"),
    {
      allowedActions: ["task.read"],
      anchors: [placement("ledger", "a")],
      expiresAt: instant(expiresAt),
      revokedAt: revokedAt === null ? undefined : instant(revokedAt),
    }
  ).grants.length > 0;

export const tick = () => {
  if (now < lastInstant) {
    now += 1;
  }
};

export const revoke = () => {
  revokedAt ??= now;
};

export const use = () => {
  if (granted()) {
    usedAfterExpiry ||= now >= expiresAt;

    usedAfterRevocation ||= revokedAt !== null && now >= revokedAt;
  } else {
    refusedWhileLive ||= now < expiresAt && revokedAt === null;
  }
};

export const noUseAfterExpiry = () => !usedAfterExpiry;

export const noUseAfterRevocation = () => !usedAfterRevocation;

export const liveDelegationGrants = () => !refusedWhileLive;
