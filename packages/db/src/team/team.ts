import type { DatabaseError } from "@ns-effect-ui/domain";
import {
  DatabaseError as DatabaseErrorValue,
  roles,
} from "@ns-effect-ui/domain";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { Context, DateTime, Effect, Layer } from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";

import { seats } from "../access/schema.ts";
import { currentTenantId, Database } from "../database.ts";
import { orgPaths, orgs, user } from "../schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseErrorValue({ cause });

export interface TeamSeatRow {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly roleKey: string;
  readonly orgId: string;
  readonly path: string;
  readonly inherited: boolean;
}

export interface TeamCandidateRow {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
}

export interface TeamRepoService {
  readonly ledgerPathFor: (
    orgId: string
  ) => Effect.Effect<string | null, DatabaseError>;
  readonly userInWorkspace: (
    userId: string
  ) => Effect.Effect<boolean, DatabaseError>;
  readonly listTeamSeats: (
    targetPath: string
  ) => Effect.Effect<readonly TeamSeatRow[], DatabaseError>;
  readonly listDirectLiveSeats: (
    orgId: string,
    userId: string
  ) => Effect.Effect<readonly { id: string; roleKey: string }[], DatabaseError>;
  readonly listCandidates: (
    targetPath: string
  ) => Effect.Effect<readonly TeamCandidateRow[], DatabaseError>;
  readonly insertSeat: (input: {
    readonly orgId: string;
    readonly userId: string;
    readonly roleKey: string;
  }) => Effect.Effect<void, DatabaseError>;
  readonly endDirectSeats: (
    orgId: string,
    userId: string
  ) => Effect.Effect<readonly string[], DatabaseError>;
}

const liveSeatCondition = (now: Date) => [
  sql`${seats.validFrom} <= ${now}`,
  or(isNull(seats.validTo), sql`${seats.validTo} > ${now}`),
  or(isNull(orgs.endsAt), sql`${orgs.endsAt} > ${now}`),
];

const inheritingRoles = Arr.filter(
  ["chair", "officer", "member"] as const,
  (role) =>
    Arr.contains(["subtree", "tree"], roles[role]?.["project.read"] ?? "self")
);

const onProjectCondition = (targetPath: string) =>
  or(
    eq(orgPaths.path, targetPath),
    and(
      inArray(seats.roleKey, inheritingRoles),
      sql`${targetPath} LIKE ${orgPaths.path} || '.%'`
    )
  );

