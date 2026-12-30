import type {
  InvoiceCategory,
  InvoiceSummary,
  MoneySummary,
  ScopeFilter,
} from "@ns-effect-ui/domain";
import {
  DatabaseError,
  InvoiceSummarySchema,
  MoneySummarySchema,
  NotFound,
} from "@ns-effect-ui/domain";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";

import { scopeWhere } from "../access/scope-where.ts";
import { user } from "../auth/schema.ts";
import { Database, currentTenantId } from "../database.ts";
import { projects } from "../projects/schema.ts";
import { invoices } from "./schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

const withinSafe = (value: bigint): boolean =>
  value <= MAX_SAFE && value >= -MAX_SAFE;

export interface InvoiceRow {
  readonly amount: number;
  readonly category: string;
  readonly decidedAt: Date | null;
  readonly decidedBy: string | null;
  readonly id: string;
  readonly issuedOn: string;
  readonly status: string;
  readonly supplier: string;
}

const decodeSummaries = (rows: readonly InvoiceRow[]) =>
  Schema.decodeUnknownEffect(Schema.Array(InvoiceSummarySchema))(
    Arr.map(rows, (row) => ({
      amount: row.amount,
      canDecide: false,
      category: row.category,
      decidedAt:
        row.decidedAt === null ? null : DateTime.makeUnsafe(row.decidedAt),
      decidedBy: row.decidedBy,
      id: row.id,
      issuedOn: row.issuedOn,
      status: row.status,
      supplier: row.supplier,
    }))
  ).pipe(Effect.mapError(toDatabaseError));

export interface InvoicesRepoService {
  readonly createInvoice: (
    ownerId: string,
    input: {
      readonly amount: number;
      readonly category: InvoiceCategory;
      readonly description: string;
      readonly issuedOn: string;
      readonly ledgerPath: string;
      readonly orgId: string;
      readonly supplier: string;
    }
  ) => Effect.Effect<InvoiceSummary, DatabaseError | NotFound>;
  readonly decideLocked: (
    before: readonly { readonly id: string }[],
    scope: ScopeFilter,
    input: {
      readonly decidedBy: string;
      readonly decision: "approved" | "rejected";
    }
  ) => Effect.Effect<
    readonly { readonly id: string; readonly after: InvoiceSummary }[],
    DatabaseError | NotFound
  >;
  readonly listByProject: (
    projectId: string,
    scope: ScopeFilter
  ) => Effect.Effect<readonly InvoiceSummary[], DatabaseError>;
  readonly summaryForProject: (
    projectId: string,
    scope: ScopeFilter
  ) => Effect.Effect<MoneySummary, DatabaseError | NotFound>;
}

export class InvoicesRepo extends Context.Service<
  InvoicesRepo,
  InvoicesRepoService
