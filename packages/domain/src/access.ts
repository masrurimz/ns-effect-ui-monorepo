import { Access } from "@ns-effect-ui/access";
import * as Schema from "effect/Schema";

const UserId = Schema.String;

export const model = Access.model(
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
      "org.role.edit": { hierarchy: "ref", kind: "write", on: "Org" },
      "org.seat.assign_chair": {
        allHierarchies: true,
        context: Schema.Struct({ targetUserId: UserId }),
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "org.seat.assign_member": {
        allHierarchies: true,
        context: Schema.Struct({ targetUserId: UserId }),
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "org.seat.assign_officer": {
        allHierarchies: true,
        context: Schema.Struct({ targetUserId: UserId }),
        hierarchy: "ref",
        kind: "write",
        on: "Org",
      },
      "org.seat.remove": {
        context: Schema.Struct({ targetUserId: UserId }),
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
    locked: [
      "org.create",
      "org.invite",
      "org.role.edit",
      "org.seat.assign_chair",
      "org.seat.assign_member",
      "org.seat.assign_officer",
      "org.seat.remove",
      "delegation.create",
    ],
    resources: {
      Org: { read: "org.read" },
      Task: { facts: ["done"], owner: true, read: "task.read" },
    },
  },
  (policy) => ({
    forbids: [
      policy
        .forbid(
          "org.seat.assign_member",
          "org.seat.assign_officer",
          "org.seat.assign_chair",
          "org.seat.remove"
        )
        .named("no-self-seat")
        .when(policy.context("targetUserId").eq(policy.subject("id"))),
    ],
    roles: {
      chair: {
        "delegation.create": "subtree",
        "org.create": "subtree",
        "org.invite": "subtree",
        "org.read": "tree",
        "org.role.edit": "own_org",
        "org.seat.assign_chair": "subtree",
        "org.seat.assign_member": "subtree",
        "org.seat.assign_officer": "subtree",
        "org.seat.remove": "subtree",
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
      officer: {
        "delegation.create": "own_org",
        "org.invite": "own_org",
        "org.read": "tree",
        "org.seat.assign_member": "own_org",
        "task.create": "own_org",
        "task.delete": "self",
        "task.read": "subtree",
        "task.toggle": "own_org",
      },
    },
  })
);

export const { forbids, roles } = model;

export const roleRank = (roleKey: string) => {
  if (roleKey === "chair") {
    return 0;
  }

  if (roleKey === "officer") {
    return 1;
  }

  return 2;
};

export const assignActionForRole = (roleKey: string) => {
  if (roleKey === "chair") {
    return "org.seat.assign_chair" as const;
  }

  if (roleKey === "officer") {
    return "org.seat.assign_officer" as const;
  }

  if (roleKey === "member") {
    return "org.seat.assign_member" as const;
  }

  return null;
};
