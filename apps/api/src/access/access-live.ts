import {
  Access,
  InviteMailFailed,
  InviteRejected,
} from "@ns-effect-ui/contracts";
import type {
  Authorized,
  DelegationCreateInput,
  WriteChange,
  WriteManyContext,
} from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  Database,
  accessDecisions,
  currentTenantId,
} from "@ns-effect-ui/db";
import type { ApprovalRow } from "@ns-effect-ui/db";
import {
  ApprovalPending,
  CurrentUser,
  DatabaseError,
  DeniedSchema,
  Forbidden,
  NotFound,
  hierarchy,
  model,
  path,
  subjectUserId,
  userSubject,
} from "@ns-effect-ui/domain";
import type {
  ActionName,
  ConditionValue,
  Decision,
  Grants,
  ResourceValue,
  WriteAction,
} from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import {
  Config as RuntimeConfig,
  Data,
  DateTime,
  Effect,
  Exit,
  Layer,
  Option,
  Predicate,
  Result,
} from "effect";
import { Digest, SecureRandom } from "effect/crypto";

import { CurrentSubject } from "./current-subject.ts";
import { DenialRecorder } from "./request-context.ts";

type Config = typeof model.config;

interface AuditEntry {
  readonly actChain?: readonly string[] | undefined;
  readonly actorId?: string | undefined;
  readonly after?: unknown;
  readonly approvalId?: string | undefined;
  readonly action: string;
  readonly before?: unknown;
  readonly decision: "allow" | "deny";
  readonly reasons: readonly string[];
  readonly resourceId: string | null;
  readonly resourceType: string;
  readonly subjectId: string;
}

interface ResourceRef {
  readonly id: string;
  readonly type: string;
  readonly hierarchy?: string;
}

class RowsRefused extends Data.TaggedError("RowsRefused")<{
  readonly entries: readonly AuditEntry[];
  readonly failure: Forbidden;
}> {}

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const roleRank = (roleKey: string) => {
  if (roleKey === "chair") {
    return 0;
  }

  if (roleKey === "officer") {
    return 1;
  }

  return 2;
};

const tenantMissing = () =>
  new DatabaseError({
    cause: new Error("tenant context missing"),
  });

const grantReason = (grant: {
  readonly seatId: string;
  readonly source: string;
}) => `grant:${grant.seatId}:${grant.source}`;

const denial = (
  action: string,
  subjectId: string,
  ref: ResourceRef,
  reasons: readonly string[]
): AuditEntry => ({
  action,
  decision: "deny",
  reasons,
  resourceId: ref.id,
  resourceType: ref.type,
  subjectId,
});

const placeholder = (id: string, type: string): ResourceValue => ({
  facts: {},
  id,
  placements: [],
  type,
});

const authorized = <R extends string>(
  resource: ResourceValue,
  ref: { readonly id: string; readonly type: R }
): Authorized<R> => ({
  ...resource,
  type: ref.type,
});

const denyError = (
  grants: Grants,
  resource: ResourceValue,
  decision: Decision
): Effect.Effect<never, Forbidden | NotFound> => {
  const readAction = model.readActionFor(resource.type);

  const [second] =
    readAction === undefined
      ? []
      : model.check(grants, [{ action: readAction, resource }]);

  if (second?.allowed === true) {
    return Effect.fail(
      new Forbidden({
        decisionId: grants.version,
        message: "Forbidden",
        rules: decision.reasons,
      })
    );
  }

  return Effect.fail(
    new NotFound({ id: resource.id, resourceType: resource.type })
  );
};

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

interface DigestResource {
  readonly id?: string | undefined;
  readonly ids?: readonly string[] | undefined;
  readonly type: string;
}

const stripApproval = (
  context: { readonly approvalId?: string | undefined } | undefined
) => {
  if (context === undefined) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(context).filter(([key]) => key !== "approvalId")
  );
};

const approvalDigestInput = (input: {
  readonly action: string;
  readonly resource: DigestResource;
  readonly context: object;
  readonly payloadJson: string;
  readonly delegationId: string;
}): string =>
  `${input.action}|${input.delegationId}|${JSON.stringify(input.context)}|${input.payloadJson}|${JSON.stringify(input.resource)}`;