>()("db/InvoicesRepo") {
  static readonly layer = Layer.effect(
    InvoicesRepo,
    Effect.gen(function* makeInvoicesRepo() {
      const db = yield* Database;
      const random = yield* SecureRandom.SecureRandom;

      const summaryColumns = {
        amount: invoices.amount,
        category: invoices.category,
        decidedAt: invoices.decidedAt,
        decidedBy: invoices.decidedBy,
        id: invoices.id,
        issuedOn: invoices.issuedOn,
        status: invoices.status,
        supplier: invoices.supplier,
      };

      const listByProject = Effect.fn("db.listByProject")(
        function* listByProject(projectId: string, scope: ScopeFilter) {
          const rows = yield* db
            .select({ ...summaryColumns, decidedBy: user.name })
            .from(invoices)
            .leftJoin(user, eq(user.id, invoices.decidedBy))
            .where(
              and(eq(invoices.orgId, projectId), scopeWhere(invoices, scope))
            )
            .orderBy(desc(invoices.createdAt), asc(invoices.id))
            .pipe(Effect.mapError(toDatabaseError));

          return yield* decodeSummaries(rows);
        }
      );

      const createInvoice = Effect.fn("db.createInvoice")(
        function* createInvoice(
          ownerId: string,
          input: {
            readonly amount: number;
            readonly category: InvoiceCategory;
            readonly description: string;
            readonly issuedOn: string;
            readonly ledgerPath: string;
            readonly orgId: string;
            readonly supplier: string;
          }
        ) {
          const tenantId = yield* currentTenantId(db).pipe(
            Effect.mapError(toDatabaseError)
          );

          if (tenantId === undefined) {
            return yield* new DatabaseError({
              cause: new Error("tenant context missing"),
            });
          }

          const [project] = yield* db
            .select({ archivedAt: projects.archivedAt })
            .from(projects)
            .where(
              and(
                eq(projects.tenantId, tenantId),
                eq(projects.orgId, input.orgId)
              )
            )
            .for("update")
            .pipe(Effect.mapError(toDatabaseError));

          if (project === undefined) {
            return yield* new NotFound({
              id: input.orgId,
              resourceType: "Project",
            });
          }

          if (project.archivedAt !== null) {
            return yield* new DatabaseError({
              cause: new Error("archived project accepts no writes"),
            });
          }

          const id = yield* random.uuidV7();
          const now = yield* DateTime.now;
          const nowDate = DateTime.toDateUtc(now);

          yield* db
            .insert(invoices)
            .values({
              amount: input.amount,
              category: input.category,
              createdAt: nowDate,
              description: input.description,
              id,
              issuedOn: input.issuedOn,
              ledgerPath: input.ledgerPath,
              orgId: input.orgId,
              ownerId,
              status: "waiting",
              supplier: input.supplier,
              tenantId,
              updatedAt: nowDate,
            })
            .pipe(Effect.mapError(toDatabaseError));

          const [row] = yield* db
            .select(summaryColumns)
            .from(invoices)
            .where(and(eq(invoices.tenantId, tenantId), eq(invoices.id, id)))
            .pipe(Effect.mapError(toDatabaseError));

          if (row === undefined) {
            return yield* new DatabaseError({
              cause: new Error("created invoice missing after insert"),
            });
          }

          const [decoded] = yield* decodeSummaries([row]);

          if (decoded === undefined) {
            return yield* new DatabaseError({
              cause: new Error("created invoice failed decode"),
            });
          }

          return decoded;
        }
      );

      const decideLocked = Effect.fn("db.decideLocked")(function* decideLocked(
        before: readonly { readonly id: string }[],
        scope: ScopeFilter,
        input: {
          readonly decidedBy: string;
          readonly decision: "approved" | "rejected";
        }
      ) {
        const ids = Arr.map(before, (item) => item.id);

        if (ids.length === 0) {
          return [];
        }

        const now = DateTime.toDateUtc(yield* DateTime.now);

        const rows = yield* db
          .update(invoices)
          .set({
            decidedAt: now,
            decidedBy: input.decidedBy,
            status: input.decision,
            updatedAt: now,
          })
          .where(
            and(
              inArray(invoices.id, ids),
              scopeWhere(invoices, scope),
              eq(invoices.status, "waiting")
            )
          )
          .returning(summaryColumns)
          .pipe(Effect.mapError(toDatabaseError));

        if (rows.length === 0) {
          return yield* new NotFound({
            id: ids[0] ?? "",
            resourceType: "Invoice",
          });
        }

        const decoded = yield* decodeSummaries(rows);

        return Arr.map(decoded, (after) => ({ after, id: after.id }));
      });

      const summaryForProject = Effect.fn("db.summaryForProject")(
        function* summaryForProject(projectId: string, scope: ScopeFilter) {
          const [project] = yield* db
            .select({ budget: projects.budget })
            .from(projects)
            .where(eq(projects.orgId, projectId))
            .pipe(Effect.mapError(toDatabaseError));

          if (project === undefined) {
            return yield* new NotFound({
              id: projectId,
              resourceType: "Project",
            });
          }

          const [totals] = yield* db
            .select({
              spent: sql<string>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'approved' THEN ${invoices.amount} END), 0)`,
              waiting: sql<string>`COALESCE(SUM(CASE WHEN ${invoices.status} = 'waiting' THEN ${invoices.amount} END), 0)`,
            })
            .from(invoices)
            .where(
              and(eq(invoices.orgId, projectId), scopeWhere(invoices, scope))
            )
            .pipe(Effect.mapError(toDatabaseError));

          const spent = BigInt(totals?.spent ?? "0");
          const waiting = BigInt(totals?.waiting ?? "0");

          const budget =
            project.budget === null ? null : BigInt(project.budget);

          const left = budget === null ? null : budget - spent;

          const monthRows = yield* db
            .select({
              labour: sql<string>`COALESCE(SUM(CASE WHEN ${invoices.category} = 'labour' THEN ${invoices.amount} END), 0)`,
              materials: sql<string>`COALESCE(SUM(CASE WHEN ${invoices.category} = 'materials' THEN ${invoices.amount} END), 0)`,
              month: sql<string>`to_char(${invoices.issuedOn}, 'YYYY-MM')`,
            })
            .from(invoices)
            .where(
              and(
                eq(invoices.orgId, projectId),
                eq(invoices.status, "approved"),
                scopeWhere(invoices, scope)
              )
            )
            .groupBy(sql`to_char(${invoices.issuedOn}, 'YYYY-MM')`)
            .orderBy(sql`to_char(${invoices.issuedOn}, 'YYYY-MM')`)
            .pipe(Effect.mapError(toDatabaseError));

          const supplierRows = yield* db
            .select({
              amount: sql<string>`COALESCE(SUM(${invoices.amount}), 0)`,
              supplier: invoices.supplier,
            })
            .from(invoices)
            .where(
              and(
                eq(invoices.orgId, projectId),
                eq(invoices.status, "approved"),
                scopeWhere(invoices, scope)
              )
            )
            .groupBy(invoices.supplier)
            .orderBy(invoices.supplier)
            .pipe(Effect.mapError(toDatabaseError));

          const overLimit =
            !withinSafe(spent) ||
            !withinSafe(waiting) ||
            (budget !== null && !withinSafe(budget)) ||
            (left !== null && !withinSafe(left)) ||
            Arr.some(
              monthRows,
              (row) =>
                !withinSafe(BigInt(row.labour ?? "0")) ||
                !withinSafe(BigInt(row.materials ?? "0"))
            ) ||
            Arr.some(
              supplierRows,
              (row) => !withinSafe(BigInt(row.amount ?? "0"))
            );

          if (overLimit) {
            return yield* new DatabaseError({
              cause: new Error("money total exceeds safe integer range"),
            });
          }

          const summary = {
            budget: budget === null ? null : Number(budget),
            canCreateInvoice: false,
            byMonth: Arr.map(monthRows, (row) => ({
              labour: Number(BigInt(row.labour ?? "0")),
              materials: Number(BigInt(row.materials ?? "0")),
              month: row.month,
            })),
            bySupplier: Arr.map(supplierRows, (row) => ({
              amount: Number(BigInt(row.amount ?? "0")),
              supplier: row.supplier,
            })),
            left: left === null ? null : Number(left),
            spent: Number(spent),
            waiting: Number(waiting),
          };

          return yield* Schema.decodeEffect(MoneySummarySchema)(summary).pipe(
            Effect.mapError(toDatabaseError)
          );
        }
      );

      return InvoicesRepo.of({
        createInvoice,
        decideLocked,
        listByProject,
        summaryForProject,
      });
    })
  );
}
