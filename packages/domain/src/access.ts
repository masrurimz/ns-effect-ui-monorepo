import { Access } from "@ns-effect-ui/access";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

const UserId = Schema.String;

export const model = Access.model(
  {
    actions: {
      "delegation.create": { hierarchy: "ref", kind: "write", on: "Org" },
      "file.create": { hierarchy: "ledger", kind: "create", on: "Org" },
      "file.delete": { hierarchy: "ledger", kind: "write", on: "File" },
      "file.read": { hierarchy: "ledger", kind: "read", on: "File" },
      "invoice.create": { hierarchy: "ledger", kind: "create", on: "Org" },
      "invoice.decide": { hierarchy: "ledger", kind: "write", on: "Invoice" },
      "invoice.read": { hierarchy: "ledger", kind: "read", on: "Invoice" },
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
      "org.update": { hierarchy: "ref", kind: "write", on: "Org" },
      "project.archive": {
        hierarchy: "ledger",
        kind: "write",
        on: "Project",
      },
      "project.create": { hierarchy: "ledger", kind: "create", on: "Org" },
      "project.money.read": {
        hierarchy: "ledger",
        kind: "read",
        on: "Project",
      },
      "project.read": { hierarchy: "ledger", kind: "read", on: "Project" },
      "project.update": {
        hierarchy: "ledger",
        kind: "write",
        on: "Project",
      },
      "task.create": { hierarchy: "ledger", kind: "create", on: "Org" },
      "task.delete": { hierarchy: "ledger", kind: "write", on: "Task" },
      "task.read": { hierarchy: "ledger", kind: "read", on: "Task" },
      "task.toggle": { hierarchy: "ledger", kind: "write", on: "Task" },
      "task.update": { hierarchy: "ledger", kind: "write", on: "Task" },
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
      "org.update",
      "project.archive",
      "project.create",
    ],
    resources: {
      File: { owner: true, read: "file.read" },
      Invoice: { facts: ["status"], owner: true, read: "invoice.read" },
      Org: { read: "org.read" },
      Project: { facts: ["archived"], owner: true, read: "project.read" },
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
        "file.create": "subtree",
        "file.delete": "subtree",
        "file.read": "subtree",
        "invoice.create": "subtree",
        "invoice.decide": "subtree",
        "invoice.read": "subtree",
        "org.create": "subtree",
        "org.invite": "subtree",
        "org.read": "tree",
        "org.role.edit": "own_org",
        "org.seat.assign_chair": "subtree",
        "org.seat.assign_member": "subtree",
        "org.seat.assign_officer": "subtree",
        "org.seat.remove": "subtree",
        "org.update": "own_org",
        "project.archive": "subtree",
        "project.create": "subtree",
        "project.money.read": "subtree",
        "project.read": "subtree",
        "project.update": "subtree",
        "task.create": "subtree",
        "task.delete": "subtree",
        "task.read": "subtree",
        "task.toggle": "subtree",
        "task.update": "subtree",
      },
      member: {
        "delegation.create": "own_org",
        "file.create": "own_org",
        "file.delete": "self",
        "file.read": "own_org",
        "org.read": "tree",
        "project.read": "own_org",
        "task.create": "own_org",
        "task.delete": "self",
        "task.read": "own_org",
        "task.toggle": "self",
        "task.update": "self",
      },
      officer: {
        "delegation.create": "own_org",
        "file.create": "own_org",
        "file.delete": "own_org",
        "file.read": "subtree",
        "invoice.create": "own_org",
        "invoice.read": "own_org",
        "org.invite": "own_org",
        "org.read": "tree",
        "org.seat.assign_member": "own_org",
        "project.money.read": "own_org",
        "project.read": "subtree",
        "project.update": "own_org",
        "task.create": "own_org",
        "task.delete": "self",
        "task.read": "subtree",
        "task.toggle": "own_org",
        "task.update": "own_org",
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

interface PlacedSeat {
  readonly orgId: string;
  readonly roleKey: string;
  readonly ledgerPath: string | null;
}

export const defaultPlace = <Seat extends PlacedSeat>(
  seats: readonly Seat[]
): Seat | null => {
  const [chosen] = Arr.sort(
    seats,
    Order.combine(
      Order.mapInput(Order.Number, (seat: Seat) =>
        seat.ledgerPath === null
          ? Number.POSITIVE_INFINITY
          : Arr.length(Str.split(seat.ledgerPath, "."))
      ),
      Order.combine(
        Order.mapInput(Order.Number, (seat: Seat) => roleRank(seat.roleKey)),
        Order.mapInput(
          Order.make<string>((a, b) => Str.localeCompare(b)(a)),
          (seat: Seat) => seat.orgId
        )
      )
    )
  );

  return chosen ?? null;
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
