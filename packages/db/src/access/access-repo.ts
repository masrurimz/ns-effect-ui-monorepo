import type {
  AccessSubject,
  Delegation,
  Override,
  Placement,
  ResourceValue,
  ScopeFilter,
  Seat,
  WorkspaceSummary,
} from "@ns-effect-ui/domain";
import {
  DatabaseError,
  agentSubject,
  defaultPlace,
  hierarchy,
  path,
  placement,
  seatLive,
  userSubject,
} from "@ns-effect-ui/domain";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import {
  Context,
  DateTime,
  Effect,
  Layer,
  Option,
  Order,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";

import { user } from "../auth/schema.ts";
import { currentTenantId, Database } from "../database.ts";
import { invites, orgPaths, orgs } from "../orgs/schema.ts";
import { projects } from "../projects/schema.ts";
import { loadFacts } from "./access-facts.ts";
import {
  InviteLookupRow,
  TenantMemberRow,
  seatWindow,
  toOverride,
  toSeat,
} from "./access-rows.ts";
import type {
  InviteLookup,
  InviteRow,
  PendingInviteRow,
  TenantMemberSummary,
} from "./access-rows.ts";
import { placeName, selectOpenPlaces } from "./open-places.ts";
import type { OpenPlace } from "./open-places.ts";
import {
  accessDecisions,
  agentCredentials,
  agentDelegations,
  agents,
  approvals,
  roleOverrides,
  seats,
} from "./schema.ts";
import { scopeWhere } from "./scope-where.ts";

export interface AccessRef {
  readonly id: string;
  readonly type: string;
  readonly hierarchy?: string | undefined;
}

export type ApprovalRow = typeof approvals.$inferSelect;

export interface TenantMember {
  readonly tenantId: string;
  readonly orgId: string | null;
  readonly roleKey: string | null;
}

export interface AgentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly ownerUserId: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly disabledAt: Date | null;
}

export interface AgentCredentialRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly agentId: string;
  readonly tokenHash: string;
  readonly createdAt: Date;
  readonly disabledAt: Date | null;
}

export interface DelegationRecord extends Delegation {
  readonly id: string;
  readonly delegatingUserId: string;
}

export interface DelegationInput {
  readonly id: string;
  readonly tenantId: string;
  readonly agentId: string;
  readonly delegatingUserId: string;
  readonly allowedActions: readonly string[];
  readonly anchors: readonly Delegation["anchors"][number][];
  readonly expiresAt: Date;
}

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

