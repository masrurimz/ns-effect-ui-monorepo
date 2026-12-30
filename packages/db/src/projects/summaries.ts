import type {
  DatabaseError,
  ProjectSummary,
  ScopeFilter,
} from "@ns-effect-ui/domain";
import { DatabaseError as DatabaseErrorValue } from "@ns-effect-ui/domain";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { Effect } from "effect";
import * as Arr from "effect/Array";

import { scopeWhere } from "../access/scope-where.ts";
import type { DatabaseService } from "../database.ts";
import { invoices } from "../invoices/schema.ts";
import { orgs } from "../orgs/schema.ts";
import { tasks } from "../tasks/schema.ts";
import { projects } from "./schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseErrorValue({ cause });

export interface ProjectSummaryRow {
  readonly id: string;
  readonly name: string;
  readonly hue: ProjectSummary["hue"];
  readonly note: string;
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly doneTasks: number;
  readonly invoicesWaiting: number;
  readonly totalTasks: number;
}

export const summaryBase = (row: ProjectSummaryRow): ProjectSummary => ({
  can: { archive: false, invite: false, money: false, update: false },
  doneTasks: row.doneTasks,
  endsOn: row.endsOn,
  hue: row.hue,
  id: row.id,
  invoicesWaiting: row.invoicesWaiting,
  name: row.name,
  note: row.note,
  startsOn: row.startsOn,
  totalTasks: row.totalTasks,
});

const summaryFields = (invoiceScope: ScopeFilter) => ({
  doneTasks:
    sql<number>`(count(distinct ${tasks.id}) filter (where ${tasks.done}))::int`.as(
      "done_tasks"
    ),
  endsOn: projects.endsOn,
  hue: orgs.hue,
  id: projects.orgId,
  invoicesWaiting:
    sql<number>`(count(distinct ${invoices.id}) filter (where ${invoices.status} = 'waiting' and ${scopeWhere(invoices, invoiceScope)}))::int`.as(
      "invoices_waiting"
    ),
  name: orgs.name,
  note: projects.note,
  startsOn: projects.startsOn,
  totalTasks: sql<number>`count(distinct ${tasks.id})::int`.as("total_tasks"),
});

const selectSummaries = (
  db: DatabaseService,
  where: SQL | undefined,
  invoiceScope: ScopeFilter
): Effect.Effect<readonly ProjectSummaryRow[], DatabaseError> =>
  db
    .select(summaryFields(invoiceScope))
    .from(projects)
    .innerJoin(
      orgs,
      and(eq(orgs.tenantId, projects.tenantId), eq(orgs.id, projects.orgId))
    )
    .leftJoin(
      tasks,
      and(
        eq(tasks.tenantId, projects.tenantId),
        eq(tasks.orgId, projects.orgId)
      )
    )
    .leftJoin(
      invoices,
      and(
        eq(invoices.tenantId, projects.tenantId),
        eq(invoices.orgId, projects.orgId)
      )
    )
    .where(where)
    .groupBy(
      projects.orgId,
      orgs.name,
      orgs.hue,
      projects.note,
      projects.startsOn,
      projects.endsOn
    )
    .orderBy(asc(sql`lower(${orgs.name})`), asc(projects.orgId))
    .pipe(
      Effect.map(Arr.map((row) => ({ ...row, name: row.name ?? "" }))),
      Effect.mapError(toDatabaseError)
    );

export const loadSummariesByIds = (
  db: DatabaseService,
  ids: readonly string[],
  invoiceScope: ScopeFilter
): Effect.Effect<readonly ProjectSummaryRow[], DatabaseError> =>
  Arr.isReadonlyArrayNonEmpty(ids)
    ? selectSummaries(
        db,
        inArray(projects.orgId, Arr.fromIterable(ids)),
        invoiceScope
      )
    : Effect.succeed([]);

export const listScopedSummaries = (
  db: DatabaseService,
  scope: ScopeFilter,
  invoiceScope: ScopeFilter
) =>
  selectSummaries(
    db,
    and(isNull(projects.archivedAt), scopeWhere(projects, scope)),
    invoiceScope
  );