export const AccessLive = Layer.effect(
  Access,
  Effect.gen(function* buildAccessLive() {
    const repo = yield* AccessRepo;
    const db = yield* Database;
    const random = yield* SecureRandom.SecureRandom;
    const digestService = yield* Digest.Digest;
    const mailerOption = yield* Effect.serviceOption(Mailer);

    const withTenant = <A, E, R>(
      tenantId: string | undefined,
      effect: Effect.Effect<A, E, R>
    ): Effect.Effect<A, DatabaseError | E, R> =>
      tenantId === undefined
        ? Effect.fail(tenantMissing())
        : db.withTenant(tenantId, effect);

    const insertAudit = Effect.fn("access.audit")(function* insertAudit(
      entries: readonly AuditEntry[]
    ) {
      if (entries.length === 0) {
        return yield* Effect.void;
      }

      const tenantId = yield* currentTenantId(db).pipe(
        Effect.mapError(toDatabaseError)
      );

      if (tenantId === undefined) {
        return yield* tenantMissing();
      }

      const rows = yield* Effect.all(
        entries.map((entry) =>
          random.uuidV4().pipe(
            Effect.map((id) => ({
              actChain: entry.actChain === undefined ? [] : [...entry.actChain],
              action: entry.action,
              actorId: entry.actorId ?? entry.subjectId,
              after: entry.after ?? null,
              approvalId: entry.approvalId ?? null,
              before: entry.before ?? null,
              decision: entry.decision,
              id,
              reasons: [...entry.reasons],
              resourceId: entry.resourceId,
              resourceType: entry.resourceType,
              subjectId: entry.subjectId,
              tenantId,
            }))
          )
        )
      );

      yield* db
        .insert(accessDecisions)
        .values(rows)
        .pipe(Effect.mapError(toDatabaseError));

      return yield* Effect.void;
    });

    const compileForSubject = Effect.fn("access.compileForSubject")(
      function* compileForSubject(subject: Grants["subject"]) {
        const delegations =
          subject.type === "Agent"
            ? yield* repo.loadDelegations(subject.id)
            : [];

        const ownerId =
          subject.type === "Agent" ? subject.delegatingUserId : subject.id;

        const seats = yield* repo.loadSeats(ownerId, true);
        const overrides = yield* repo.loadOverrides(seats, true);
        const now = yield* DateTime.now;

        return model.compileGrants(
          seats,
          overrides,
          now,
          subject,
          delegations[0]
        );
      }
    );

    const currentSubjectOption = yield* Effect.serviceOption(CurrentSubject);
    const currentUserOption = yield* Effect.serviceOption(CurrentUser);

    const subject =
      Option.getOrUndefined(currentSubjectOption)?.subject ??
      userSubject(Option.getOrUndefined(currentUserOption)?.id ?? "anonymous");

    const tenantId =
      Option.getOrUndefined(currentSubjectOption)?.tenantId ?? "";

    const grants =
      tenantId === ""
        ? model.compileGrants([], [], yield* DateTime.now, subject)
        : yield* db.withTenant(tenantId, compileForSubject(subject));

    const recordAudits = Effect.fn("access.recordAudits")(
      function* recordAudits(entries: readonly AuditEntry[]) {
        const recorder = yield* Effect.serviceOption(DenialRecorder);

        if (Option.isSome(recorder)) {
          for (const entry of entries) {
            yield* recorder.value.record(entry);
          }

          return yield* Effect.void;
        }

        yield* withTenant(tenantId, insertAudit(entries));

        return yield* Effect.void;
      }
    );

    const approvalForbidden = (rule: string) =>
      new Forbidden({
        decisionId: grants.version,
        message: "approval invalid",
        rules: [rule],
      });

    const approverAllows = Effect.fn("access.approverAllows")(
      function* approverAllows(approverId: string, approval: ApprovalRow) {
        const { action } = approval;

        const actionName = Object.keys(model.config.actions).find(
          (key): key is ActionName<Config> =>
            key in model.config.actions && key === action
        );

        if (actionName === undefined) {
          return false;
        }

        const seats = yield* repo.loadSeats(approverId, true);
        const overrides = yield* repo.loadOverrides(seats, true);
        const now = yield* DateTime.now;

        const approverGrants = model.compileGrants(
          seats,
          overrides,
          now,
          userSubject(approverId)
        );

        const ids = approval.resourceId.split(",").filter((id) => id !== "");

        const resources = yield* repo.loadFacts(
          ids.map((id) => ({ id, type: approval.resourceType }))
        );

        if (resources.length !== ids.length) {
          return false;
        }

        return resources.every(
          (resource) => evaluate(approverGrants, actionName, resource).allowed
        );
      }
    );

    const agentApprovalGate = (input: {
      readonly action: string;
      readonly resourceType: string;
      readonly resourceId: string;
      readonly resource: DigestResource;
      readonly context:
        | { readonly approvalId?: string | undefined }
        | undefined;
      readonly payloadJson: string;
      readonly approvalId: string | undefined;
    }): Effect.Effect<
      { readonly approvalId: string; readonly delegationId: string } | null,
      ApprovalPending | Forbidden | DatabaseError
    > =>
      Effect.gen(function* runGate() {
        if (subject.type !== "Agent") {
          return null;
        }

        const delegation = Option.getOrUndefined(
          yield* repo.loadActiveDelegationRecord(subject.id)
        );

        if (delegation === undefined) {
          return yield* approvalForbidden("approval:no-delegation");
        }

        const digest = yield* digestService.digestHex(
          Digest.sha256,
          new TextEncoder().encode(
            approvalDigestInput({
              action: input.action,
              context: stripApproval(input.context),
              delegationId: delegation.id,
              payloadJson: input.payloadJson,
              resource: input.resource,
            })
          )
        );

        if (input.approvalId === undefined) {
          const now = yield* DateTime.now;

          const id = yield* random
            .uuidV4()
            .pipe(Effect.map((value) => `appr_${value}`));

          const expiresAt = DateTime.toDate(DateTime.add(now, { minutes: 15 }));

          const row = yield* repo.createApproval({
            action: input.action,
            agentId: subject.id,
            delegationId: delegation.id,
            digest,
            expiresAt,
            id,
            resourceId: input.resourceId,
            resourceType: input.resourceType,
            tenantId,
          });

          return yield* new ApprovalPending({
            approvalId: row.id,
            message: "Approval pending",
          });
        }

        const approval = Option.getOrUndefined(
          yield* repo.loadApproval(input.approvalId)
        );

        if (approval === undefined) {
          return yield* approvalForbidden("approval:not-found");
        }

        const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
        const { approverId } = approval;

        if (
          approval.agentId !== subject.id ||
          approval.delegationId !== delegation.id ||
          approval.action !== input.action ||
          approval.resourceType !== input.resourceType ||
          approval.resourceId !== input.resourceId ||
          approval.digest !== digest ||
          approval.status !== "pending" ||
          approverId === null ||
          approverId === undefined ||
          approval.expiresAt.getTime() <= nowMs
        ) {
          return yield* approvalForbidden("approval:invalid");
        }

        if (approverId === delegation.delegatingUserId) {
          return yield* approvalForbidden("approval:self-approval");
        }

        if (!(yield* approverAllows(approverId, approval))) {
          return yield* approvalForbidden("approval:approver-denied");
        }

        return { approvalId: approval.id, delegationId: delegation.id };
      });

    const writeMany = <A extends WriteAction<Config>, P, E, R>(
      action: A,
      refs: { readonly ids: readonly string[] },
      context: WriteManyContext | undefined,
      payload: P,
      body: (
        before: readonly Authorized<Config["actions"][A]["on"]>[],
        payload: P
      ) => Effect.Effect<readonly WriteChange[], E, R>
    ): Effect.Effect<
      readonly WriteChange[],
      ApprovalPending | Forbidden | DatabaseError | E,
      R
    > => {
      const ids = [...new Set(refs.ids)];
      const scope = model.scopeFilter(grants, action);

      const resourceType: Config["actions"][A]["on"] =
        model.config.actions[action].on;

      const reasons = scope.grants.map(grantReason);

      return withTenant(
        tenantId,
        Effect.gen(function* writeRows() {
          const lockedGrants = yield* compileForSubject(grants.subject);

          const beforeRows = yield* repo.loadFactsLocked(
            ids.map((id) => ({ id, type: resourceType }))
          );

          const beforeById = new Map(
            beforeRows.map((resource) => [resource.id, resource])
          );

          const missingBefore = ids.filter((id) => !beforeById.has(id));

          if (missingBefore.length > 0) {
            const bulk = [
              `bulk:requested:${ids.length}`,
              `bulk:missing:${missingBefore.length}`,
            ];

            return yield* new RowsRefused({
              entries: [
                {
                  action,
                  decision: "deny",
                  reasons: bulk,
                  resourceId: null,
                  resourceType,
                  subjectId: subjectUserId(grants.subject),
                },
              ],
              failure: new Forbidden({
                decisionId: grants.version,
                message: `Forbidden: ${missingBefore.length} of ${ids.length} rows refused`,
                rules: bulk,
              }),
            });
          }

          const denied = beforeRows.filter(
            (resource) => !evaluate(lockedGrants, action, resource).allowed
          );

          if (denied.length > 0) {
            const bulk = [
              `bulk:requested:${ids.length}`,
              `bulk:missing:${denied.length}`,
            ];

            return yield* new RowsRefused({
              entries: [
                {
                  action,
                  decision: "deny",
                  reasons: bulk,
                  resourceId: null,
                  resourceType,
                  subjectId: subjectUserId(grants.subject),
                },
              ],
              failure: new Forbidden({
                decisionId: grants.version,
                message: `Forbidden: ${denied.length} of ${ids.length} rows refused`,
                rules: bulk,
              }),
            });
          }

          const sortedIds = [...ids].toSorted();

          const gated = yield* agentApprovalGate({
            action,
            approvalId: context?.approvalId,
            context,
            payloadJson: JSON.stringify(payload ?? null),
            resource: { ids: sortedIds, type: resourceType },
            resourceId: sortedIds.join(","),
            resourceType,
          }).pipe(
            Effect.map(Result.succeed),
            Effect.catchTag("ApprovalPending", (error) =>
              Effect.succeed(Result.fail(error))
            )
          );

          if (Result.isFailure(gated)) {
            return Result.fail(gated.failure);
          }

          const gate = gated.success;

          if (gate !== null) {
            const consumed = yield* repo.consumeApproval({
              approvalId: gate.approvalId,
            });

            if (!consumed) {
              return yield* approvalForbidden("approval:consumed");
            }
          }

          const before: readonly Authorized<Config["actions"][A]["on"]>[] =
            beforeRows.map((resource) => ({
              ...resource,
              type: resourceType,
            }));

          const changed = yield* body(before, payload);
          const changedIds = new Set(changed.map((change) => change.id));
          const missing = ids.filter((id) => !changedIds.has(id));

          if (missing.length > 0) {
            const bulk = [
              `bulk:requested:${ids.length}`,
              `bulk:missing:${missing.length}`,
            ];

            return yield* new RowsRefused({
              entries: [
                {
                  action,
                  decision: "deny",
                  reasons: bulk,
                  resourceId: null,
                  resourceType,
                  subjectId: subjectUserId(grants.subject),
                },
              ],
              failure: new Forbidden({
                decisionId: grants.version,
                message: `Forbidden: ${missing.length} of ${ids.length} rows refused`,
                rules: bulk,
              }),
            });
          }

          yield* insertAudit(
            changed.map((change): AuditEntry => ({
              actChain:
                gate === null ? undefined : [subjectUserId(grants.subject)],
              action,
              actorId: gate === null ? undefined : subject.id,
              after: change.after,
              approvalId: gate === null ? undefined : gate.approvalId,
              before: beforeById.get(change.id) ?? null,
              decision: "allow",
              reasons,
              resourceId: change.id,
              resourceType,
              subjectId: subjectUserId(grants.subject),
            }))
          );

          return Result.succeed(changed);
        })
      ).pipe(
        Effect.catchIf(
          (error): error is RowsRefused => error instanceof RowsRefused,
          (refused) =>
            Effect.gen(function* recordRefused() {
              yield* recordAudits(refused.entries);

              return yield* refused.failure;
            })
        ),
        Effect.flatMap(Effect.fromResult)
      );
    };

    const assignActionByRole = {
      chair: "org.seat.assign_chair",
      member: "org.seat.assign_member",
      officer: "org.seat.assign_officer",
    } as const;

    const assignActionForRole = (roleKey: string) => {
      switch (roleKey) {
        case "chair": {
          return assignActionByRole.chair;
        }

        case "member": {
          return assignActionByRole.member;
        }

        case "officer": {
          return assignActionByRole.officer;
        }

        default: {
          return null;
        }
      }
    };

    const acceptInvite = (input: {
      readonly email: string;
      readonly tokenHash: string;
      readonly userId: string;
    }) =>
      Effect.gen(function* acceptInviteEffect() {
        const email = input.email.trim().toLowerCase();

        const invite = Option.getOrUndefined(
          yield* repo.lookupInvite(input.tokenHash)
        );

        if (invite === undefined) {
          return yield* new InviteRejected({ reason: "invite-not-found" });
        }

        return yield* db.withTenant(
          invite.tenantId,
          Effect.gen(function* acceptLocked() {
            const lockedInvite = yield* repo.lockInviteForAccept(invite.id);

            if (lockedInvite === null || lockedInvite === undefined) {
              return yield* new InviteRejected({ reason: "invite-not-found" });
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
              return yield* new InviteRejected({
                reason: "invite-used",
              });
            }

            if (expiresAt <= nowMs) {
              return yield* new InviteRejected({
                reason: "invite-expired",
              });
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

            if (existingSeats.length > 0) {
              return yield* new InviteRejected({
                reason: "already-member",
              });
            }

            const seatId = yield* random
              .uuidV4()
              .pipe(Effect.map((id) => `seat-${id}`));

            const inserted = yield* repo.insertSeat({
              id: seatId,
              orgId: lockedInvite.targetOrgId,
              roleKey: lockedInvite.roleKey,
              tenantId: lockedInvite.tenantId,
              userId: input.userId,
            });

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

    const hashToken = (token: string) =>
      digestService.digestHex(Digest.sha256, new TextEncoder().encode(token));

    const invitePreviewFor = (input: { readonly tokenHash: string }) =>
      Effect.gen(function* previewInviteEffect() {
        const invite = Option.getOrUndefined(
          yield* repo.lookupInvite(input.tokenHash)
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

        const workspaceName = yield* db
          .withTenant(
            invite.tenantId,
            Effect.gen(function* loadName() {
              const name = yield* repo.loadOrgName(invite.orgId);

              return Option.getOrUndefined(name);
            })
          )
          .pipe(Effect.mapError(toDatabaseError));

        return {
          email: invite.email,
          roleKey: invite.roleKey,
          status,
          tenantId: invite.tenantId,
          workspaceName: workspaceName ?? invite.tenantId,
        };
      });

    const previewInvite = (input: { readonly token: string }) =>
      Effect.gen(function* previewByToken() {
        const tokenHash = yield* hashToken(input.token);

        return yield* invitePreviewFor({ tokenHash });
      });

    const acceptInviteByToken = (input: {
      readonly token: string;
      readonly userId: string;
    }) =>
      Effect.gen(function* acceptByToken() {
        const tokenHash = yield* hashToken(input.token);

        const email = Option.getOrUndefined(
          yield* repo.loadUserEmailById(input.userId)
        );

        if (email === undefined) {
          return yield* new InviteRejected({ reason: "invite-not-found" });
        }

        yield* acceptInvite({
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

    const listWorkspaces = () =>
      repo.loadWorkspaces(subjectUserId(subject)).pipe(
        Effect.map((rows) =>
          rows.map((row) => ({
            name: row.name,
            roleKey: row.roleKey,
            tenantId: row.tenantId,
          }))
        )
      );

    const tenantOrgFacts = (ownerId: string) =>
      Effect.gen(function* loadTenantOrg() {
        const [root] = yield* repo.loadFactsLocked([
          { id: tenantId, type: "Org" },
        ]);

        if (root !== undefined) {
          return { facts: [root], targetOrgId: tenantId };
        }

        const seats = yield* repo.loadSeats(ownerId, true);
        const targetOrgId = seats[0]?.orgId ?? tenantId;

        const [org] = yield* repo.loadFactsLocked([
          { id: targetOrgId, type: "Org" },
        ]);

        return {
          facts: org === undefined ? [placeholder(targetOrgId, "Org")] : [org],
          targetOrgId,
        };
      });

    const listMembers = () =>
      withTenant(
        tenantId,
        Effect.gen(function* listMembersEffect() {
          const ownerId = yield* humanSubjectId();
          const lockedGrants = yield* compileForSubject(subject);
          const members = yield* repo.listTenantMembers();
          const seats = yield* repo.loadSeats(ownerId);

          const myRoleKey =
            seats
              .map((seat) => seat.role)
              .toSorted((a, b) => roleRank(a) - roleRank(b))[0] ?? "";

          const { facts } = yield* tenantOrgFacts(ownerId);

          const canInvite = facts.every(
            (resource) => evaluate(lockedGrants, "org.invite", resource).allowed
          );

          const assignableRoles = (
            ["chair", "officer", "member"] as const
          ).filter((roleKey) => {
            const action = assignActionForRole(roleKey);

            return (
              action !== null &&
              facts.every(
                (resource) =>
                  evaluate(
                    lockedGrants,
                    action,
                    resource,
                    action === "org.seat.assign_member"
                      ? { targetUserId: "pending-invite" }
                      : undefined
                  ).allowed
              )
            );
          });

          return {
            assignableRoles,
            canInvite,
            members: members.map((member) => ({
              email: member.email,
              name: member.name,
              roleKey: member.roleKey,
              userId: member.userId,
            })),
            myRoleKey,
          };
        })
      );

    const createInvite = (input: {
      readonly email: string;
      readonly roleKey: string;
    }) =>
      withTenant(
        tenantId,
        Effect.gen(function* createInviteEffect() {
          const ownerId = yield* humanSubjectId();
          const email = normalizeEmail(input.email);
          const assignAction = assignActionForRole(input.roleKey);

          if (assignAction === null) {
            return yield* new InviteRejected({
              reason: "invite-role-unknown",
            });
          }

          const lockedGrants = yield* compileForSubject(subject);
          const { facts, targetOrgId } = yield* tenantOrgFacts(ownerId);

          const existingUserId = Option.getOrUndefined(
            yield* repo.loadUserIdByEmail(email)
          );

          if (existingUserId !== undefined) {
            const existingSeats = yield* repo.loadSeats(existingUserId, true);

            if (existingSeats.length > 0) {
              return yield* new InviteRejected({
                reason: "already-member",
              });
            }
          }

          const context =
            assignAction === "org.seat.assign_member"
              ? { targetUserId: existingUserId ?? "pending-invite" }
              : undefined;

          for (const resource of facts) {
            const inviteDecision = evaluate(
              lockedGrants,
              "org.invite",
              resource
            );

            if (!inviteDecision.allowed) {
              yield* recordAudits([
                denial(
                  "org.invite",
                  subjectUserId(subject),
                  { id: resource.id, type: resource.type },
                  inviteDecision.reasons
                ),
              ]);

              return yield* denyError(lockedGrants, resource, inviteDecision);
            }

            const assignDecision = evaluate(
              lockedGrants,
              assignAction,
              resource,
              context
            );

            if (!assignDecision.allowed) {
              yield* recordAudits([
                denial(
                  assignAction,
                  subjectUserId(subject),
                  { id: resource.id, type: resource.type },
                  assignDecision.reasons
                ),
              ]);

              return yield* denyError(lockedGrants, resource, assignDecision);
            }
          }

          yield* repo.revokePendingByEmail(email);

          const token = `inv_${yield* random.uuidV4()}`;
          const tokenHash = yield* hashToken(token);
          const id = `invite-${yield* random.uuidV4()}`;
          const now = yield* DateTime.now;
          const expiresAt = DateTime.add(now, { days: 7 });

          yield* repo.insertInvite({
            email,
            expiresAt: DateTime.toDateUtc(expiresAt),
            id,
            invitedBy: ownerId,
            roleKey: input.roleKey,
            targetOrgId,
            tenantId,
            tokenHash,
          });

          yield* recordAudits(
            facts.flatMap((resource) => [
              {
                action: "org.invite",
                after: { email, inviteId: id, roleKey: input.roleKey },
                before: null,
                decision: "allow" as const,
                reasons: evaluate(lockedGrants, "org.invite", resource).reasons,
                resourceId: resource.id,
                resourceType: "Org",
                subjectId: subjectUserId(subject),
              },
              {
                action: assignAction,
                after: { email, inviteId: id, roleKey: input.roleKey },
                before: null,
                decision: "allow" as const,
                reasons: evaluate(lockedGrants, assignAction, resource, context)
                  .reasons,
                resourceId: resource.id,
                resourceType: "Org",
                subjectId: subjectUserId(subject),
              },
            ])
          );

          const urlExit = yield* Effect.exit(
            RuntimeConfig.URL("BETTER_AUTH_URL").pipe(RuntimeConfig.option)
          );

          const baseUrl = Exit.isSuccess(urlExit)
            ? Option.getOrUndefined(urlExit.value)
            : undefined;

          if (baseUrl === undefined || Option.isNone(mailerOption)) {
            yield* repo.revokeInvite(id);

            return yield* new InviteMailFailed({
              reason: "mail-not-configured",
            });
          }

          const link = `${baseUrl.origin}/invite?token=${encodeURIComponent(token)}`;

          const sent = yield* Effect.exit(
            mailerOption.value.send({
              html: `<p>You were invited. Accept the invite: <a href="${link}">${link}</a></p>`,
              subject: "You were invited",
              text: `You were invited. Accept the invite: ${link}`,
              to: email,
            })
          );

          if (Exit.isFailure(sent)) {
            yield* repo.revokeInvite(id);

            return yield* new InviteMailFailed({ reason: "mail-failed" });
          }

          return {
            email,
            expiresAt,
            id,
            roleKey: input.roleKey,
          };
        })
      );

    const listPendingInvites = () =>
      withTenant(
        tenantId,
        Effect.gen(function* listPendingEffect() {
          yield* humanSubjectId();

          const rows = yield* repo.listPendingInvites();

          return rows.map((row) => ({
            email: row.email,
            expiresAt: DateTime.makeUnsafe(row.expiresAt.toISOString()),
            id: row.id,
            roleKey: row.roleKey,
          }));
        })
      );

    const revokeInvite = (input: { readonly id: string }) =>
      withTenant(
        tenantId,
        Effect.gen(function* revokeInviteEffect() {
          const ownerId = yield* humanSubjectId();
          const lockedGrants = yield* compileForSubject(subject);
          const { facts } = yield* tenantOrgFacts(ownerId);

          for (const resource of facts) {
            const decision = evaluate(lockedGrants, "org.invite", resource);

            if (!decision.allowed) {
              yield* recordAudits([
                denial(
                  "org.invite",
                  subjectUserId(subject),
                  { id: resource.id, type: resource.type },
                  decision.reasons
                ),
              ]);

              return yield* denyError(lockedGrants, resource, decision);
            }
          }

          const revoked = yield* repo.revokeInvite(input.id);

          if (revoked) {
            yield* recordAudits(
              facts.map((resource) => ({
                action: "org.invite",
                after: { inviteId: input.id },
                before: null,
                decision: "allow" as const,
                reasons: evaluate(lockedGrants, "org.invite", resource).reasons,
                resourceId: resource.id,
                resourceType: "Org",
                subjectId: subjectUserId(subject),
              }))
            );
          }

          return revoked;
        })
      );

    const humanSubjectId = (): Effect.Effect<string, Forbidden> =>
      Effect.gen(function* readHumanSubject() {
        if (subject.type !== "User") {
          return yield* new Forbidden({
            decisionId: grants.version,
            message: "agents cannot manage access",
            rules: ["agent:human-required"],
          });
        }

        return subject.id;
      });

    const checkAnchor = (orgId: string, hierarchyName: string) =>
      Effect.gen(function* checkAnchorEffect() {
        const [loaded] = yield* repo.loadFacts([
          { hierarchy: hierarchyName, id: orgId, type: "Org" },
        ]);

        const resource = loaded ?? placeholder(orgId, "Org");
        const lockedGrants = yield* compileForSubject(subject);
        const decision = evaluate(lockedGrants, "delegation.create", resource);

        if (!decision.allowed) {
          yield* recordAudits([
            denial(
              "delegation.create",
              subjectUserId(subject),
              { id: orgId, type: "Org" },
              decision.reasons
            ),
          ]);

          return yield* denyError(lockedGrants, resource, decision);
        }

        yield* recordAudits([
          {
            action: "delegation.create",
            decision: "allow",
            reasons: decision.reasons,
            resourceId: orgId,
            resourceType: "Org",
            subjectId: subjectUserId(subject),
          },
        ]);

        return resource;
      });

    const createAgent = (input: { readonly name: string }) =>
      withTenant(
        tenantId,
        Effect.gen(function* createAgentEffect() {
          const ownerUserId = yield* humanSubjectId();

          yield* checkAnchor(tenantId, "ref");

          const id = yield* random
            .uuidV4()
            .pipe(Effect.map((value) => `agt_${value}`));

          const row = yield* repo.createAgent({
            id,
            name: input.name,
            ownerUserId,
            tenantId,
          });

          return {
            createdAt: DateTime.makeUnsafe(row.createdAt.toISOString()),
            id: row.id,
            name: row.name,
            ownerUserId: row.ownerUserId,
            tenantId: row.tenantId,
          };
        })
      );

    const revokeAgent = (id: string) =>
      withTenant(
        tenantId,
        Effect.gen(function* revokeAgentEffect() {
          const ownerUserId = yield* humanSubjectId();
          const agent = Option.getOrUndefined(yield* repo.loadAgent(id));

          if (agent === undefined) {
            return false;
          }

          if (agent.ownerUserId !== ownerUserId) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "agents are owned by another user",
              rules: ["agent:owner-mismatch"],
            });
          }

          return yield* repo.revokeAgent({
            agentId: id,
            ownerUserId,
            tenantId,
          });
        })
      );

    const createAgentCredential = (agentId: string) =>
      withTenant(
        tenantId,
        Effect.gen(function* createAgentCredentialEffect() {
          const ownerUserId = yield* humanSubjectId();
          const agent = Option.getOrUndefined(yield* repo.loadAgent(agentId));

          if (agent === undefined) {
            return yield* new NotFound({ id: agentId, resourceType: "Agent" });
          }

          if (agent.ownerUserId !== ownerUserId) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "agents are owned by another user",
              rules: ["agent:owner-mismatch"],
            });
          }

          const secretId = yield* random.uuidV4();
          const credentialId = yield* random.uuidV4();
          const token = `agt_${secretId}`;

          const tokenHash = yield* digestService.digestHex(
            Digest.sha256,
            new TextEncoder().encode(token)
          );

          const row = yield* repo.createAgentCredential({
            agentId,
            id: `cred_${credentialId}`,
            tenantId,
            tokenHash,
          });

          return {
            agentId: row.agentId,
            id: row.id,
            tenantId: row.tenantId,
            token,
          };
        })
      );

    const revokeAgentCredential = (id: string) =>
      withTenant(
        tenantId,
        Effect.gen(function* revokeAgentCredentialEffect() {
          const ownerUserId = yield* humanSubjectId();

          const credential = Option.getOrUndefined(
            yield* repo.loadAgentCredentialById(id)
          );

          if (credential === undefined) {
            return false;
          }

          const agent = Option.getOrUndefined(
            yield* repo.loadAgent(credential.agentId)
          );

          if (agent === undefined || agent.ownerUserId !== ownerUserId) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "agents are owned by another user",
              rules: ["agent:owner-mismatch"],
            });
          }

          return yield* repo.revokeAgentCredential({
            credentialId: id,
            ownerUserId,
            tenantId,
          });
        })
      );

    const createDelegation = (input: DelegationCreateInput) =>
      withTenant(
        tenantId,
        Effect.gen(function* createDelegationEffect() {
          const ownerUserId = yield* humanSubjectId();

          if (input.anchors.length === 0) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "delegation requires an anchor",
              rules: ["delegation:anchor-required"],
            });
          }

          const now = yield* DateTime.now;

          if (DateTime.isLessThanOrEqualTo(input.expiresAt, now)) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "delegation is already expired",
              rules: ["delegation:expired"],
            });
          }

          const agent = Option.getOrUndefined(
            yield* repo.loadAgent(input.agentId)
          );

          if (agent === undefined) {
            return yield* new NotFound({
              id: input.agentId,
              resourceType: "Agent",
            });
          }

          if (agent.ownerUserId !== ownerUserId) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "agents are owned by another user",
              rules: ["agent:owner-mismatch"],
            });
          }

          const anchors = yield* Effect.all(
            input.anchors.map((anchor) =>
              Effect.gen(function* checkedAnchor() {
                const resource = yield* checkAnchor(
                  anchor.orgId,
                  anchor.hierarchy
                );

                const placement = resource.placements.find(
                  (item) => item.hierarchy === hierarchy(anchor.hierarchy)
                );

                if (placement === undefined) {
                  return yield* new NotFound({
                    id: anchor.orgId,
                    resourceType: "Org",
                  });
                }

                return {
                  hierarchy: hierarchy(anchor.hierarchy),
                  path: path(placement.path),
                };
              })
            )
          );

          const id = yield* random
            .uuidV4()
            .pipe(Effect.map((value) => `del_${value}`));

          const row = yield* repo.createDelegation({
            agentId: input.agentId,
            allowedActions: input.allowedActions,
            anchors,
            delegatingUserId: ownerUserId,
            expiresAt: DateTime.toDateUtc(input.expiresAt),
            id,
            tenantId,
          });

          return {
            allowedActions: row.allowedActions,
            anchors: row.anchors.map((anchor) => ({
              hierarchy: anchor.hierarchy,
              path: anchor.path,
            })),
            delegatingUserId: row.delegatingUserId,
            expiresAt: row.expiresAt,
            id: row.id,
            revokedAt: row.revokedAt,
          };
        })
      );

    const revokeDelegation = (id: string) =>
      withTenant(
        tenantId,
        Effect.gen(function* revokeDelegationEffect() {
          const ownerUserId = yield* humanSubjectId();

          const delegation = Option.getOrUndefined(
            yield* repo.loadDelegationById(id)
          );

          if (delegation === undefined) {
            return false;
          }

          if (delegation.delegatingUserId !== ownerUserId) {
            return yield* new Forbidden({
              decisionId: grants.version,
              message: "delegations are owned by another user",
              rules: ["delegation:owner-mismatch"],
            });
          }

          for (const anchor of delegation.anchors) {
            const orgId = Option.getOrUndefined(
              yield* repo.loadOrgIdByPath(anchor.hierarchy, anchor.path)
            );

            if (orgId === undefined) {
              return yield* new NotFound({ id, resourceType: "Org" });
            }

            yield* checkAnchor(orgId, anchor.hierarchy);
          }

          return yield* repo.revokeDelegation({
            delegatingUserId: ownerUserId,
            delegationId: id,
            tenantId,
          });
        })
      );

    const service: Access["Service"] = {
      acceptInvite,
      acceptInviteByToken,
      createInvite,
      listMembers,
      listPendingInvites,
      listWorkspaces,
      previewInvite,
      revokeInvite,
      approveApproval: (approvalId) =>
        withTenant(
          tenantId,
          Effect.gen(function* approveApprovalEffect() {
            const approverId = yield* humanSubjectId();

            const approval = Option.getOrUndefined(
              yield* repo.loadApproval(approvalId)
            );

            if (approval === undefined) {
              return yield* new NotFound({
                id: approvalId,
                resourceType: "Approval",
              });
            }

            const delegation = Option.getOrUndefined(
              yield* repo.loadDelegationById(approval.delegationId)
            );

            if (delegation === undefined) {
              return yield* new NotFound({
                id: approval.delegationId,
                resourceType: "Delegation",
              });
            }

            if (delegation.delegatingUserId === approverId) {
              return yield* new Forbidden({
                decisionId: grants.version,
                message: "delegating user cannot approve",
                rules: ["approval:self-approval"],
              });
            }

            if (approval.status !== "pending" || approval.approverId !== null) {
              return yield* new Forbidden({
                decisionId: grants.version,
                message: "approval already decided",
                rules: ["approval:decided"],
              });
            }

            const nowMs = DateTime.toEpochMillis(yield* DateTime.now);

            if (approval.expiresAt.getTime() <= nowMs) {
              return yield* new Forbidden({
                decisionId: grants.version,
                message: "approval expired",
                rules: ["approval:expired"],
              });
            }

            if (!(yield* approverAllows(approverId, approval))) {
              return yield* new Forbidden({
                decisionId: grants.version,
                message: "approver is not authorized",
                rules: ["approval:approver-denied"],
              });
            }

            const approved = yield* repo.setApprovalApprover({
              approvalId,
              approverId,
            });

            if (!approved) {
              return yield* new Forbidden({
                decisionId: grants.version,
                message: "approval already decided",
                rules: ["approval:decided"],
              });
            }

            return yield* Effect.void;
          })
        ),
      check: (items) =>
        withTenant(
          tenantId,
          Effect.gen(function* checkItems() {
            const resources = yield* repo.loadFacts(
              items.map((item) => ({ id: item.ref.id, type: item.ref.type }))
            );

            const byKey = new Map(
              resources.map((resource) => [
                `${resource.type}:${resource.id}`,
                resource,
              ])
            );

            const decisions = items.map((item) =>
              evaluate(
                grants,
                item.action,
                byKey.get(`${item.ref.type}:${item.ref.id}`) ??
                  placeholder(item.ref.id, item.ref.type),
                item.context
              )
            );

            const audits: AuditEntry[] = [];

            for (const [index, item] of items.entries()) {
              const decision = decisions[index];

              if (decision !== undefined && !decision.allowed) {
                audits.push(
                  denial(
                    item.action,
                    subjectUserId(grants.subject),
                    item.ref,
                    decision.reasons
                  )
                );
              } else if (decision?.allowed && grants.subject.type === "Agent") {
                audits.push({
                  action: item.action,
                  decision: "allow",
                  reasons: decision.reasons,
                  resourceId: item.ref.id,
                  resourceType: item.ref.type,
                  subjectId: subjectUserId(grants.subject),
                });
              }
            }

            yield* recordAudits(audits);

            return decisions;
          })
        ),
      createAgent,
      createAgentCredential,
      createDelegation,
      filter: (action) => Effect.succeed(model.scopeFilter(grants, action)),
      grants: Effect.succeed(grants),
      require: (action, ref) =>
        withTenant(
          tenantId,
          Effect.gen(function* requireResource() {
            const [loaded] = yield* repo.loadFacts([
              { hierarchy: ref.hierarchy, id: ref.id, type: ref.type },
            ]);

            const resource = loaded ?? placeholder(ref.id, ref.type);
            const decision = evaluate(grants, action, resource);

            if (decision.allowed) {
              if (grants.subject.type === "Agent") {
                yield* recordAudits([
                  {
                    action,
                    decision: "allow",
                    reasons: decision.reasons,
                    resourceId: ref.id,
                    resourceType: ref.type,
                    subjectId: subjectUserId(grants.subject),
                  },
                ]);
              }

              return authorized(resource, ref);
            }

            yield* recordAudits([
              denial(
                action,
                subjectUserId(grants.subject),
                ref,
                decision.reasons
              ),
            ]);

            return yield* denyError(grants, resource, decision);
          })
        ),
      revokeAgent,
      revokeAgentCredential,
      revokeDelegation,
      write: (action, ref, context, payload, body) =>
        Effect.gen(function* writeResource() {
          const outcome = yield* withTenant(
            tenantId,
            Effect.gen(function* writeLocked() {
              const lockedGrants = yield* compileForSubject(grants.subject);

              const [loaded] = yield* repo.loadFactsLocked([
                { hierarchy: ref.hierarchy, id: ref.id, type: ref.type },
              ]);

              const resource = loaded ?? placeholder(ref.id, ref.type);

              const decision = evaluate(
                lockedGrants,
                action,
                resource,
                context
              );

              if (!decision.allowed) {
                yield* recordAudits([
                  denial(
                    action,
                    subjectUserId(grants.subject),
                    ref,
                    decision.reasons
                  ),
                ]);

                return Result.fail(
                  yield* Effect.flip(denyError(grants, resource, decision))
                );
              }

              const approvalId = context?.approvalId;

              const gated = yield* agentApprovalGate({
                action,
                approvalId,
                context,
                payloadJson: JSON.stringify(payload ?? null),
                resource: { id: ref.id, type: ref.type },
                resourceId: ref.id,
                resourceType: ref.type,
              }).pipe(
                Effect.map(Result.succeed),
                Effect.catchTag("ApprovalPending", (error) =>
                  Effect.succeed(Result.fail(error))
                )
              );

              if (Result.isFailure(gated)) {
                return Result.fail(gated.failure);
              }

              const gate = gated.success;

              if (gate !== null) {
                const consumed = yield* repo.consumeApproval({
                  approvalId: gate.approvalId,
                });

                if (!consumed) {
                  return yield* approvalForbidden("approval:consumed");
                }
              }

              const value = yield* body(authorized(resource, ref), payload);

              yield* insertAudit([
                {
                  actChain:
                    gate === null ? undefined : [subjectUserId(grants.subject)],
                  action,
                  actorId: gate === null ? undefined : subject.id,
                  after: value,
                  approvalId: gate === null ? undefined : gate.approvalId,
                  before: resource,
                  decision: "allow",
                  reasons: decision.reasons,
                  resourceId: ref.id,
                  resourceType: ref.type,
                  subjectId: subjectUserId(grants.subject),
                },
              ]);

              return Result.succeed(value);
            })
          );

          if (Predicate.isTagged(outcome, "Failure")) {
            return yield* outcome.failure;
          }

          return outcome.success;
        }),
      writeMany,
    };

    return Access.of(service);
  })
);