export interface AccessRepoService {
  readonly loadSeats: (
    userId: string,
    lock?: boolean
  ) => Effect.Effect<readonly Seat[], DatabaseError>;
  readonly loadOverrides: (
    seats: readonly Seat[],
    lock?: boolean
  ) => Effect.Effect<readonly Override[], DatabaseError>;
  readonly loadFacts: (
    refs: readonly AccessRef[]
  ) => Effect.Effect<readonly ResourceValue[], DatabaseError>;
  readonly loadFactsLocked: (
    refs: readonly AccessRef[]
  ) => Effect.Effect<readonly ResourceValue[], DatabaseError>;
  readonly loadDelegations: (
    agentId: string
  ) => Effect.Effect<readonly Delegation[], DatabaseError>;
  readonly createAgent: (input: {
    readonly id: string;
    readonly tenantId: string;
    readonly ownerUserId: string;
    readonly name: string;
  }) => Effect.Effect<AgentRecord, DatabaseError>;
  readonly loadAgent: (
    agentId: string
  ) => Effect.Effect<Option.Option<AgentRecord>, DatabaseError>;
  readonly revokeAgent: (input: {
    readonly agentId: string;
    readonly ownerUserId: string;
    readonly tenantId: string;
  }) => Effect.Effect<boolean, DatabaseError>;
  readonly createAgentCredential: (input: {
    readonly id: string;
    readonly tenantId: string;
    readonly agentId: string;
    readonly tokenHash: string;
  }) => Effect.Effect<AgentCredentialRecord, DatabaseError>;
  readonly loadAgentCredentialByTokenHash: (
    tokenHash: string
  ) => Effect.Effect<Option.Option<AgentCredentialRecord>, DatabaseError>;
  readonly loadAgentCredentialById: (
    credentialId: string
  ) => Effect.Effect<Option.Option<AgentCredentialRecord>, DatabaseError>;
  readonly revokeAgentCredential: (input: {
    readonly credentialId: string;
    readonly ownerUserId: string;
    readonly tenantId: string;
  }) => Effect.Effect<boolean, DatabaseError>;
  readonly createDelegation: (
    input: DelegationInput
  ) => Effect.Effect<DelegationRecord, DatabaseError>;
  readonly loadDelegationById: (
    delegationId: string,
    agentId?: string
  ) => Effect.Effect<Option.Option<DelegationRecord>, DatabaseError>;
  readonly revokeDelegation: (input: {
    readonly delegationId: string;
    readonly delegatingUserId: string;
    readonly tenantId: string;
  }) => Effect.Effect<boolean, DatabaseError>;
  readonly createApproval: (input: {
    readonly id: string;
    readonly tenantId: string;
    readonly agentId: string;
    readonly delegationId: string;
    readonly action: string;
    readonly resourceType: string;
    readonly resourceId: string;
    readonly context: object;
    readonly digest: string;
    readonly hierarchy: string | undefined;
    readonly expiresAt: Date;
  }) => Effect.Effect<ApprovalRow, DatabaseError>;
  readonly loadApproval: (
    approvalId: string
  ) => Effect.Effect<Option.Option<ApprovalRow>, DatabaseError>;
  readonly loadActiveDelegationRecord: (
    agentId: string
  ) => Effect.Effect<Option.Option<DelegationRecord>, DatabaseError>;
  readonly setApprovalApprover: (input: {
    readonly approvalId: string;
    readonly approverId: string;
  }) => Effect.Effect<boolean, DatabaseError>;
  readonly consumeApproval: (input: {
    readonly approvalId: string;
  }) => Effect.Effect<boolean, DatabaseError>;
  readonly loadOrgIdByPath: (
    hierarchy: string,
    path: string
  ) => Effect.Effect<Option.Option<string>, DatabaseError>;
  readonly searchDelegations: (
    delegatingUserId: string
  ) => Effect.Effect<readonly Delegation[], DatabaseError>;
  readonly loadSubjects: (
    ids: readonly string[]
  ) => Effect.Effect<readonly AccessSubject[], DatabaseError>;
  readonly loadTenantMembers: (
    userId: string
  ) => Effect.Effect<readonly TenantMember[], DatabaseError>;
  readonly recordDecision: (input: {
    readonly id: string;
    readonly actorId: string;
    readonly actChain: readonly string[];
    readonly action: string;
    readonly subjectId: string;
    readonly resourceType: string;
    readonly resourceId: string | null;
    readonly decision: "allow" | "deny";
    readonly reasons: readonly string[];
    readonly before: unknown;
    readonly after: unknown;
    readonly approvalId: string | undefined;
  }) => Effect.Effect<void, DatabaseError>;
  readonly lockProjectRow: (
    orgId: string
  ) => Effect.Effect<boolean, DatabaseError>;
  readonly lookupInvite: (
    tokenHash: string
  ) => Effect.Effect<Option.Option<InviteLookup>, DatabaseError>;
  readonly lockInviteForAccept: (
    id: string
  ) => Effect.Effect<InviteRow | null, DatabaseError>;
  readonly insertSeat: (input: {
    readonly id: string;
    readonly orgId: string;
    readonly roleKey: string;
    readonly tenantId: string;
    readonly userId: string;
  }) => Effect.Effect<readonly { id: string }[], DatabaseError>;
  readonly markInviteUsed: (id: string) => Effect.Effect<void, DatabaseError>;
  readonly loadWorkspaces: (
    userId: string
  ) => Effect.Effect<readonly WorkspaceSummary[], DatabaseError>;
  readonly listMembersNear: (
    homePath: string
  ) => Effect.Effect<readonly TenantMemberSummary[], DatabaseError>;
  readonly listTenantMembers: Effect.Effect<
    readonly TenantMemberSummary[],
    DatabaseError
  >;
  readonly loadUserIdByEmail: (
    email: string
  ) => Effect.Effect<Option.Option<string>, DatabaseError>;
  readonly loadUserEmailById: (
    userId: string
  ) => Effect.Effect<Option.Option<string>, DatabaseError>;
  readonly loadUserEmailVerifiedById: (
    userId: string
  ) => Effect.Effect<Option.Option<boolean>, DatabaseError>;
  readonly loadUserNameById: (
    userId: string
  ) => Effect.Effect<Option.Option<string>, DatabaseError>;
  readonly loadInviteById: (
    id: string
  ) => Effect.Effect<Option.Option<InviteRow>, DatabaseError>;
  readonly countInvitesCreatedSince: (
    since: Date
  ) => Effect.Effect<number, DatabaseError>;
  readonly lockInviteEmail: (
    tenantId: string,
    email: string
  ) => Effect.Effect<void, DatabaseError>;
  readonly lockUserRow: (userId: string) => Effect.Effect<void, DatabaseError>;
  readonly loadOrgName: (
    orgId: string
  ) => Effect.Effect<Option.Option<string>, DatabaseError>;
  readonly insertInvite: (input: {
    readonly id: string;
    readonly tenantId: string;
    readonly targetOrgId: string;
    readonly roleKey: string;
    readonly invitedBy: string;
    readonly email: string;
    readonly tokenHash: string;
    readonly expiresAt: Date;
  }) => Effect.Effect<void, DatabaseError>;
  readonly listOpenPlaces: Effect.Effect<readonly OpenPlace[], DatabaseError>;
  readonly listPendingInvites: (
    scope: ScopeFilter
  ) => Effect.Effect<readonly PendingInviteRow[], DatabaseError>;
  readonly revokeInvite: (id: string) => Effect.Effect<boolean, DatabaseError>;
  readonly revokePendingByEmail: (
    email: string,
    targetOrgId: string
  ) => Effect.Effect<void, DatabaseError>;
}

export class AccessRepo extends Context.Service<
  AccessRepo,
  AccessRepoService