export class TeamRepo extends Context.Service<TeamRepo, TeamRepoService>()(
  "db/TeamRepo"
) {
  static readonly layer = Layer.effect(
    TeamRepo,
    Effect.gen(function* makeTeamRepo() {
      const db = yield* Database;
      const random = yield* SecureRandom.SecureRandom;

      const ledgerPathFor = Effect.fn("db.teamLedgerPath")(
        function* ledgerPathFor(orgId: string) {
          const rows = yield* db
            .select({ path: orgPaths.path })
            .from(orgPaths)
            .where(
              and(eq(orgPaths.orgId, orgId), eq(orgPaths.hierarchy, "ledger"))
            )
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          return rows[0]?.path ?? null;
        }
      );

      const userInWorkspace = Effect.fn("db.teamUserInWorkspace")(
        function* userInWorkspaceEffect(userId: string) {
          const nowDate = DateTime.toDateUtc(yield* DateTime.now);

          const rows = yield* db
            .select({ id: seats.id })
            .from(seats)
            .innerJoin(
              orgs,
              and(eq(seats.tenantId, orgs.tenantId), eq(seats.orgId, orgs.id))
            )
            .where(and(eq(seats.userId, userId), ...liveSeatCondition(nowDate)))
            .limit(1)
            .pipe(Effect.mapError(toDatabaseError));

          return rows.length > 0;
        }
      );

      const listTeamSeats = Effect.fn("db.listTeamSeats")(
        function* listTeamSeats(targetPath: string) {
          const now = yield* DateTime.now;
          const nowDate = DateTime.toDateUtc(now);

          const rows = yield* db
            .select({
              email: user.email,
              name: user.name,
              orgId: seats.orgId,
              path: orgPaths.path,
              roleKey: seats.roleKey,
              userId: seats.userId,
            })
            .from(seats)
            .innerJoin(user, eq(seats.userId, user.id))
            .innerJoin(
              orgs,
              and(eq(seats.tenantId, orgs.tenantId), eq(seats.orgId, orgs.id))
            )
            .innerJoin(
              orgPaths,
              and(
                eq(seats.tenantId, orgPaths.tenantId),
                eq(seats.orgId, orgPaths.orgId),
                eq(orgPaths.hierarchy, "ledger")
              )
            )
            .where(
              and(...liveSeatCondition(nowDate), onProjectCondition(targetPath))
            )
            .orderBy(asc(user.email), asc(seats.userId), asc(seats.roleKey))
            .pipe(Effect.mapError(toDatabaseError));

          return Arr.map(rows, (row) => ({
            email: row.email,
            inherited: row.path !== targetPath,
            name: row.name,
            orgId: row.orgId,
            path: row.path,
            roleKey: row.roleKey,
            userId: row.userId,
          }));
        }
      );

      const listDirectLiveSeats = Effect.fn("db.listDirectLiveSeats")(
        function* listDirectLiveSeats(orgId: string, userId: string) {
          const now = yield* DateTime.now;
          const nowDate = DateTime.toDateUtc(now);

          const rows = yield* db
            .select({ id: seats.id, roleKey: seats.roleKey })
            .from(seats)
            .where(
              and(
                eq(seats.orgId, orgId),
                eq(seats.userId, userId),
                sql`${seats.validFrom} <= ${nowDate}`,
                or(isNull(seats.validTo), sql`${seats.validTo} > ${nowDate}`)
              )
            )
            .orderBy(asc(seats.roleKey))
            .pipe(Effect.mapError(toDatabaseError));

          return rows;
        }
      );

      const listCandidates = Effect.fn("db.listCandidates")(
        function* listCandidates(targetPath: string) {
          const now = yield* DateTime.now;
          const nowDate = DateTime.toDateUtc(now);

          const hasLiveSeat = db
            .select({ one: sql`1` })
            .from(seats)
            .innerJoin(
              orgs,
              and(eq(seats.tenantId, orgs.tenantId), eq(seats.orgId, orgs.id))
            )
            .where(
              and(eq(seats.userId, user.id), ...liveSeatCondition(nowDate))
            );

          const isTeamMember = db
            .select({ one: sql`1` })
            .from(seats)
            .innerJoin(
              orgs,
              and(eq(seats.tenantId, orgs.tenantId), eq(seats.orgId, orgs.id))
            )
            .innerJoin(
              orgPaths,
              and(
                eq(seats.tenantId, orgPaths.tenantId),
                eq(seats.orgId, orgPaths.orgId),
                eq(orgPaths.hierarchy, "ledger")
              )
            )
            .where(
              and(
                eq(seats.userId, user.id),
                ...liveSeatCondition(nowDate),
                onProjectCondition(targetPath)
              )
            );

          const rows = yield* db
            .selectDistinct({
              email: user.email,
              name: user.name,
              userId: user.id,
            })
            .from(user)
            .where(
              and(sql`EXISTS ${hasLiveSeat}`, sql`NOT EXISTS ${isTeamMember}`)
            )
            .orderBy(asc(user.email))
            .pipe(Effect.mapError(toDatabaseError));

          return rows;
        }
      );

      const insertSeat = Effect.fn("db.teamInsertSeat")(
        function* insertSeat(input: {
          readonly orgId: string;
          readonly userId: string;
          readonly roleKey: string;
        }) {
          const tenantId = yield* currentTenantId(db).pipe(
            Effect.mapError(toDatabaseError)
          );

          if (tenantId === undefined) {
            return yield* new DatabaseErrorValue({
              cause: new Error("tenant context missing"),
            });
          }

          const now = yield* DateTime.now;
          yield* db
            .insert(seats)
            .values({
              id: `seat-${yield* random.uuidV4()}`,
              orgId: input.orgId,
              roleKey: input.roleKey,
              tenantId,
              userId: input.userId,
              validFrom: DateTime.toDateUtc(now),
            })
            .pipe(Effect.mapError(toDatabaseError));

          return yield* Effect.void;
        }
      );

      const endDirectSeats = Effect.fn("db.teamEndDirectSeats")(
        function* endDirectSeats(orgId: string, userId: string) {
          const now = yield* DateTime.now;
          const nowDate = DateTime.toDateUtc(now);

          const rows = yield* db
            .update(seats)
            .set({
              validTo: sql`GREATEST(${nowDate}::timestamptz, ${seats.validFrom} + interval '1 millisecond')`,
            })
            .where(
              and(
                eq(seats.orgId, orgId),
                eq(seats.userId, userId),
                or(isNull(seats.validTo), sql`${seats.validTo} > ${nowDate}`)
              )
            )
            .returning({ id: seats.id })
            .pipe(Effect.mapError(toDatabaseError));

          return Arr.map(rows, (row) => row.id);
        }
      );

      return TeamRepo.of({
        endDirectSeats,
        insertSeat,
        ledgerPathFor,
        listCandidates,
        listDirectLiveSeats,
        listTeamSeats,
        userInWorkspace,
      });
    })
  );
}
