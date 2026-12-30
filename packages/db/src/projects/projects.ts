import type {
  DatabaseError,
  Hue,
  ProjectSummary,
  ScopeFilter,
} from "@ns-effect-ui/domain";
import {
  DatabaseError as DatabaseErrorValue,
  ValidationError,
} from "@ns-effect-ui/domain";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Context, DateTime, Effect, Layer } from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";
import * as Str from "effect/String";

import { seats } from "../access/schema.ts";
import { scopeWhere } from "../access/scope-where.ts";
import { currentTenantId, Database } from "../database.ts";
import { orgs, orgPaths } from "../orgs/schema.ts";
import { projects } from "./schema.ts";
import {
  listScopedSummaries,
  loadSummariesByIds,
  summaryBase,
} from "./summaries.ts";

const toDatabaseError = (cause: unknown) => new DatabaseErrorValue({ cause });

export interface ProjectRow {
  readonly id: string;
  readonly name: string;
  readonly hue: string | null;
  readonly note: string;
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly archivedAt: Date | null;
  readonly ownerId: string;
  readonly ledgerPath: string;
}

export type { ProjectSummaryRow } from "./summaries.ts";

interface ProjectUpdateSet {
  note?: string;
  budget?: number | null;
  startsOn?: string | null;
  endsOn?: string | null;
  updatedAt: Date;
}

interface OrgUpdateSet {
  name?: string;
  hue?: Hue | null;
}

export interface ProjectRoot {
  readonly id: string;
  readonly ledgerPath: string;
  readonly structurePath: string;
}

export interface ProjectsRepoService {
  readonly findRoot: Effect.Effect<ProjectRoot | null, DatabaseError>;
  readonly listScoped: (
    scope: ScopeFilter,
    invoiceScope: ScopeFilter
  ) => Effect.Effect<readonly ProjectSummary[], DatabaseError>;
  readonly load: (
    orgId: string
  ) => Effect.Effect<ProjectRow | null, DatabaseError>;
  readonly loadSummary: (
    orgId: string,
    invoiceScope: ScopeFilter
  ) => Effect.Effect<ProjectSummary | null, DatabaseError>;
  readonly create: (input: {
    readonly ownerId: string;
    readonly ledgerRootPath: string;
    readonly structureRootPath: string;
    readonly name: string;
    readonly note: string;
    readonly hue: Hue | null | undefined;
    readonly budget: number | null | undefined;
    readonly startsOn: string | null | undefined;
    readonly endsOn: string | null | undefined;
  }) => Effect.Effect<ProjectSummary, DatabaseError>;
  readonly updateLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter,
    input: {
      readonly name?: string;
      readonly note?: string;
      readonly hue?: Hue | null;
      readonly budget?: number | null;
      readonly startsOn?: string | null;
      readonly endsOn?: string | null;
    },
    invoiceScope: ScopeFilter
  ) => Effect.Effect<
    readonly { id: string; after: ProjectSummary }[],
    DatabaseError | ValidationError
  >;
  readonly archiveLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter,
    invoiceScope: ScopeFilter
  ) => Effect.Effect<
    readonly { id: string; after: ProjectSummary }[],
    DatabaseError
  >;
}

export class ProjectsRepo extends Context.Service<
  ProjectsRepo,
  ProjectsRepoService