>()("db/AccessRepo") {
  static readonly layer = Layer.effect(
    AccessRepo,
    Effect.gen(function* makeAccessRepo() {
      const db = yield* Database;

      const loadSeats = Effect.fn("db.loadSeats")(function* loadSeats(
        userId: string,
        lock = false
      ) {
        const query = db
          .select({
            endsAt: orgs.endsAt,
            hierarchy: orgPaths.hierarchy,
            path: orgPaths.path,
            seat: seats,
          })
          .from(seats)
          .innerJoin(
            orgs,
            and(eq(seats.tenantId, orgs.tenantId), eq(seats.orgId, orgs.id))
          )
          .innerJoin(
            orgPaths,
            and(
              eq(seats.tenantId, orgPaths.tenantId),
              eq(seats.orgId, orgPaths.orgId)
            )
          )
          .where(eq(seats.userId, userId))
          .orderBy(asc(orgPaths.hierarchy), asc(orgPaths.path));

        const rows =
          lock === true
            ? yield* query.for("share", { of: seats })
            : yield* query;

        const grouped = new Map<
          string,
          {
            readonly endsAt: Date | null;
            readonly placements: Placement[];
            readonly row: typeof seats.$inferSelect;
          }
        >();

        for (const row of rows) {
          const current = grouped.get(row.seat.id);

          if (current === undefined) {
            grouped.set(row.seat.id, {
              endsAt: row.endsAt,
              placements: [placement(row.hierarchy, row.path)],
              row: row.seat,
            });
          } else {
            current.placements.push(placement(row.hierarchy, row.path));
          }
        }

        return Arr.map([...grouped.values()], ({ endsAt, placements, row }) =>
          toSeat(row, placements, endsAt)
        );
      }, Effect.mapError(toDatabaseError));

      const loadOverrides = Effect.fn("db.loadOverrides")(
        function* loadOverrides(seatList: readonly Seat[], lock = false) {
          const orgIds = [...new Set(Arr.map(seatList, (seat) => seat.orgId))];

          if (orgIds.length === 0) {
            return [];
          }

          const query = db
            .select()
            .from(roleOverrides)
            .where(inArray(roleOverrides.orgId, orgIds));

          const rows = lock === true ? yield* query.for("share") : yield* query;

          const filtered = Arr.filter(rows, (row) =>
            Arr.some(
              seatList,
              (seat) => seat.orgId === row.orgId && seat.role === row.roleKey
            )
          );

          return Arr.flatMap(filtered, (row) => {
            const override = toOverride(row);

            return override === undefined ? [] : [override];
          });
        },
        Effect.mapError(toDatabaseError)
      );

      const loadTenantMembers = Effect.fn("db.loadTenantMembers")(
        function* loadTenantMembers(userId: string) {
          const rows = yield* db.execute(
            sql`SELECT * FROM tenant_membership_rows_by_user(${userId})`
          );

          const decoded = yield* Schema.decodeUnknownEffect(
            Schema.Array(TenantMemberRow)
          )(rows.rows);

          const now = yield* DateTime.now;

          return Arr.flatMap(decoded, (row) =>
            row.valid_from === null ||
            seatLive(
              seatWindow({
                orgEndsAt: row.org_ends_at,
                validFrom: row.valid_from,
                validTo: row.valid_to,
              }),
              now
            )
              ? [
                  {
                    orgId: row.org_id,
                    roleKey: row.role_key,
                    tenantId: row.tenant_id,
                  },
                ]
              : []
          );
        },
        Effect.mapError(toDatabaseError)
      );

      const DelegationRow = Schema.Struct({
        allowedActions: Schema.Array(Schema.String),
        anchors: Schema.Array(
          Schema.Struct({ hierarchy: Schema.String, path: Schema.String })
        ),
        expiresAt: Schema.Date,
        revokedAt: Schema.NullOr(Schema.Date),
      });

      const toDelegation = (
        row: typeof agentDelegations.$inferSelect
      ): Effect.Effect<Delegation, DatabaseError> =>
        Effect.gen(function* toDelegationEffect() {
          const decoded = yield* Schema.decodeUnknownEffect(DelegationRow)({
            allowedActions: row.allowedActions,
            anchors: row.anchors,
            expiresAt: row.expiresAt,
            revokedAt: row.revokedAt,
          }).pipe(Effect.mapError(toDatabaseError));

          return {
            allowedActions: decoded.allowedActions,
            anchors: Arr.map(decoded.anchors, (anchor) => ({
              hierarchy: hierarchy(anchor.hierarchy),
              path: path(anchor.path),
            })),
            expiresAt: DateTime.makeUnsafe(decoded.expiresAt.toISOString()),
            revokedAt:
              decoded.revokedAt === null
                ? undefined
                : DateTime.makeUnsafe(decoded.revokedAt.toISOString()),
          };
        });

      const toDelegationRecord = (
        row: typeof agentDelegations.$inferSelect
      ): Effect.Effect<DelegationRecord, DatabaseError> =>
        Effect.gen(function* toDelegationRecordEffect() {
          return {
            ...(yield* toDelegation(row)),
            delegatingUserId: row.delegatingUserId,
            id: row.id,
          };
        });

      const loadDelegations = Effect.fn("db.loadDelegations")(
        function* loadDelegations(agentId: string) {
          const rows = yield* db
            .select({ delegation: agentDelegations })
            .from(agentDelegations)
            .innerJoin(
              agents,
              and(
                eq(agents.tenantId, agentDelegations.tenantId),
                eq(agents.id, agentDelegations.agentId),
                eq(agents.ownerUserId, agentDelegations.delegatingUserId)
              )
            )
            .where(
              and(
                eq(agentDelegations.agentId, agentId),
                isNull(agentDelegations.revokedAt),
                gt(agentDelegations.expiresAt, sql`now()`)
              )
            )
            .orderBy(desc(agentDelegations.createdAt))
            .for("share", { of: agentDelegations })
            .pipe(Effect.mapError(toDatabaseError));

          return yield* Effect.all(
            Arr.map(rows, ({ delegation }) => toDelegation(delegation))
          );
        }
      );

      const searchDelegations = Effect.fn("db.searchDelegations")(
        function* searchDelegations(delegatingUserId: string) {
          const rows = yield* db
            .select({ delegation: agentDelegations })
            .from(agentDelegations)
            .innerJoin(
              agents,
              and(
                eq(agents.tenantId, agentDelegations.tenantId),
                eq(agents.id, agentDelegations.agentId),
                eq(agents.ownerUserId, agentDelegations.delegatingUserId)
              )
            )
            .where(
              and(
                eq(agentDelegations.delegatingUserId, delegatingUserId),
                eq(agents.ownerUserId, delegatingUserId),
                isNull(agentDelegations.revokedAt),
                gt(agentDelegations.expiresAt, sql`now()`)
              )
            )
            .orderBy(desc(agentDelegations.createdAt))
            .pipe(Effect.mapError(toDatabaseError));

          return yield* Effect.all(
            Arr.map(rows, ({ delegation }) => toDelegation(delegation))
          );
        }
      );

      const createAgent = Effect.fn("db.createAgent")(
        function* createAgent(input: {
          readonly id: string;
          readonly tenantId: string;
          readonly ownerUserId: string;
          readonly name: string;
        }) {
          const [row] = yield* db
            .insert(agents)
            .values({
              id: input.id,
              name: input.name,
              ownerUserId: input.ownerUserId,
              tenantId: input.tenantId,
            })
            .returning()
            .pipe(Effect.mapError(toDatabaseError));

          if (row === undefined) {
            return yield* new DatabaseError({
              cause: new Error("agent creation returned no row"),
            });
          }

          return row;
        }
      );

      const loadAgent = Effect.fn("db.loadAgent")(function* loadAgent(
        agentId: string
      ) {
        const [row] = yield* db
          .select()
          .from(agents)
          .where(eq(agents.id, agentId))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        return row === undefined ? Option.none() : Option.some(row);
      });

      const revokeAgent = Effect.fn("db.revokeAgent")(
        function* revokeAgent(input: {
          readonly agentId: string;
          readonly ownerUserId: string;
          readonly tenantId: string;
        }) {
          const now = DateTime.toDateUtc(yield* DateTime.now);

          const rows = yield* db
            .update(agents)
            .set({ disabledAt: now })
            .where(
              and(
                eq(agents.id, input.agentId),
                eq(agents.tenantId, input.tenantId),
                eq(agents.ownerUserId, input.ownerUserId),
                isNull(agents.disabledAt)
              )
            )
            .returning({ id: agents.id })
            .pipe(Effect.mapError(toDatabaseError));

          if (rows.length === 0) {
            return false;
          }

          yield* db
            .update(agentCredentials)
            .set({ disabledAt: now })
            .where(
              and(
                eq(agentCredentials.agentId, input.agentId),
                eq(agentCredentials.tenantId, input.tenantId),
                isNull(agentCredentials.disabledAt)
              )
            )
            .pipe(Effect.mapError(toDatabaseError));

          return true;
        }
      );

      const createAgentCredential = Effect.fn("db.createAgentCredential")(
        function* createAgentCredential(input: {
          readonly id: string;
          readonly tenantId: string;
          readonly agentId: string;
          readonly tokenHash: string;
        }) {
          const [row] = yield* db
            .insert(agentCredentials)
            .values({
              agentId: input.agentId,
              id: input.id,
              tenantId: input.tenantId,
              tokenHash: input.tokenHash,
            })
            .returning()
            .pipe(Effect.mapError(toDatabaseError));

          if (row === undefined) {
            return yield* new DatabaseError({
              cause: new Error("agent credential creation returned no row"),
            });
          }

          return row;
        }
      );

      const loadAgentCredentialByTokenHash = Effect.fn(
        "db.loadAgentCredentialByTokenHash"
      )(function* loadAgentCredentialByTokenHash(tokenHash: string) {
        const [row] = yield* db
          .select()
          .from(agentCredentials)
          .where(eq(agentCredentials.tokenHash, tokenHash))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        return row === undefined ? Option.none() : Option.some(row);
      });

      const loadAgentCredentialById = Effect.fn("db.loadAgentCredentialById")(
        function* loadAgentCredentialById(credentialId: string) {
          const [row] = yield* db
            .select()
            .from(agentCredentials)
            .where(eq(agentCredentials.id, credentialId))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          return row === undefined ? Option.none() : Option.some(row);
        }
      );

      const revokeAgentCredential = Effect.fn("db.revokeAgentCredential")(
        function* revokeAgentCredential(input: {
          readonly credentialId: string;
          readonly ownerUserId: string;
          readonly tenantId: string;
        }) {
          const rows = yield* db
            .execute(
              sql`UPDATE agent_credentials ac SET disabled_at = now() FROM agents a WHERE ac.id = ${input.credentialId} AND ac.tenant_id = ${input.tenantId} AND a.tenant_id = ac.tenant_id AND a.id = ac.agent_id AND a.owner_user_id = ${input.ownerUserId} AND ac.disabled_at IS NULL RETURNING ac.id`
            )
            .pipe(Effect.mapError(toDatabaseError));

          return rows.rows.length === 1;
        }
      );

      const createDelegation = Effect.fn("db.createDelegation")(
        function* createDelegation(input: DelegationInput) {
          const [row] = yield* db
            .insert(agentDelegations)
            .values({
              agentId: input.agentId,
              allowedActions: [...input.allowedActions],
              anchors: Arr.map(input.anchors, (anchor) => ({
                hierarchy: anchor.hierarchy,
                path: anchor.path,
              })),
              delegatingUserId: input.delegatingUserId,
              expiresAt: input.expiresAt,
              id: input.id,
              tenantId: input.tenantId,
            })
            .returning()
            .pipe(Effect.mapError(toDatabaseError));

          if (row === undefined) {
            return yield* new DatabaseError({
              cause: new Error("delegation creation returned no row"),
            });
          }

          return yield* toDelegationRecord(row);
        }
      );

      const loadDelegationById = Effect.fn("db.loadDelegationById")(
        function* loadDelegationById(delegationId: string, agentId?: string) {
          const [row] = yield* db
            .select()
            .from(agentDelegations)
            .where(
              agentId === undefined
                ? eq(agentDelegations.id, delegationId)
                : and(
                    eq(agentDelegations.id, delegationId),
                    eq(agentDelegations.agentId, agentId)
                  )
            )
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          return row === undefined
            ? Option.none()
            : Option.some(yield* toDelegationRecord(row));
        }
      );

      const loadOrgIdByPath = Effect.fn("db.loadOrgIdByPath")(
        function* loadOrgIdByPath(hierarchyName: string, orgPath: string) {
          const [row] = yield* db
            .select({ orgId: orgPaths.orgId })
            .from(orgPaths)
            .where(
              and(
                eq(orgPaths.hierarchy, hierarchyName),
                eq(orgPaths.path, orgPath)
              )
            )
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          return row === undefined ? Option.none() : Option.some(row.orgId);
        }
      );

      const revokeDelegation = Effect.fn("db.revokeDelegation")(
        function* revokeDelegation(input: {
          readonly delegationId: string;
          readonly delegatingUserId: string;
          readonly tenantId: string;
        }) {
          const rows = yield* db
            .update(agentDelegations)
            .set({ revokedAt: DateTime.toDateUtc(yield* DateTime.now) })
            .where(
              and(
                eq(agentDelegations.id, input.delegationId),
                eq(agentDelegations.tenantId, input.tenantId),
                eq(agentDelegations.delegatingUserId, input.delegatingUserId),
                isNull(agentDelegations.revokedAt)
              )
            )
            .returning({ id: agentDelegations.id })
            .pipe(Effect.mapError(toDatabaseError));

          return rows.length === 1;
        }
      );

      const loadActiveDelegationRecord = Effect.fn(
        "db.loadActiveDelegationRecord"
      )(function* loadActiveDelegationRecord(agentId: string) {
        const rows = yield* db
          .select({ delegation: agentDelegations })
          .from(agentDelegations)
          .innerJoin(
            agents,
            and(
              eq(agents.tenantId, agentDelegations.tenantId),
              eq(agents.id, agentDelegations.agentId),
              eq(agents.ownerUserId, agentDelegations.delegatingUserId)
            )
          )
          .where(
            and(
              eq(agentDelegations.agentId, agentId),
              isNull(agentDelegations.revokedAt),
              gt(agentDelegations.expiresAt, sql`now()`)
            )
          )
          .orderBy(desc(agentDelegations.createdAt))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        const [row] = rows;

        return row === undefined
          ? Option.none()
          : Option.some(yield* toDelegationRecord(row.delegation));
      });

      const createApproval = Effect.fn("db.createApproval")(
        function* createApproval(input: {
          readonly id: string;
          readonly tenantId: string;
          readonly agentId: string;
          readonly delegationId: string;
          readonly action: string;
          readonly resourceType: string;
          readonly resourceId: string;
          readonly context: object;
          readonly digest: string;
          readonly hierarchy: string | undefined;
          readonly expiresAt: Date;
        }) {
          const [row] = yield* db
            .insert(approvals)
            .values({
              action: input.action,
              agentId: input.agentId,
              delegationId: input.delegationId,
              context: input.context,
              digest: input.digest,
              expiresAt: input.expiresAt,
              hierarchy: input.hierarchy,
              id: input.id,
              resourceId: input.resourceId,
              resourceType: input.resourceType,
              tenantId: input.tenantId,
            })
            .returning()
            .pipe(Effect.mapError(toDatabaseError));

          if (row === undefined) {
            return yield* new DatabaseError({
              cause: new Error("approval creation returned no row"),
            });
          }

          return row;
        }
      );

      const loadApproval = Effect.fn("db.loadApproval")(function* loadApproval(
        approvalId: string
      ) {
        const [row] = yield* db
          .select()
          .from(approvals)
          .where(eq(approvals.id, approvalId))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        return row === undefined ? Option.none() : Option.some(row);
      });

      const setApprovalApprover = Effect.fn("db.setApprovalApprover")(
        function* setApprovalApprover(input: {
          readonly approvalId: string;
          readonly approverId: string;
        }) {
          const rows = yield* db
            .update(approvals)
            .set({ approverId: input.approverId })
            .where(
              and(
                eq(approvals.id, input.approvalId),
                eq(approvals.status, "pending"),
                isNull(approvals.approverId)
              )
            )
            .returning({ id: approvals.id })
            .pipe(Effect.mapError(toDatabaseError));

          return rows.length === 1;
        }
      );

      const consumeApproval = Effect.fn("db.consumeApproval")(
        function* consumeApproval(input: { readonly approvalId: string }) {
          const rows = yield* db
            .update(approvals)
            .set({
              consumedAt: DateTime.toDateUtc(yield* DateTime.now),
              status: "consumed",
            })
            .where(
              and(
                eq(approvals.id, input.approvalId),
                eq(approvals.status, "pending")
              )
            )
            .returning({ id: approvals.id })
            .pipe(Effect.mapError(toDatabaseError));

          return rows.length === 1;
        }
      );

      const loadSubjects = Effect.fn("db.loadSubjects")(function* loadSubjects(
        ids: readonly string[]
      ) {
        if (ids.length === 0) {
          return [];
        }

        const uniqueIds = [...new Set(ids)];

        const userRows = yield* db
          .select({ id: user.id })
          .from(user)
          .where(inArray(user.id, uniqueIds));

        const userIds = new Set(Arr.map(userRows, (row) => row.id));

        const agentRows = yield* db
          .select({ id: agents.id, ownerUserId: agents.ownerUserId })
          .from(agents)
          .where(inArray(agents.id, uniqueIds));

        const ownerByAgent = new Map(
          Arr.map(agentRows, (row) => [row.id, row.ownerUserId])
        );

        return Arr.flatMap(uniqueIds, (id) => {
          const ownerUserId = ownerByAgent.get(id);

          if (ownerUserId !== undefined) {
            return [agentSubject(id, ownerUserId)];
          }

          return userIds.has(id) ? [userSubject(id)] : [];
        });
      }, Effect.mapError(toDatabaseError));

      const recordDecision = Effect.fn("db.recordDecision")(
        function* recordDecision(input: {
          readonly id: string;
          readonly actorId: string;
          readonly actChain: readonly string[];
          readonly action: string;
          readonly subjectId: string;
          readonly resourceType: string;
          readonly resourceId: string | null;
          readonly decision: "allow" | "deny";
          readonly reasons: readonly string[];
          readonly before: unknown;
          readonly after: unknown;
          readonly approvalId: string | undefined;
        }) {
          const tenantId = yield* currentTenantId(db).pipe(
            Effect.mapError(toDatabaseError)
          );

          if (tenantId === null || tenantId === undefined || tenantId === "") {
            return yield* new DatabaseError({
              cause: new Error("tenant context missing"),
            });
          }

          yield* db
            .insert(accessDecisions)
            .values({
              actChain: [...input.actChain],
              action: input.action,
              actorId: input.actorId,
              after: input.after ?? null,
              approvalId: input.approvalId ?? null,
              before: input.before ?? null,
              decision: input.decision,
              id: input.id,
              reasons: [...input.reasons],
              resourceId: input.resourceId,
              resourceType: input.resourceType,
              subjectId: input.subjectId,
              tenantId,
            })
            .pipe(Effect.mapError(toDatabaseError));

          return yield* Effect.void;
        }
      );

      const lookupInvite = Effect.fn("db.lookupInvite")(function* lookupInvite(
        tokenHash: string
      ) {
        const rows = yield* db.execute(
          sql`SELECT * FROM invite_by_token(${tokenHash})`
        );

        const [first] = rows.rows;

        if (first === undefined) {
          return Option.none();
        }

        const decoded =
          yield* Schema.decodeUnknownEffect(InviteLookupRow)(first);

        return Option.some({
          email: decoded.email,
          expiresAt: decoded.expires_at,
          id: decoded.id,
          inviterUserId: decoded.inviter_user_id,
          orgId: decoded.org_id,
          revokedAt: decoded.revoked_at,
          roleKey: decoded.role_key,
          tenantId: decoded.tenant_id,
          usedAt: decoded.used_at,
        });
      }, Effect.mapError(toDatabaseError));

      const lockInviteForAccept = Effect.fn("db.lockInviteForAccept")(
        function* lockInviteForAccept(id: string) {
          const rows = yield* db
            .select()
            .from(invites)
            .where(eq(invites.id, id))
            .for("update")
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          if (row === undefined) {
            return null;
          }

          return {
            email: row.email,
            expiresAt: row.expiresAt,
            id: row.id,
            invitedBy: row.invitedBy,
            revokedAt: row.revokedAt,
            roleKey: row.roleKey,
            targetOrgId: row.targetOrgId,
            tenantId: row.tenantId,
            usedAt: row.usedAt,
          };
        }
      );

      const insertSeat = Effect.fn("db.insertSeat")(
        function* insertSeat(input: {
          readonly id: string;
          readonly orgId: string;
          readonly roleKey: string;
          readonly tenantId: string;
          readonly userId: string;
        }) {
          return yield* db
            .insert(seats)
            .values({
              id: input.id,
              orgId: input.orgId,
              roleKey: input.roleKey,
              tenantId: input.tenantId,
              userId: input.userId,
            })
            .returning({ id: seats.id })
            .pipe(Effect.mapError(toDatabaseError));
        }
      );

      const markInviteUsed = Effect.fn("db.markInviteUsed")(
        function* markInviteUsed(id: string) {
          yield* db
            .update(invites)
            .set({ usedAt: DateTime.toDateUtc(yield* DateTime.now) })
            .where(eq(invites.id, id))
            .pipe(Effect.mapError(toDatabaseError));
        }
      );

      const loadWorkspaces = Effect.fn("db.loadWorkspaces")(
        function* loadWorkspaces(userId: string) {
          const members = yield* loadTenantMembers(userId);

          const byTenant = new Map<string, typeof members>();

          for (const member of members) {
            const group = byTenant.get(member.tenantId) ?? [];
            group.push(member);
            byTenant.set(member.tenantId, group);
          }

          const workspaces: WorkspaceSummary[] = [];

          for (const [tenantId, group] of byTenant) {
            const places = yield* db
              .withTenant(
                tenantId,
                db
                  .select({
                    hue: orgs.hue,
                    id: orgs.id,
                    name: orgs.name,
                    path: orgPaths.path,
                  })
                  .from(orgs)
                  .leftJoin(
                    orgPaths,
                    and(
                      eq(orgPaths.orgId, orgs.id),
                      eq(orgPaths.hierarchy, "ledger")
                    )
                  )
              )
              .pipe(Effect.mapError(toDatabaseError));

            const placeById = new Map(
              Arr.map(places, (place) => [place.id, place] as const)
            );

            const chosen = defaultPlace(
              Arr.flatMap(group, (member) =>
                member.orgId === null
                  ? []
                  : [
                      {
                        ledgerPath: placeById.get(member.orgId)?.path ?? null,
                        orgId: member.orgId,
                        roleKey: member.roleKey ?? "",
                      },
                    ]
              )
            );

            const root =
              placeById.get(tenantId) ??
              placeById.get(chosen?.orgId ?? tenantId);

            workspaces.push({
              hue: root?.hue ?? null,
              name: root?.name ?? tenantId,
              roleKey: chosen?.roleKey ?? "",
              tenantId,
            });
          }

          return Arr.sort(
            workspaces,
            Order.mapInput(
              Order.make<string>((a, b) => Str.localeCompare(b)(a)),
              (workspace: WorkspaceSummary) => workspace.tenantId
            )
          );
        }
      );

      const listMembersWithin = Effect.fn("db.listMembersWithin")(
        function* listMembersWithinEffect(homePath?: string) {
          const rows = yield* db
            .select({
              email: user.email,
              name: user.name,
              orgEndsAt: orgs.endsAt,
              roleKey: seats.roleKey,
              userId: seats.userId,
              validFrom: seats.validFrom,
              validTo: seats.validTo,
            })
            .from(seats)
            .innerJoin(user, eq(seats.userId, user.id))
            .innerJoin(
              orgs,
              and(eq(seats.tenantId, orgs.tenantId), eq(seats.orgId, orgs.id))
            )
            .leftJoin(
              orgPaths,
              and(
                eq(seats.tenantId, orgPaths.tenantId),
                eq(seats.orgId, orgPaths.orgId),
                eq(orgPaths.hierarchy, "ledger")
              )
            )
            .where(
              homePath === undefined
                ? undefined
                : sql`(${orgPaths.path} = ${homePath} OR ${orgPaths.path} LIKE ${homePath} || '.%' OR ${homePath} LIKE ${orgPaths.path} || '.%')`
            )
            .orderBy(
              asc(user.email),
              sql`array_length(string_to_array(${orgPaths.path}, '.'), 1)`
            )
            .pipe(Effect.mapError(toDatabaseError));

          const now = yield* DateTime.now;

          const live = Arr.filter(rows, (row) =>
            seatLive(seatWindow(row), now)
          );

          return Arr.map(
            Arr.dedupeWith(live, (a, b) => a.userId === b.userId),
            (row) => ({
              email: row.email,
              name: row.name,
              roleKey: row.roleKey,
              userId: row.userId,
            })
          );
        }
      );

      const listMembersNear = (homePath: string) => listMembersWithin(homePath);

      const listTenantMembers = listMembersWithin();

      const loadUserIdByEmail = Effect.fn("db.loadUserIdByEmail")(
        function* loadUserIdByEmailEffect(email: string) {
          const rows = yield* db
            .select({ id: user.id })
            .from(user)
            .where(sql`lower(${user.email}) = ${email}`)
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          return row === undefined ? Option.none() : Option.some(row.id);
        }
      );

      const loadUserEmailById = Effect.fn("db.loadUserEmailById")(
        function* loadUserEmailByIdEffect(userId: string) {
          const rows = yield* db
            .select({ email: user.email })
            .from(user)
            .where(eq(user.id, userId))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          return row === undefined ? Option.none() : Option.some(row.email);
        }
      );

      const loadUserEmailVerifiedById = Effect.fn(
        "db.loadUserEmailVerifiedById"
      )(function* loadUserEmailVerifiedByIdEffect(userId: string) {
        const rows = yield* db
          .select({ emailVerified: user.emailVerified })
          .from(user)
          .where(eq(user.id, userId))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        const [row] = rows;

        return row === undefined
          ? Option.none()
          : Option.some(row.emailVerified);
      });

      const loadUserNameById = Effect.fn("db.loadUserNameById")(
        function* loadUserNameByIdEffect(userId: string) {
          const rows = yield* db
            .select({ name: user.name })
            .from(user)
            .where(eq(user.id, userId))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          return row === undefined ? Option.none() : Option.some(row.name);
        }
      );

      const loadInviteById = Effect.fn("db.loadInviteById")(
        function* loadInviteByIdEffect(id: string) {
          const rows = yield* db
            .select()
            .from(invites)
            .where(eq(invites.id, id))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          if (row === undefined) {
            return Option.none();
          }

          return Option.some({
            email: row.email,
            expiresAt: row.expiresAt,
            id: row.id,
            invitedBy: row.invitedBy,
            revokedAt: row.revokedAt,
            roleKey: row.roleKey,
            targetOrgId: row.targetOrgId,
            tenantId: row.tenantId,
            usedAt: row.usedAt,
          });
        }
      );

      const countInvitesCreatedSince = Effect.fn("db.countInvitesCreatedSince")(
        function* countInvitesCreatedSinceEffect(since: Date) {
          const rows = yield* db
            .select({ value: sql<number>`count(*)::int` })
            .from(invites)
            .where(gt(invites.createdAt, since))
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          return row?.value ?? 0;
        }
      );

      const lockInviteEmail = Effect.fn("db.lockInviteEmail")(
        function* lockInviteEmailEffect(tenantId: string, email: string) {
          yield* db
            .execute(
              sql`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:${email}`}))`
            )
            .pipe(Effect.mapError(toDatabaseError));
        }
      );

      const lockProjectRow = Effect.fn("db.lockProjectRow")(
        function* lockProjectRowEffect(orgId: string) {
          const [row] = yield* db
            .select({ archivedAt: projects.archivedAt })
            .from(projects)
            .where(eq(projects.orgId, orgId))
            .for("share")
            .pipe(Effect.mapError(toDatabaseError));

          return row !== undefined && row.archivedAt !== null;
        }
      );

      const lockUserRow = Effect.fn("db.lockUserRow")(
        function* lockUserRowEffect(userId: string) {
          yield* db
            .select({ id: user.id })
            .from(user)
            .where(eq(user.id, userId))
            .for("update")
            .pipe(Effect.mapError(toDatabaseError));
        }
      );

      const loadOrgName = Effect.fn("db.loadOrgName")(
        function* loadOrgNameEffect(targetOrgId: string) {
          const rows = yield* db
            .select({ name: orgs.name })
            .from(orgs)
            .where(eq(orgs.id, targetOrgId))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = rows;

          return row?.name === null || row === undefined
            ? Option.none()
            : Option.some(row.name);
        }
      );

      const insertInvite = Effect.fn("db.insertInvite")(
        function* insertInviteEffect(input: {
          readonly id: string;
          readonly tenantId: string;
          readonly targetOrgId: string;
          readonly roleKey: string;
          readonly invitedBy: string;
          readonly email: string;
          readonly tokenHash: string;
          readonly expiresAt: Date;
        }) {
          yield* db
            .insert(invites)
            .values({
              email: input.email,
              expiresAt: input.expiresAt,
              id: input.id,
              invitedBy: input.invitedBy,
              roleKey: input.roleKey,
              targetOrgId: input.targetOrgId,
              tenantId: input.tenantId,
              tokenHash: input.tokenHash,
            })
            .pipe(Effect.mapError(toDatabaseError));
        }
      );

      const listPendingInvites = Effect.fn("db.listPendingInvites")(
        function* listPendingInvitesEffect(scope: ScopeFilter) {
          const now = DateTime.toDateUtc(yield* DateTime.now);

          const rows = yield* db
            .select({
              email: invites.email,
              expiresAt: invites.expiresAt,
              id: invites.id,
              place: placeName,
              roleKey: invites.roleKey,
            })
            .from(invites)
            .innerJoin(
              orgs,
              and(
                eq(orgs.tenantId, invites.tenantId),
                eq(orgs.id, invites.targetOrgId)
              )
            )
            .where(
              and(
                isNull(invites.usedAt),
                isNull(invites.revokedAt),
                gt(invites.expiresAt, now),
                scopeWhere(invites, scope)
              )
            )
            .orderBy(asc(invites.createdAt), asc(invites.id))
            .pipe(Effect.mapError(toDatabaseError));

          return rows;
        }
      );

      const revokeInvite = Effect.fn("db.revokeInvite")(
        function* revokeInviteEffect(id: string) {
          const now = DateTime.toDateUtc(yield* DateTime.now);

          const rows = yield* db
            .update(invites)
            .set({ revokedAt: now })
            .where(
              and(
                eq(invites.id, id),
                isNull(invites.usedAt),
                isNull(invites.revokedAt)
              )
            )
            .returning({ id: invites.id })
            .pipe(Effect.mapError(toDatabaseError));

          return rows.length > 0;
        }
      );

      const revokePendingByEmail = Effect.fn("db.revokePendingByEmail")(
        function* revokePendingByEmailEffect(
          email: string,
          targetOrgId: string
        ) {
          const now = DateTime.toDateUtc(yield* DateTime.now);

          yield* db
            .update(invites)
            .set({ revokedAt: now })
            .where(
              and(
                eq(invites.email, email),
                isNull(invites.usedAt),
                isNull(invites.revokedAt),
                or(
                  eq(invites.targetOrgId, targetOrgId),
                  lt(invites.expiresAt, now)
                )
              )
            )
            .pipe(Effect.mapError(toDatabaseError));
        }
      );

      return AccessRepo.of({
        consumeApproval,
        createAgent,
        createAgentCredential,
        createApproval,
        createDelegation,
        insertSeat,
        loadActiveDelegationRecord,
        loadAgent,
        loadAgentCredentialById,
        loadAgentCredentialByTokenHash,
        loadApproval,
        loadDelegationById,
        loadDelegations,
        loadFacts: (refs) => loadFacts(db, refs, false),
        loadFactsLocked: (refs) => loadFacts(db, refs, true),
        loadOrgIdByPath,
        loadOverrides,
        loadSeats,
        loadSubjects,
        insertInvite,
        listOpenPlaces: selectOpenPlaces(db),
        listPendingInvites,
        listMembersNear,
        listTenantMembers,
        loadOrgName,
        loadTenantMembers,
        countInvitesCreatedSince,
        loadInviteById,
        loadUserEmailById,
        loadUserEmailVerifiedById,
        loadUserIdByEmail,
        loadUserNameById,
        lockInviteEmail,
        lockUserRow,
        loadWorkspaces,
        lockInviteForAccept,
        lockProjectRow,
        lookupInvite,
        markInviteUsed,
        recordDecision,
        revokeInvite,
        revokePendingByEmail,
        revokeAgent,
        revokeAgentCredential,
        revokeDelegation,
        searchDelegations,
        setApprovalApprover,
      });
    })
  );

  static layerTest(
    facts: {
      readonly seats?: readonly Seat[];
      readonly overrides?: readonly Override[];
      readonly resources?: readonly ResourceValue[];
    } = {}
  ): Layer.Layer<AccessRepo> {
    const match = (refs: readonly AccessRef[]) =>
      Arr.filter(facts.resources ?? [], (resource) =>
        Arr.some(
          refs,
          (ref) => ref.id === resource.id && ref.type === resource.type
        )
      );

    return Layer.succeed(AccessRepo, {
      consumeApproval: () => Effect.succeed(false),
      createAgent: () =>
        Effect.die(new Error("repository not available in test layer")),
      createAgentCredential: () =>
        Effect.die(new Error("repository not available in test layer")),
      createApproval: () =>
        Effect.die(new Error("repository not available in test layer")),
      createDelegation: () =>
        Effect.die(new Error("repository not available in test layer")),
      insertSeat: () => Effect.succeed([]),
      loadActiveDelegationRecord: () => Effect.succeedNone,
      loadAgent: () => Effect.succeedNone,
      loadAgentCredentialById: () => Effect.succeedNone,
      loadAgentCredentialByTokenHash: () => Effect.succeedNone,
      loadApproval: () => Effect.succeedNone,
      loadDelegationById: () => Effect.succeedNone,
      loadDelegations: () => Effect.succeed([]),
      loadFacts: (refs) => Effect.succeed(match(refs)),
      loadFactsLocked: (refs) => Effect.succeed(match(refs)),
      loadOrgIdByPath: () => Effect.succeedNone,
      loadOverrides: () => Effect.succeed(facts.overrides ?? []),
      loadSeats: () => Effect.succeed(facts.seats ?? []),
      loadSubjects: () => Effect.succeed([]),
      insertInvite: () => Effect.void,
      listOpenPlaces: Effect.succeed([]),
      listPendingInvites: () => Effect.succeed([]),
      listMembersNear: () => Effect.succeed([]),
      listTenantMembers: Effect.succeed([]),
      loadOrgName: () => Effect.succeedNone,
      loadTenantMembers: () => Effect.succeed([]),
      countInvitesCreatedSince: () => Effect.succeed(0),
      loadInviteById: () => Effect.succeedNone,
      loadUserEmailById: () => Effect.succeedNone,
      loadUserEmailVerifiedById: () => Effect.succeedNone,
      loadUserNameById: () => Effect.succeedNone,
      lockInviteEmail: () => Effect.void,
      lockUserRow: () => Effect.void,
      loadUserIdByEmail: () => Effect.succeedNone,
      loadWorkspaces: () => Effect.succeed([]),
      lockInviteForAccept: () => Effect.succeed(null),
      lockProjectRow: () => Effect.succeed(false),
      lookupInvite: () => Effect.succeedNone,
      markInviteUsed: () => Effect.void,
      recordDecision: () => Effect.void,
      revokeInvite: () => Effect.succeed(false),
      revokePendingByEmail: () => Effect.void,
      revokeAgent: () => Effect.succeed(false),
      revokeAgentCredential: () => Effect.succeed(false),
      revokeDelegation: () => Effect.succeed(false),
      searchDelegations: () => Effect.succeed([]),
      setApprovalApprover: () => Effect.succeed(false),
    });
  }
}
