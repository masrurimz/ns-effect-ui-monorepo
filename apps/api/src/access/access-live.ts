import {
  Access,
  CurrentSubject,
  InviteMailFailed,
  InviteRejected,
} from "@ns-effect-ui/contracts";
import type {
  Authorized,
  DelegationCreateInput,
  WriteChange,
  WriteManyContext,
} from "@ns-effect-ui/contracts";
import { AccessRepo, Database, accessDecisions } from "@ns-effect-ui/db";
import type { ApprovalRow } from "@ns-effect-ui/db";
import {
  ApprovalPending,
  ConditionValueSchema,
  DatabaseError,
  Forbidden,
  NotFound,
  assignActionForRole,
  hierarchy,
  model,
  path,
  defaultPlace,
  seatLive,
  subjectUserId,
  userSubject,
} from "@ns-effect-ui/domain";
import type {
  AccessSubject,
  ActionName,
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
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";
import * as Rec from "effect/Record";
import * as Str from "effect/String";

import {
  approvalDigestInput,
  authorized,
  denial,
  denyError,
  evaluate,
  grantReason,
  placementOrgIds,
  placeholder,
  stripApproval,
} from "./access-decision.ts";
import type { AuditEntry, Config, DigestResource } from "./access-decision.ts";
import {
  assignableRolesAt,
  invitePlacesFor,
  mayInviteTo,
} from "./invite-places.ts";
import { isUniqueViolation } from "./is-unique-violation.ts";
import { DenialRecorder } from "./request-context.ts";

class RowsRefused extends Data.TaggedError("RowsRefused")<{
  readonly entries: readonly AuditEntry[];
  readonly failure: Forbidden;
}> {}

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

const archivedForbidden = (orgId: string) =>
  new Forbidden({
    decisionId: "project.archived",
    message: "project is archived",
    rules: [`project:archived:${orgId}`],
  });

const normalizeEmail = (email: string) => Str.toLowerCase(Str.trim(email));

const sanitizeName = (value: string) => {
  let cleaned = "";

  for (const char of value) {
    const code = Option.getOrElse(Str.codePointAt(char, 0), () => 0);

    cleaned += code < 32 || code === 127 ? " " : char;
  }

  return Str.trim(Str.replaceAll(cleaned, /\s+/gu, " "));
};

const escapeHtml = (value: string) =>
  Str.replaceAll(
    Str.replaceAll(
      Str.replaceAll(
        Str.replaceAll(Str.replaceAll(value, "&", "&amp;"), "<", "&lt;"),
        ">",
        "&gt;"
      ),
      '"',
      "&quot;"
    ),
    "'",
    "&#39;"
  );

const makeAccessService = Effect.fn("access.makeService")(
  function* makeAccessService(
    subject: AccessSubject,
    tenantId: string
  ): Effect.fn.Return<
    Access["Service"],
    DatabaseError,
    AccessRepo | Database | SecureRandom.SecureRandom | Digest.Digest | Mailer
  > {
    const repo = yield* AccessRepo;
    const db = yield* Database;
    const random = yield* SecureRandom.SecureRandom;
    const digestService = yield* Digest.Digest;
    const mailer = yield* Mailer;

    const withTenant = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      db.withTenant(tenantId, effect);

    const insertAudit = Effect.fn("access.audit")(function* insertAudit(
      entries: readonly AuditEntry[]
    ) {
      if (entries.length === 0) {
        return yield* Effect.void;
      }

      const rows = yield* Effect.all(
        Arr.map(entries, (entry) =>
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

    const refuseIfArchived = (resources: readonly ResourceValue[]) =>
      Effect.gen(function* checkArchived() {
        const orgIds = placementOrgIds(resources);

        for (const orgId of orgIds) {
          if (yield* repo.lockProjectRow(orgId)) {
            return yield* archivedForbidden(orgId);
          }
        }

        return yield* Effect.void;
      });

    const compileForSubject = Effect.fn("access.compileForSubject")(
      function* compileForSubject(target: Grants["subject"]) {
        const delegations =
          target.type === "Agent" ? yield* repo.loadDelegations(target.id) : [];

        const ownerId =
          target.type === "Agent" ? target.delegatingUserId : target.id;

        const seats = yield* repo.loadSeats(ownerId, true);
        const overrides = yield* repo.loadOverrides(seats, true);
        const now = yield* DateTime.now;

        return model.compileGrants(
          seats,
          overrides,
          now,
          target,
          delegations[0]
        );
      }
    );

    const grants = yield* db.withTenant(tenantId, compileForSubject(subject));

    const recordAudits = Effect.fn("access.recordAudits")(
      function* recordAudits(entries: readonly AuditEntry[]) {
        const recorder = yield* Effect.serviceOption(DenialRecorder);

        if (Option.isSome(recorder)) {
          for (const entry of entries) {
            yield* recorder.value.record(entry);
          }

          return yield* Effect.void;
        }

        yield* withTenant(insertAudit(entries));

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

        const actionName = Option.getOrUndefined(
          Arr.findFirst(
            Rec.keys(model.config.actions),
            (key): key is ActionName<Config> =>
              key in model.config.actions && key === action
          )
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

        const ids = Arr.filter(
          Str.split(approval.resourceId, ","),
          (id) => id !== ""
        );

        const resources = yield* repo.loadFacts(
          Arr.map(ids, (id) => ({
            hierarchy: approval.hierarchy ?? undefined,
            id,
            type: approval.resourceType,
          }))
        );

        if (resources.length !== ids.length) {
          return false;
        }

        const context = Option.getOrUndefined(
          Schema.decodeUnknownOption(ConditionValueSchema)(approval.context)
        );

        return Arr.every(
          resources,
          (resource) =>
            evaluate(approverGrants, actionName, resource, context).allowed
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

        const context = stripApproval(input.context);

        const digestInput = yield* approvalDigestInput({
          action: input.action,
          context,
          delegationId: delegation.id,
          payloadJson: input.payloadJson,
          resource: input.resource,
        }).pipe(Effect.orDie);

        const digest = yield* digestService.digestHex(
          Digest.sha256,
          new TextEncoder().encode(digestInput)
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
            context,
            delegationId: delegation.id,
            digest,
            expiresAt,
            hierarchy: input.resource.hierarchy,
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

      const reasons = Arr.map(scope.grants, grantReason);

      return withTenant(
        Effect.gen(function* writeRows() {
          if (resourceType === "Project") {
            yield* repo.loadFactsLocked(
              Arr.map(ids, (id) => ({ id, type: "Org" }))
            );
          }

          const beforeRows = yield* repo.loadFactsLocked(
            Arr.map(ids, (id) => ({ id, type: resourceType }))
          );

          const lockedGrants = yield* compileForSubject(grants.subject);

          yield* refuseIfArchived(beforeRows);

          const beforeById = new Map(
            Arr.map(beforeRows, (resource) => [resource.id, resource])
          );

          const missingBefore = Arr.filter(ids, (id) => !beforeById.has(id));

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

          const denied = Arr.filter(
            beforeRows,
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

          const sortedIds = Arr.sort([...ids], Order.String);

          const payloadJson =
            subject.type === "Agent"
              ? yield* Schema.encodeEffect(
                  Schema.fromJsonString(Schema.Unknown)
                )(payload ?? null).pipe(Effect.orDie)
              : "";

          const gated = yield* agentApprovalGate({
            action,
            approvalId: context?.approvalId,
            context,
            payloadJson,
            resource: { ids: sortedIds, type: resourceType },
            resourceId: Arr.join(sortedIds, ","),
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
            Arr.map(beforeRows, (resource) => ({
              ...resource,
              type: resourceType,
            }));

          const changed = yield* body(before, payload);
          const changedIds = new Set(Arr.map(changed, (change) => change.id));
          const missing = Arr.filter(ids, (id) => !changedIds.has(id));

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
            Arr.map(changed, (change): AuditEntry => ({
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

    const hashToken = (token: string) =>
      digestService.digestHex(Digest.sha256, new TextEncoder().encode(token));

    const liveSeats = (ownerId: string, lock = false) =>
      Effect.gen(function* loadLiveSeats() {
        const seats = yield* repo.loadSeats(ownerId, lock);
        const now = yield* DateTime.now;

        return Arr.filter(seats, (seat) => seatLive(seat, now));
      });

    const homeSeat = Effect.fn("access.homeSeat")(function* homeSeat(
      ownerId: string
    ) {
      const seats = yield* liveSeats(ownerId, true);

      const projects = yield* repo.loadFacts(
        Arr.map(seats, (seat) => ({ id: seat.orgId, type: "Project" }))
      );

      const pool = Arr.filter(
        seats,
        (seat) => !Arr.some(projects, (project) => project.id === seat.orgId)
      );

      const candidates = pool.length === 0 ? seats : pool;

      return defaultPlace(
        Arr.map(candidates, (seat) => ({
          ledgerPath: Option.getOrNull(
            Option.map(
              Arr.findFirst(
                seat.placements,
                (entry) => entry.hierarchy === "ledger"
              ),
              (entry) => entry.path
            )
          ),
          orgId: seat.orgId,
          roleKey: seat.role,
        }))
      );
    });

    const listMembers = withTenant(
      Effect.gen(function* listMembersEffect() {
        const ownerId = yield* humanSubjectId();
        const lockedGrants = yield* compileForSubject(subject);

        const home = yield* homeSeat(ownerId);
        const targetOrgId = home?.orgId;
        const myRoleKey = home?.roleKey ?? "";

        const homePath = home?.ledgerPath ?? null;

        const members =
          homePath === null ? [] : yield* repo.listMembersNear(homePath);

        const facts =
          targetOrgId === undefined
            ? []
            : yield* repo.loadFacts([{ id: targetOrgId, type: "Org" }]);

        const [homeFact] = facts;

        const invites = model.scopeFilter(lockedGrants, "org.invite");

        const open =
          invites.grants.length === 0 ? [] : yield* repo.listOpenPlaces;

        const openFacts = yield* repo.loadFacts(
          Arr.map(open, (place) => ({ id: place.orgId, type: "Org" }))
        );

        return {
          assignableRoles:
            homeFact === undefined
              ? []
              : assignableRolesAt(lockedGrants, homeFact),
          canInvite:
            homeFact !== undefined && mayInviteTo(lockedGrants, homeFact),
          invitePlaces: invitePlacesFor({
            defaultOrgId: targetOrgId ?? null,
            facts: openFacts,
            grants: lockedGrants,
            open,
          }),
          members: Arr.map(members, (member) => ({
            email: member.email,
            name: member.name,
            roleKey: member.roleKey,
            userId: member.userId,
          })),
          myRoleKey,
        };
      })
    );

    const refuseWithAudit = (
      entries: readonly AuditEntry[],
      failure: Forbidden | NotFound
    ) =>
      new RowsRefused({
        entries,
        failure: Predicate.isTagged("Forbidden")(failure)
          ? failure
          : new Forbidden({
              decisionId: grants.version,
              message: "Forbidden",
              rules: ["no_grant"],
            }),
      });

    const onRowsRefused = <A, E, R>(
      effect: Effect.Effect<A, E | RowsRefused, R>
    ) =>
      effect.pipe(
        Effect.catchIf(
          (error): error is RowsRefused => error instanceof RowsRefused,
          (refused) =>
            Effect.gen(function* recordRefused() {
              yield* recordAudits(refused.entries);

              return yield* refused.failure;
            })
        )
      );

    const createInvite = (input: {
      readonly email: string;
      readonly orgId?: string;
      readonly roleKey: string;
    }) =>
      Effect.gen(function* createInviteOuter() {
        const created = yield* onRowsRefused(
          withTenant(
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

              const targetOrgId =
                input.orgId ?? (yield* homeSeat(ownerId))?.orgId;

              if (targetOrgId === undefined) {
                return yield* refuseWithAudit(
                  [
                    denial(
                      "org.invite",
                      subjectUserId(subject),
                      { id: tenantId, type: "Org" },
                      ["org:no-seat"]
                    ),
                  ],
                  new Forbidden({
                    decisionId: grants.version,
                    message: "no seat in this workspace",
                    rules: ["org:no-seat"],
                  })
                );
              }

              const [resource] = yield* repo.loadFactsLocked([
                { id: targetOrgId, type: "Org" },
              ]);

              if (yield* repo.lockProjectRow(targetOrgId)) {
                return yield* new InviteRejected({
                  reason: "invite-target-archived",
                });
              }

              if (resource === undefined) {
                return yield* new NotFound({
                  id: targetOrgId,
                  resourceType: "Org",
                });
              }

              const existingUserId = Option.getOrUndefined(
                yield* repo.loadUserIdByEmail(email)
              );

              const context = {
                targetUserId: existingUserId ?? "pending-invite",
              };

              const inviteDecision = evaluate(
                lockedGrants,
                "org.invite",
                resource
              );

              if (!inviteDecision.allowed) {
                const failure = yield* Effect.flip(
                  denyError(lockedGrants, resource, inviteDecision)
                );

                return yield* refuseWithAudit(
                  [
                    denial(
                      "org.invite",
                      subjectUserId(subject),
                      { id: resource.id, type: resource.type },
                      inviteDecision.reasons
                    ),
                  ],
                  failure
                );
              }

              const assignDecision = evaluate(
                lockedGrants,
                assignAction,
                resource,
                context
              );

              if (!assignDecision.allowed) {
                const failure = yield* Effect.flip(
                  denyError(lockedGrants, resource, assignDecision)
                );

                return yield* refuseWithAudit(
                  [
                    denial(
                      assignAction,
                      subjectUserId(subject),
                      { id: resource.id, type: resource.type },
                      assignDecision.reasons
                    ),
                  ],
                  failure
                );
              }

              const emailVerified =
                Option.getOrUndefined(
                  yield* repo.loadUserEmailVerifiedById(ownerId)
                ) === true;

              if (!emailVerified) {
                return yield* new InviteRejected({
                  reason: "email-not-confirmed",
                });
              }

              const now = yield* DateTime.now;

              const since = DateTime.toDateUtc(
                DateTime.subtract(now, { hours: 24 })
              );

              const recentCount = yield* repo.countInvitesCreatedSince(since);

              if (recentCount >= 50) {
                return yield* new InviteRejected({ reason: "invite-limit" });
              }

              yield* repo.lockInviteEmail(tenantId, email);

              if (existingUserId !== undefined) {
                const existingSeats = yield* liveSeats(existingUserId, true);

                if (existingSeats.length > 0) {
                  return yield* new InviteRejected({
                    reason: "already-member",
                  });
                }
              }

              yield* repo.revokePendingByEmail(email, targetOrgId);

              const token = `inv_${yield* random.uuidV4()}`;
              const tokenHash = yield* hashToken(token);
              const id = `invite-${yield* random.uuidV4()}`;
              const expiresAt = DateTime.add(now, { days: 7 });

              yield* repo
                .insertInvite({
                  email,
                  expiresAt: DateTime.toDateUtc(expiresAt),
                  id,
                  invitedBy: ownerId,
                  roleKey: input.roleKey,
                  targetOrgId,
                  tenantId,
                  tokenHash,
                })
                .pipe(
                  Effect.catchTag(
                    "DatabaseError",
                    (
                      error: DatabaseError
                    ): Effect.Effect<never, InviteRejected | DatabaseError> =>
                      isUniqueViolation(error)
                        ? Effect.fail(
                            new InviteRejected({ reason: "invite-pending" })
                          )
                        : Effect.fail(error)
                  )
                );

              yield* recordAudits([
                {
                  action: "org.invite",
                  after: { email, inviteId: id, roleKey: input.roleKey },
                  before: null,
                  decision: "allow",
                  reasons: inviteDecision.reasons,
                  resourceId: resource.id,
                  resourceType: "Org",
                  subjectId: subjectUserId(subject),
                },
                {
                  action: assignAction,
                  after: { email, inviteId: id, roleKey: input.roleKey },
                  before: null,
                  decision: "allow",
                  reasons: assignDecision.reasons,
                  resourceId: resource.id,
                  resourceType: "Org",
                  subjectId: subjectUserId(subject),
                },
              ]);

              return {
                assignAction,
                email,
                expiresAt,
                id,
                ownerId,
                roleKey: input.roleKey,
                targetOrgId,
                token,
              };
            })
          )
        );

        const withdrawUnmailed = Effect.gen(function* withdrawUnmailedEffect() {
          yield* db.withTenant(
            tenantId,
            Effect.gen(function* revokeAndAudit() {
              if (yield* repo.revokeInvite(created.id)) {
                yield* recordAudits(
                  Arr.map(["org.invite", created.assignAction], (action) => ({
                    action,
                    after: { inviteId: created.id },
                    before: null,
                    decision: "allow" as const,
                    reasons: ["invite:mail-failed"],
                    resourceId: created.targetOrgId,
                    resourceType: "Org",
                    subjectId: subjectUserId(subject),
                  }))
                );
              }
            })
          );

          return yield* new InviteMailFailed({ reason: "mail-failed" });
        });

        const baseUrl = yield* RuntimeConfig.URL("BETTER_AUTH_URL").pipe(
          RuntimeConfig.option,
          Effect.orElseSucceed(() => Option.none<URL>())
        );

        const origin = Option.getOrUndefined(baseUrl)?.origin;

        if (origin === undefined) {
          return yield* withdrawUnmailed;
        }

        const inviterName =
          Option.getOrUndefined(
            yield* repo.loadUserNameById(created.ownerId)
          ) ?? created.ownerId;

        const workspaceName =
          Option.getOrUndefined(
            yield* db.withTenant(
              tenantId,
              repo.loadOrgName(created.targetOrgId)
            )
          ) ?? created.targetOrgId;

        const link = `${origin}/invite?token=${encodeURIComponent(created.token)}`;
        const subjectLine = `${sanitizeName(inviterName)} invited you to ${sanitizeName(workspaceName)}`;

        const sent = yield* Effect.exit(
          mailer.send({
            html: `<p>${escapeHtml(sanitizeName(inviterName))} invited you to ${escapeHtml(sanitizeName(workspaceName))}. Accept the invite: <a href="${link}">${link}</a></p>`,
            subject: subjectLine,
            text: `${sanitizeName(inviterName)} invited you to ${sanitizeName(workspaceName)}. Accept the invite: ${link}`,
            to: created.email,
          })
        );

        if (Exit.isFailure(sent)) {
          return yield* withdrawUnmailed;
        }

        return {
          email: created.email,
          expiresAt: created.expiresAt,
          id: created.id,
          roleKey: created.roleKey,
        };
      });

    const listPendingInvites = onRowsRefused(
      withTenant(
        Effect.gen(function* listPendingEffect() {
          const ownerId = yield* humanSubjectId();
          const lockedGrants = yield* compileForSubject(subject);
          const targetOrgId = (yield* homeSeat(ownerId))?.orgId;

          if (targetOrgId === undefined) {
            return yield* refuseWithAudit(
              [
                denial(
                  "org.invite",
                  subjectUserId(subject),
                  { id: tenantId, type: "Org" },
                  ["org:no-seat"]
                ),
              ],
              new Forbidden({
                decisionId: grants.version,
                message: "no seat in this workspace",
                rules: ["org:no-seat"],
              })
            );
          }

          const [resource] = yield* repo.loadFacts([
            { id: targetOrgId, type: "Org" },
          ]);

          if (resource === undefined) {
            return yield* new NotFound({
              id: targetOrgId,
              resourceType: "Org",
            });
          }

          const decision = evaluate(lockedGrants, "org.invite", resource);

          const scope = model.scopeFilter(lockedGrants, "org.invite");

          if (!decision.allowed && scope.grants.length === 0) {
            const failure = yield* Effect.flip(
              denyError(lockedGrants, resource, decision)
            );

            return yield* refuseWithAudit(
              [
                denial(
                  "org.invite",
                  subjectUserId(subject),
                  { id: resource.id, type: resource.type },
                  decision.reasons
                ),
              ],
              failure
            );
          }

          const rows = yield* repo.listPendingInvites(scope);

          return Arr.map(rows, (row) => ({
            email: row.email,
            expiresAt: DateTime.makeUnsafe(row.expiresAt.toISOString()),
            id: row.id,
            place: row.place,
            roleKey: row.roleKey,
          }));
        })
      )
    );

    const revokeInvite = (input: { readonly id: string }) =>
      onRowsRefused(
        withTenant(
          Effect.gen(function* revokeInviteEffect() {
            yield* humanSubjectId();

            const invite = Option.getOrUndefined(
              yield* repo.loadInviteById(input.id)
            );

            if (invite === undefined) {
              return yield* new NotFound({
                id: input.id,
                resourceType: "Invite",
              });
            }

            const lockedGrants = yield* compileForSubject(subject);

            const [resource] = yield* repo.loadFactsLocked([
              { id: invite.targetOrgId, type: "Org" },
            ]);

            if (resource === undefined) {
              return yield* new NotFound({
                id: invite.targetOrgId,
                resourceType: "Org",
              });
            }

            const [project] = yield* repo.loadFacts([
              { id: invite.targetOrgId, type: "Project" },
            ]);

            if (
              project !== undefined &&
              !evaluate(lockedGrants, "project.read", project).allowed
            ) {
              yield* recordAudits([
                denial(
                  "org.invite",
                  subjectUserId(subject),
                  { id: resource.id, type: resource.type },
                  ["project:hidden"]
                ),
              ]);

              return yield* new NotFound({
                id: invite.targetOrgId,
                resourceType: "Org",
              });
            }

            const assignAction = assignActionForRole(invite.roleKey);

            if (assignAction === null) {
              return yield* new InviteRejected({
                reason: "invite-role-unknown",
              });
            }

            const inviteDecision = evaluate(
              lockedGrants,
              "org.invite",
              resource
            );

            if (!inviteDecision.allowed) {
              const failure = yield* Effect.flip(
                denyError(lockedGrants, resource, inviteDecision)
              );

              return yield* refuseWithAudit(
                [
                  denial(
                    "org.invite",
                    subjectUserId(subject),
                    { id: resource.id, type: resource.type },
                    inviteDecision.reasons
                  ),
                ],
                failure
              );
            }

            const context = { targetUserId: "pending-invite" };

            const assignDecision = evaluate(
              lockedGrants,
              assignAction,
              resource,
              context
            );

            if (!assignDecision.allowed) {
              const failure = yield* Effect.flip(
                denyError(lockedGrants, resource, assignDecision)
              );

              return yield* refuseWithAudit(
                [
                  denial(
                    assignAction,
                    subjectUserId(subject),
                    { id: resource.id, type: resource.type },
                    assignDecision.reasons
                  ),
                ],
                failure
              );
            }

            const revoked = yield* repo.revokeInvite(input.id);

            if (revoked) {
              yield* recordAudits([
                {
                  action: "org.invite",
                  after: { inviteId: input.id },
                  before: null,
                  decision: "allow",
                  reasons: inviteDecision.reasons,
                  resourceId: resource.id,
                  resourceType: "Org",
                  subjectId: subjectUserId(subject),
                },
                {
                  action: assignAction,
                  after: { inviteId: input.id },
                  before: null,
                  decision: "allow",
                  reasons: assignDecision.reasons,
                  resourceId: resource.id,
                  resourceType: "Org",
                  subjectId: subjectUserId(subject),
                },
              ]);
            }

            return revoked;
          })
        )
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
          return yield* refuseWithAudit(
            [
              denial(
                "delegation.create",
                subjectUserId(subject),
                { id: orgId, type: "Org" },
                decision.reasons
              ),
            ],
            yield* Effect.flip(denyError(lockedGrants, resource, decision))
          );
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
        Effect.gen(function* createAgentEffect() {
          const ownerUserId = yield* humanSubjectId();

          yield* checkAnchor(tenantId, "ledger");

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
      ).pipe(onRowsRefused);

    const revokeAgent = (id: string) =>
      withTenant(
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
            Arr.map(input.anchors, (anchor) =>
              Effect.gen(function* checkedAnchor() {
                const resource = yield* checkAnchor(
                  anchor.orgId,
                  anchor.hierarchy
                );

                const placement = Option.getOrUndefined(
                  Arr.findFirst(
                    resource.placements,
                    (item) => item.hierarchy === hierarchy(anchor.hierarchy)
                  )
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
            anchors: Arr.map(row.anchors, (anchor) => ({
              hierarchy: anchor.hierarchy,
              path: anchor.path,
            })),
            delegatingUserId: row.delegatingUserId,
            expiresAt: row.expiresAt,
            id: row.id,
            revokedAt: row.revokedAt,
          };
        })
      ).pipe(onRowsRefused);

    const revokeDelegation = (id: string) =>
      withTenant(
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
      ).pipe(onRowsRefused);

    const decideItems = Effect.fn("access.decideItems")(function* decideItems(
      items: Parameters<Access["Service"]["check"]>[0]
    ) {
      const resources = yield* repo.loadFacts(
        Arr.map(items, (item) => ({
          id: item.ref.id,
          type: item.ref.type,
        }))
      );

      const byKey = new Map(
        Arr.map(resources, (resource) => [
          `${resource.type}:${resource.id}`,
          resource,
        ])
      );

      return Arr.map(items, (item) =>
        evaluate(
          grants,
          item.action,
          byKey.get(`${item.ref.type}:${item.ref.id}`) ??
            placeholder(item.ref.id, item.ref.type),
          item.context
        )
      );
    });

    const service: Access["Service"] = {
      createInvite,
      listMembers,
      listPendingInvites,
      revokeInvite,
      approveApproval: (approvalId) =>
        withTenant(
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
          Effect.gen(function* checkItems() {
            const decisions = yield* decideItems(items);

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
      allowed: (items) => withTenant(decideItems(items)),
      createAgent,
      createAgentCredential,
      createDelegation,
      filter: (action) => Effect.succeed(model.scopeFilter(grants, action)),
      grants: Effect.succeed(grants),
      require: (action, ref) =>
        withTenant(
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
            Effect.gen(function* writeLocked() {
              if (ref.type === "Project") {
                yield* repo.loadFactsLocked([{ id: ref.id, type: "Org" }]);
              }

              const [loaded] = yield* repo.loadFactsLocked([
                { hierarchy: ref.hierarchy, id: ref.id, type: ref.type },
              ]);

              const lockedGrants = yield* compileForSubject(grants.subject);

              const resource = loaded ?? placeholder(ref.id, ref.type);

              if (action !== "org.seat.remove") {
                yield* refuseIfArchived([resource]);
              }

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

              const payloadJson =
                subject.type === "Agent"
                  ? yield* Schema.encodeEffect(
                      Schema.fromJsonString(Schema.Unknown)
                    )(payload ?? null).pipe(Effect.orDie)
                  : "";

              const gated = yield* agentApprovalGate({
                action,
                approvalId,
                context,
                payloadJson,
                resource: {
                  hierarchy: ref.hierarchy,
                  id: ref.id,
                  type: ref.type,
                },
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

    return service;
  }
);

export const AccessLive = Layer.effect(
  Access,
  Effect.gen(function* buildAccessLive() {
    const repo = yield* AccessRepo;
    const db = yield* Database;
    const random = yield* SecureRandom.SecureRandom;
    const digestService = yield* Digest.Digest;
    const mailer = yield* Mailer;

    const dispatch = <A, E, R>(
      run: (service: Access["Service"]) => Effect.Effect<A, E, R>
    ) =>
      Effect.gen(function* runForCurrentSubject() {
        const { subject, tenantId } = yield* CurrentSubject;

        const service = yield* makeAccessService(subject, tenantId).pipe(
          Effect.provideService(AccessRepo, repo),
          Effect.provideService(Database, db),
          Effect.provideService(SecureRandom.SecureRandom, random),
          Effect.provideService(Digest.Digest, digestService),
          Effect.provideService(Mailer, mailer)
        );

        return yield* run(service);
      });

    return Access.of({
      allowed: (items) => dispatch((service) => service.allowed(items)),
      approveApproval: (approvalId) =>
        dispatch((service) => service.approveApproval(approvalId)),
      check: (items) => dispatch((service) => service.check(items)),
      createAgent: (input) => dispatch((service) => service.createAgent(input)),
      createAgentCredential: (agentId) =>
        dispatch((service) => service.createAgentCredential(agentId)),
      createDelegation: (input) =>
        dispatch((service) => service.createDelegation(input)),
      createInvite: (input) =>
        dispatch((service) => service.createInvite(input)),
      filter: (action) => dispatch((service) => service.filter(action)),
      grants: dispatch((service) => service.grants),
      listMembers: dispatch((service) => service.listMembers),
      listPendingInvites: dispatch((service) => service.listPendingInvites),
      require: (action, ref) =>
        dispatch((service) => service.require(action, ref)),
      revokeAgent: (id) => dispatch((service) => service.revokeAgent(id)),
      revokeAgentCredential: (id) =>
        dispatch((service) => service.revokeAgentCredential(id)),
      revokeDelegation: (id) =>
        dispatch((service) => service.revokeDelegation(id)),
      revokeInvite: (input) =>
        dispatch((service) => service.revokeInvite(input)),
      write: (action, ref, context, payload, body) =>
        dispatch((service) =>
          service.write(action, ref, context, payload, body)
        ),
      writeMany: (action, refs, context, payload, body) =>
        dispatch((service) =>
          service.writeMany(action, refs, context, payload, body)
        ),
    });
  })
);
