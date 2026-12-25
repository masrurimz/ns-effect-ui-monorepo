import { Invites, InviteRejected } from "@ns-effect-ui/contracts";
import { AccessRepo, Database } from "@ns-effect-ui/db";
import {
  CurrentUser,
  DeniedSchema,
  Forbidden,
  assignActionForRole,
  model,
  seatLive,
  userSubject,
} from "@ns-effect-ui/domain";
import type {
  ActionName,
  ConditionValue,
  DatabaseError,
  Decision,
  Grants,
  ResourceValue,
} from "@ns-effect-ui/domain";
import { DateTime, Effect, Layer, Option } from "effect";
import { Digest, SecureRandom } from "effect/crypto";

import { isUniqueViolation } from "./is-unique-violation.ts";

type Config = typeof model.config;

const evaluate = (
  grants: Grants,
  action: ActionName<Config>,
  resource: ResourceValue,
  context?: ConditionValue
): Decision => {
  const [decision] = model.check(grants, [{ action, context, resource }]);

  return (
    decision ??
    DeniedSchema.make({
      allowed: false,
      decision: false,
      reasons: ["no_grant"],
    })
  );
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const InvitesLive = Layer.effect(
  Invites,
  Effect.gen(function* buildInvitesLive() {
    const repo = yield* AccessRepo;
    const db = yield* Database;
    const random = yield* SecureRandom.SecureRandom;
    const digestService = yield* Digest.Digest;

    const currentUser = Option.getOrUndefined(
      yield* Effect.serviceOption(CurrentUser)
    );

    const humanUser = Effect.gen(function* readHumanUser() {
      if (currentUser === undefined || currentUser.principalType === "Agent") {
        return yield* new Forbidden({
          decisionId: "agent",
          message: "agents cannot manage invites",
          rules: ["agent:human-required"],
        });
      }

      return currentUser;
    });

    const hashToken = (token: string) =>
      digestService.digestHex(Digest.sha256, new TextEncoder().encode(token));

    const listWorkspaces = () =>
      Effect.gen(function* listWorkspacesEffect() {
        const user = yield* humanUser;
        const rows = yield* repo.loadWorkspaces(user.id);

        return rows.map((row) => ({
          name: row.name,
          roleKey: row.roleKey,
          tenantId: row.tenantId,
        }));
      });

    const previewInvite = (input: { readonly token: string }) =>
      Effect.gen(function* previewInviteEffect() {
        const tokenHash = yield* hashToken(input.token);

        const invite = Option.getOrUndefined(
          yield* repo.lookupInvite(tokenHash)
        );

        if (invite === undefined) {
          return null;
        }

        const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
        let status: "pending" | "expired" | "used" | "revoked" = "pending";

        if (invite.revokedAt !== null) {
          status = "revoked";
        }

        if (invite.usedAt !== null) {
          status = "used";
        }

        if (status === "pending" && invite.expiresAt.getTime() <= nowMs) {
          status = "expired";
        }

        const workspaceName = yield* db.withTenant(
          invite.tenantId,
          Effect.gen(function* loadName() {
            const name = yield* repo.loadOrgName(invite.orgId);

            return Option.getOrUndefined(name);
          })
        );

        return {
          email: invite.email,
          roleKey: invite.roleKey,
          status,
          tenantId: invite.tenantId,
          workspaceName: workspaceName ?? invite.tenantId,
        };
      });

    const acceptInviteInternal = (input: {
      readonly email: string;
      readonly tokenHash: string;
      readonly userId: string;
    }) =>
      Effect.gen(function* acceptInviteEffect() {
        const email = normalizeEmail(input.email);

        const invite = Option.getOrUndefined(
          yield* repo.lookupInvite(input.tokenHash)
        );

        if (invite === undefined) {
          return yield* new InviteRejected({ reason: "invite-not-found" });
        }

        return yield* db.withTenant(
          invite.tenantId,
          Effect.gen(function* acceptLocked() {
            yield* repo.lockUserRow(input.userId);

            const lockedInvite = yield* repo.lockInviteForAccept(invite.id);

            if (lockedInvite === null || lockedInvite === undefined) {
              return yield* new InviteRejected({
                reason: "invite-not-found",
              });
            }

            const now = yield* DateTime.now;
            const nowMs = DateTime.toEpochMillis(now);
            const expiresAt = lockedInvite.expiresAt.getTime();
            const usedAt = lockedInvite.usedAt?.getTime();
            const revokedAt = lockedInvite.revokedAt?.getTime();

            if (revokedAt !== undefined) {
              return yield* new InviteRejected({
                reason: "invite-revoked",
              });
            }

            if (usedAt !== undefined) {
              return yield* new InviteRejected({ reason: "invite-used" });
            }

            if (expiresAt <= nowMs) {
              return yield* new InviteRejected({ reason: "invite-expired" });
            }

            if (
              lockedInvite.email.trim().toLowerCase() !== email ||
              lockedInvite.invitedBy === input.userId
            ) {
              return yield* new InviteRejected({
                reason: "invite-email-mismatch",
              });
            }

            const inviterSeats = yield* repo.loadSeats(
              lockedInvite.invitedBy,
              true
            );

            const inviterOverrides = yield* repo.loadOverrides(
              inviterSeats,
              true
            );

            const inviterGrants = model.compileGrants(
              inviterSeats,
              inviterOverrides,
              now,
              userSubject(lockedInvite.invitedBy)
            ) satisfies Grants;

            const orgFacts = yield* repo.loadFactsLocked([
              { id: lockedInvite.targetOrgId, type: "Org" },
            ]);

            if (orgFacts.length === 0) {
              return yield* new InviteRejected({
                reason: "invite-target-missing",
              });
            }

            const assignAction = assignActionForRole(lockedInvite.roleKey);

            if (assignAction === null) {
              return yield* new InviteRejected({
                reason: "invite-role-unknown",
              });
            }

            const context =
              assignAction === "org.seat.assign_member"
                ? { targetUserId: input.userId }
                : undefined;

            for (const resource of orgFacts) {
              const inviteDecision = evaluate(
                inviterGrants,
                "org.invite",
                resource
              );

              const assignDecision = evaluate(
                inviterGrants,
                assignAction,
                resource,
                context
              );

              if (!inviteDecision.allowed || !assignDecision.allowed) {
                return yield* new InviteRejected({
                  reason: "invite-not-allowed",
                });
              }
            }

            const existingSeats = yield* repo.loadSeats(input.userId);

            if (existingSeats.some((seat) => seatLive(seat, now))) {
              return yield* new InviteRejected({
                reason: "already-member",
              });
            }

            const seatId = yield* random
              .uuidV4()
              .pipe(Effect.map((id) => `seat-${id}`));

            const inserted = yield* repo
              .insertSeat({
                id: seatId,
                orgId: lockedInvite.targetOrgId,
                roleKey: lockedInvite.roleKey,
                tenantId: lockedInvite.tenantId,
                userId: input.userId,
              })
              .pipe(
                Effect.catchTag(
                  "DatabaseError",
                  (
                    error: DatabaseError
                  ): Effect.Effect<never, InviteRejected | DatabaseError> =>
                    isUniqueViolation(error)
                      ? Effect.fail(
                          new InviteRejected({ reason: "already-member" })
                        )
                      : Effect.fail(error)
                )
              );

            const [seat] = inserted;

            yield* repo.recordDecision({
              actChain: [],
              action: assignAction,
              actorId: input.userId,
              after: {
                roleKey: lockedInvite.roleKey,
                seatId: seat?.id ?? seatId,
              },
              approvalId: undefined,
              before: null,
              decision: "allow",
              id: yield* random.uuidV4(),
              reasons: ["invite:accepted"],
              resourceId: lockedInvite.targetOrgId,
              resourceType: "Org",
              subjectId: input.userId,
            });
            yield* repo.markInviteUsed(lockedInvite.id);

            return yield* Effect.void;
          })
        );
      });

    const acceptInvite = (input: {
      readonly email: string;
      readonly tokenHash: string;
      readonly userId: string;
    }) =>
      Effect.gen(function* acceptInviteChecked() {
        yield* humanUser;

        return yield* acceptInviteInternal(input);
      });

    const acceptInviteByToken = (input: {
      readonly token: string;
      readonly userId: string;
    }) =>
      Effect.gen(function* acceptByToken() {
        yield* humanUser;

        const tokenHash = yield* hashToken(input.token);

        const email = Option.getOrUndefined(
          yield* repo.loadUserEmailById(input.userId)
        );

        if (email === undefined) {
          return yield* new InviteRejected({ reason: "invite-not-found" });
        }

        yield* acceptInviteInternal({
          email,
          tokenHash,
          userId: input.userId,
        });

        const invite = Option.getOrUndefined(
          yield* repo.lookupInvite(tokenHash)
        );

        if (invite === undefined) {
          return yield* new InviteRejected({ reason: "invite-not-found" });
        }

        return {
          orgId: invite.orgId,
          roleKey: invite.roleKey,
          tenantId: invite.tenantId,
        };
      });

    return Invites.of({
      acceptInvite,
      acceptInviteByToken,
      listWorkspaces,
      previewInvite,
    });
  })
);