>()("db/ProjectsRepo") {
  static readonly layer = Layer.effect(
    ProjectsRepo,
    Effect.gen(function* makeProjectsRepo() {
      const db = yield* Database;
      const random = yield* SecureRandom.SecureRandom;

      const findRoot = Effect.gen(function* findRootEffect() {
        const ledger = yield* db
          .select({ orgId: orgPaths.orgId, path: orgPaths.path })
          .from(orgPaths)
          .where(
            and(
              eq(orgPaths.hierarchy, "ledger"),
              sql`${orgPaths.path} NOT LIKE '%.%'`
            )
          )
          .orderBy(asc(orgPaths.path))
          .limit(1);

        const [row] = ledger;

        if (row === undefined) {
          return null;
        }

        const structure = yield* db
          .select({ path: orgPaths.path })
          .from(orgPaths)
          .where(
            and(
              eq(orgPaths.hierarchy, "structure"),
              eq(orgPaths.orgId, row.orgId)
            )
          )
          .limit(1);

        return {
          id: row.orgId,
          ledgerPath: row.path,
          structurePath: structure[0]?.path ?? row.path,
        };
      }).pipe(Effect.mapError(toDatabaseError));

      const listScoped = Effect.fn("db.listScoped")(function* listScoped(
        scope: ScopeFilter,
        invoiceScope: ScopeFilter
      ) {
        const rows = yield* listScopedSummaries(db, scope, invoiceScope);

        return Arr.map(rows, summaryBase);
      }, Effect.mapError(toDatabaseError));

      const load = Effect.fn("db.load")(function* load(orgId: string) {
        const rows = yield* db
          .select({
            archivedAt: projects.archivedAt,
            endsOn: projects.endsOn,
            hue: orgs.hue,
            id: projects.orgId,
            ledgerPath: projects.ledgerPath,
            name: orgs.name,
            note: projects.note,
            ownerId: projects.ownerId,
            startsOn: projects.startsOn,
          })
          .from(projects)
          .innerJoin(
            orgs,
            and(
              eq(orgs.tenantId, projects.tenantId),
              eq(orgs.id, projects.orgId)
            )
          )
          .where(eq(projects.orgId, orgId))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        const [row] = rows;

        if (row === undefined) {
          return null;
        }

        return {
          archivedAt: row.archivedAt,
          endsOn: row.endsOn,
          hue: row.hue,
          id: row.id,
          ledgerPath: row.ledgerPath,
          name: row.name ?? "",
          note: row.note,
          ownerId: row.ownerId,
          startsOn: row.startsOn,
        };
      });

      const loadSummary = Effect.fn("db.loadSummary")(function* loadSummary(
        orgId: string,
        invoiceScope: ScopeFilter
      ) {
        const [summary] = yield* loadSummariesByIds(db, [orgId], invoiceScope);

        return summary === undefined ? null : summaryBase(summary);
      });

      const create = Effect.fn("db.create")(function* create(input: {
        readonly ownerId: string;
        readonly ledgerRootPath: string;
        readonly structureRootPath: string;
        readonly name: string;
        readonly note: string;
        readonly hue: Hue | null | undefined;
        readonly budget: number | null | undefined;
        readonly startsOn: string | null | undefined;
        readonly endsOn: string | null | undefined;
      }) {
        const tenantId = yield* currentTenantId(db).pipe(
          Effect.mapError(toDatabaseError)
        );

        if (tenantId === undefined) {
          return yield* new DatabaseErrorValue({
            cause: new Error("tenant context missing"),
          });
        }

        const projectId = `p${Str.replaceAll(yield* random.uuidV4(), "-", "")}`;
        const ledgerPath = `${input.ledgerRootPath}.${projectId}`;
        const structurePath = `${input.structureRootPath}.${projectId}`;
        const now = yield* DateTime.now;

        yield* db
          .insert(orgs)
          .values({
            hue: input.hue ?? null,
            id: projectId,
            kindId: "team",
            name: input.name,
            tenantId,
          })
          .pipe(Effect.mapError(toDatabaseError));

        yield* db
          .insert(orgPaths)
          .values([
            {
              hierarchy: "ledger",
              orgId: projectId,
              path: ledgerPath,
              tenantId,
            },
            {
              hierarchy: "structure",
              orgId: projectId,
              path: structurePath,
              tenantId,
            },
          ])
          .pipe(Effect.mapError(toDatabaseError));

        yield* db
          .insert(seats)
          .values({
            id: `seat-${yield* random.uuidV4()}`,
            orgId: projectId,
            roleKey: "chair",
            tenantId,
            userId: input.ownerId,
            validFrom: DateTime.toDateUtc(now),
          })
          .pipe(Effect.mapError(toDatabaseError));

        yield* db
          .insert(projects)
          .values({
            budget: input.budget ?? null,
            endsOn: input.endsOn ?? null,
            ledgerPath,
            note: input.note,
            orgId: projectId,
            ownerId: input.ownerId,
            startsOn: input.startsOn ?? null,
            tenantId,
          })
          .pipe(Effect.mapError(toDatabaseError));

        return summaryBase({
          doneTasks: 0,
          endsOn: input.endsOn ?? null,
          hue: input.hue ?? null,
          id: projectId,
          invoicesWaiting: 0,
          name: input.name,
          note: input.note,
          startsOn: input.startsOn ?? null,
          totalTasks: 0,
        });
      });

      const updateLocked = Effect.fn("db.updateLocked")(function* updateLocked(
        before: readonly { id: string }[],
        scope: ScopeFilter,
        input: {
          readonly name?: string;
          readonly note?: string;
          readonly hue?: Hue | null;
          readonly budget?: number | null;
          readonly startsOn?: string | null;
          readonly endsOn?: string | null;
        },
        invoiceScope: ScopeFilter
      ) {
        const ids = Arr.map(before, (item) => item.id);

        if (ids.length === 0) {
          return [];
        }

        const now = yield* DateTime.now;

        yield* db
          .select()
          .from(orgs)
          .where(inArray(orgs.id, ids))
          .for("update")
          .pipe(Effect.mapError(toDatabaseError));

        const rows = yield* db
          .select()
          .from(projects)
          .where(
            and(
              inArray(projects.orgId, ids),
              scopeWhere(projects, scope),
              isNull(projects.archivedAt)
            )
          )
          .for("update")
          .pipe(Effect.mapError(toDatabaseError));

        for (const row of rows) {
          const mergedStartsOn = input.startsOn ?? row.startsOn;
          const mergedEndsOn = input.endsOn ?? row.endsOn;

          if (
            mergedStartsOn !== null &&
            mergedEndsOn !== null &&
            mergedEndsOn < mergedStartsOn
          ) {
            return yield* new ValidationError({
              message: "endsOn must be on or after startsOn",
            });
          }
        }

        const projectSet: ProjectUpdateSet = {
          updatedAt: DateTime.toDateUtc(now),
        };

        if (input.note !== undefined) {
          projectSet.note = input.note;
        }

        if (input.budget !== undefined) {
          projectSet.budget = input.budget;
        }

        if (input.startsOn !== undefined) {
          projectSet.startsOn = input.startsOn;
        }

        if (input.endsOn !== undefined) {
          projectSet.endsOn = input.endsOn;
        }

        const orgSet: OrgUpdateSet = {};

        if (input.name !== undefined) {
          orgSet.name = input.name;
        }

        if (input.hue !== undefined) {
          orgSet.hue = input.hue;
        }

        const updatedIds = Arr.map(rows, (row) => row.orgId);

        for (const row of rows) {
          yield* db
            .update(projects)
            .set(projectSet)
            .where(eq(projects.orgId, row.orgId))
            .pipe(Effect.mapError(toDatabaseError));

          if (input.name !== undefined || input.hue !== undefined) {
            yield* db
              .update(orgs)
              .set(orgSet)
              .where(eq(orgs.id, row.orgId))
              .pipe(Effect.mapError(toDatabaseError));
          }
        }

        const summaries = yield* loadSummariesByIds(
          db,
          updatedIds,
          invoiceScope
        );

        return Arr.flatMap(summaries, (summary) => [
          { after: summaryBase(summary), id: summary.id },
        ]);
      });

      const archiveLocked = Effect.fn("db.archiveLocked")(
        function* archiveLocked(
          before: readonly { id: string }[],
          scope: ScopeFilter,
          invoiceScope: ScopeFilter
        ) {
          const ids = Arr.map(before, (item) => item.id);

          if (ids.length === 0) {
            return [];
          }

          const now = yield* DateTime.now;

          const rows = yield* db
            .select()
            .from(projects)
            .where(
              and(
                inArray(projects.orgId, ids),
                scopeWhere(projects, scope),
                isNull(projects.archivedAt)
              )
            )
            .for("update")
            .pipe(Effect.mapError(toDatabaseError));

          const updatedIds = Arr.map(rows, (row) => row.orgId);

          for (const row of rows) {
            yield* db
              .update(projects)
              .set({
                archivedAt: DateTime.toDateUtc(now),
                updatedAt: DateTime.toDateUtc(now),
              })
              .where(eq(projects.orgId, row.orgId))
              .pipe(Effect.mapError(toDatabaseError));
          }

          const summaries = yield* loadSummariesByIds(
            db,
            updatedIds,
            invoiceScope
          );

          return Arr.flatMap(summaries, (summary) => [
            { after: summaryBase(summary), id: summary.id },
          ]);
        }
      );

      return ProjectsRepo.of({
        archiveLocked,
        create,
        findRoot,
        listScoped,
        load,
        loadSummary,
        updateLocked,
      });
    })
  );
}
