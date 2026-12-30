import { Access } from "@ns-effect-ui/contracts";
import { Database, ProjectsRepo, TeamRepo } from "@ns-effect-ui/db";
import type {
  DatabaseError,
  TeamAdd,
  TeamCandidate,
  TeamInvite,
  TeamMember,
  TeamRemove,
  TeamRole,
  TeamSetRole,
} from "@ns-effect-ui/domain";
import {
  assignActionForRole,
  Forbidden,
  NotFound,
  roleRank,
} from "@ns-effect-ui/domain";
import { Effect } from "effect";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

const unknownRole = (decisionId: string, roleKey: string) =>
  new Forbidden({
    decisionId,
    message: "unknown role",
    rules: [`role:${roleKey}`],
  });

const gateOrg = Effect.fn("team.gateOrg")(
  function* gateOrg(orgId: string) {
    const access = yield* Access;
    const db = yield* Database;
    const projects = yield* ProjectsRepo;
    const { tenantId } = yield* CurrentSubject;
    const project = yield* db.withTenant(tenantId, projects.load(orgId));

    if (project === null) {
      yield* access.require("org.read", { id: orgId, type: "Org" });

      return true;
    }

    yield* access.require("project.read", { id: orgId, type: "Project" });

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

const assignableRoles = Effect.fn("team.assignableRoles")(
  function* assignableRoles(orgId: string) {
    const access = yield* Access;
    const roles = ["chair", "officer", "member"] as const;
    const results: string[] = [];

    for (const roleKey of roles) {
      const action = assignActionForRole(roleKey);

      if (action === null) {
        continue;
      }

      const [decision] = yield* access.check([
        {
          action,
          context: { targetUserId: "pending-invite" },
          ref: { id: orgId, type: "Org" },
        },
      ]);

      if (decision !== undefined && decision.allowed) {
        results.push(roleKey);
      }
    }

    return results;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

const strongestRole = (roles: readonly string[]): string => {
  const sorted = Arr.sort(
    roles,
    Order.mapInput(Order.Number, (role: string) => roleRank(role))
  );

  return sorted[0] ?? "";
};

const assignSeat = Effect.fn("team.assignSeat")(
  function* assignSeat(
    orgId: string,
    userId: string,
    roleKey: TeamRole,
    payload: TeamAdd | TeamSetRole
  ) {
    const access = yield* Access;
    const repo = yield* TeamRepo;

    if (roleKey === "chair") {
      return yield* access.write(
        "org.seat.assign_chair",
        { id: orgId, type: "Org" },
        { targetUserId: userId },
        payload,
        () => repo.insertSeat({ orgId, roleKey, userId })
      );
    }

    if (roleKey === "officer") {
      return yield* access.write(
        "org.seat.assign_officer",
        { id: orgId, type: "Org" },
        { targetUserId: userId },
        payload,
        () => repo.insertSeat({ orgId, roleKey, userId })
      );
    }

    return yield* access.write(
      "org.seat.assign_member",
      { id: orgId, type: "Org" },
      { targetUserId: userId },
      payload,
      () => repo.insertSeat({ orgId, roleKey, userId })
    );
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const listHandler = Effect.fn("team.list")(
  function* listHandler(input: { readonly orgId: string }) {
    const db = yield* Database;
    const teamRepo = yield* TeamRepo;
    const { subject, tenantId } = yield* CurrentSubject;

    yield* gateOrg(input.orgId);

    return yield* db.withTenant(
      tenantId,
      Effect.gen(function* listTeam() {
        const targetPath = yield* teamRepo.ledgerPathFor(input.orgId);

        if (targetPath === null) {
          return yield* new NotFound({ id: input.orgId, resourceType: "Org" });
        }

        const seats = yield* teamRepo.listTeamSeats(targetPath);
        const roles = yield* assignableRoles(input.orgId);

        const candidates =
          roles.length === 0 ? [] : yield* teamRepo.listCandidates(targetPath);

        const callerId = subject.type === "User" ? subject.id : "";

        const bySeatRank = Arr.sort(
          seats,
          Order.combine(
            Order.mapInput(
              Order.Boolean,
              (seat: (typeof seats)[number]) => seat.inherited
            ),
            Order.mapInput(Order.Number, (seat: (typeof seats)[number]) =>
              roleRank(seat.roleKey)
            )
          )
        );

        const people = Arr.sort(
          Arr.dedupeWith(bySeatRank, (a, b) => a.userId === b.userId),
          Order.mapInput(
            Order.String,
            (seat: (typeof seats)[number]) => seat.email
          )
        );

        const members: TeamMember[] = Arr.map(people, (seat) => ({
          inherited: seat.inherited,
          name: seat.name,
          roleKey: seat.roleKey,
          userId: seat.userId,
        }));

        return {
          assignableRoles: roles,
          candidates: Arr.map(candidates, (candidate): TeamCandidate => ({
            email: candidate.email,
            name: candidate.name,
            userId: candidate.userId,
          })),
          members,
          myRoleKey: strongestRole(
            Arr.map(
              Arr.filter(seats, (seat) => seat.userId === callerId),
              (seat) => seat.roleKey
            )
          ),
        };
      })
    );
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const addHandler = Effect.fn("team.add")(
  function* addHandler(input: TeamAdd) {
    const db = yield* Database;
    const teamRepo = yield* TeamRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* gateOrg(input.orgId);

    if (assignActionForRole(input.roleKey) === null) {
      return yield* unknownRole("team.add", input.roleKey);
    }

    if (
      !(yield* db.withTenant(tenantId, teamRepo.userInWorkspace(input.userId)))
    ) {
      return yield* new NotFound({
        id: input.userId,
        resourceType: "User",
      });
    }

    const existing = yield* db.withTenant(
      tenantId,
      teamRepo.listDirectLiveSeats(input.orgId, input.userId)
    );

    if (Arr.some(existing, (seat) => seat.roleKey === input.roleKey)) {
      return yield* new Forbidden({
        decisionId: "team.add",
        message: "seat already exists",
        rules: [`seat:${input.orgId}:${input.userId}:${input.roleKey}`],
      });
    }

    yield* assignSeat(input.orgId, input.userId, input.roleKey, input);

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const setRoleHandler = Effect.fn("team.setRole")(
  function* setRoleHandler(input: TeamSetRole) {
    const access = yield* Access;
    const db = yield* Database;
    const teamRepo = yield* TeamRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* gateOrg(input.orgId);

    if (assignActionForRole(input.roleKey) === null) {
      return yield* unknownRole("team.setRole", input.roleKey);
    }

    const current = yield* db.withTenant(
      tenantId,
      teamRepo.listDirectLiveSeats(input.orgId, input.userId)
    );

    if (current.length === 0) {
      return yield* new NotFound({
        id: input.userId,
        resourceType: "Seat",
      });
    }

    if (Arr.every(current, (seat) => seat.roleKey === input.roleKey)) {
      return true;
    }

    const assignAction = assignActionForRole(input.roleKey);

    if (assignAction === null) {
      return yield* unknownRole("team.setRole", input.roleKey);
    }

    const replaceSeat = () =>
      Effect.gen(function* replace() {
        yield* teamRepo.endDirectSeats(input.orgId, input.userId);

        return yield* teamRepo.insertSeat({
          orgId: input.orgId,
          roleKey: input.roleKey,
          userId: input.userId,
        });
      });

    const { subject } = yield* CurrentSubject;

    if (subject.type === "User" && subject.id === input.userId) {
      return yield* new Forbidden({
        decisionId: "team.setRole",
        message: "cannot change own seat",
        rules: [`seat:${input.orgId}:${input.userId}`],
      });
    }

    const [removeDecision] = yield* access.allowed([
      {
        action: "org.seat.remove",
        context: { targetUserId: input.userId },
        ref: { id: input.orgId, type: "Org" },
      },
    ]);

    if (removeDecision?.allowed !== true) {
      return yield* new Forbidden({
        decisionId: "team.setRole",
        message: "cannot remove this seat",
        rules: [`seat:${input.orgId}:${input.userId}`],
      });
    }

    yield* access.write(
      assignAction,
      { id: input.orgId, type: "Org" },
      { targetUserId: input.userId },
      input,
      replaceSeat
    );

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const removeHandler = Effect.fn("team.remove")(
  function* removeHandler(input: TeamRemove) {
    const db = yield* Database;
    const teamRepo = yield* TeamRepo;
    const { tenantId } = yield* CurrentSubject;

    yield* gateOrg(input.orgId);

    const current = yield* db.withTenant(
      tenantId,
      teamRepo.listDirectLiveSeats(input.orgId, input.userId)
    );

    if (current.length === 0) {
      return yield* new NotFound({
        id: input.userId,
        resourceType: "Seat",
      });
    }

    const access = yield* Access;

    yield* access.write(
      "org.seat.remove",
      { id: input.orgId, type: "Org" },
      { targetUserId: input.userId },
      {},
      () => teamRepo.endDirectSeats(input.orgId, input.userId)
    );

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);

export const inviteHandler = Effect.fn("team.invite")(
  function* inviteHandler(input: TeamInvite) {
    yield* gateOrg(input.orgId);

    const access = yield* Access;

    yield* access.createInvite({
      email: input.email,
      orgId: input.orgId,
      roleKey: input.roleKey,
    });

    return true;
  },
  Effect.catchTag("DatabaseError", dieDatabaseError)
);
