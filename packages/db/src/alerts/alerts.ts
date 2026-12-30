import { DatabaseError, defaultAlertPrefs } from "@ns-effect-ui/domain";
import type {
  AlertPrefs,
  ScopeFilter,
  SetAlertPrefs,
} from "@ns-effect-ui/domain";
import { and, asc, eq, gt, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { Context, DateTime, Effect, Layer } from "effect";

import { scopeWhere } from "../access/scope-where.ts";
import { Database, currentTenantId } from "../database.ts";
import { invoices } from "../invoices/schema.ts";
import { invites } from "../orgs/schema.ts";
import { projects } from "../projects/schema.ts";
import { tasks } from "../tasks/schema.ts";
import { userAlerts } from "./schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

export interface AlertTaskRow {
  readonly dueAt: Date | null;
  readonly id: string;
  readonly orgId: string;
  readonly title: string;
}

export interface AlertInviteRow {
  readonly email: string;
  readonly expiresAt: Date;
  readonly id: string;
  readonly roleKey: string;
  readonly targetOrgId: string;
}

export interface AlertInvoiceRow {
  readonly id: string;
  readonly orgId: string;
  readonly supplier: string;
}

export interface AlertsRepoService {
  readonly getPrefs: (
    userId: string
  ) => Effect.Effect<AlertPrefs, DatabaseError>;
  readonly setPrefs: (
    userId: string,
    prefs: SetAlertPrefs
  ) => Effect.Effect<AlertPrefs, DatabaseError>;
  readonly dueTasks: (
    scope: ScopeFilter,
    now: DateTime.Utc
  ) => Effect.Effect<readonly AlertTaskRow[], DatabaseError>;
  readonly dueTaskCount: (
    scope: ScopeFilter,
    now: DateTime.Utc
  ) => Effect.Effect<number, DatabaseError>;
  readonly manageableInvites: (
    scope: ScopeFilter,
    now: DateTime.Utc
  ) => Effect.Effect<readonly AlertInviteRow[], DatabaseError>;
  readonly manageableInviteCount: (
    scope: ScopeFilter,
    now: DateTime.Utc
  ) => Effect.Effect<number, DatabaseError>;
  readonly decidableInvoices: (
    scope: ScopeFilter
  ) => Effect.Effect<readonly AlertInvoiceRow[], DatabaseError>;
  readonly decidableInvoiceCount: (
    scope: ScopeFilter
  ) => Effect.Effect<number, DatabaseError>;
  readonly pendingInvitesForOrg: (
    orgId: string,
    now: DateTime.Utc
  ) => Effect.Effect<readonly AlertInviteRow[], DatabaseError>;
}

export class AlertsRepo extends Context.Service<
  AlertsRepo,
  AlertsRepoService
>()("db/AlertsRepo") {
  static readonly layer = Layer.effect(
    AlertsRepo,
    Effect.gen(function* makeAlertsRepo() {
      const db = yield* Database;

      const getPrefs = Effect.fn("db.getAlertsPrefs")(function* getPrefs(
        userId: string
      ) {
        const [row] = yield* db
          .select({
            invoices: userAlerts.invoices,
            invites: userAlerts.invites,
            tasksDue: userAlerts.tasksDue,
          })
          .from(userAlerts)
          .where(eq(userAlerts.userId, userId))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        if (row === undefined) {
          return defaultAlertPrefs;
        }

        return {
          invoices: row.invoices,
          invites: row.invites,
          tasksDue: row.tasksDue,
        };
      });

      const setPrefs = Effect.fn("db.setAlertsPrefs")(function* setPrefs(
        userId: string,
        prefs: SetAlertPrefs
      ) {
        const tenantId = yield* currentTenantId(db).pipe(
          Effect.mapError(toDatabaseError)
        );

        if (tenantId === undefined) {
          return yield* new DatabaseError({
            cause: new Error("tenant context missing"),
          });
        }

        const [existing] = yield* db
          .select({
            invoices: userAlerts.invoices,
            invites: userAlerts.invites,
            tasksDue: userAlerts.tasksDue,
          })
          .from(userAlerts)
          .where(eq(userAlerts.userId, userId))
          .limit(1)
          .pipe(Effect.mapError(toDatabaseError));

        const next = {
          invoices: prefs.invoices ?? existing?.invoices ?? true,
          invites: prefs.invites ?? existing?.invites ?? true,
          tasksDue: prefs.tasksDue ?? existing?.tasksDue ?? true,
        };

        yield* existing === undefined
          ? db
              .insert(userAlerts)
              .values({
                id: `${tenantId}:${userId}`,
                invoices: next.invoices,
                invites: next.invites,
                tasksDue: next.tasksDue,
                tenantId,
                userId,
              })
              .pipe(Effect.mapError(toDatabaseError))
          : db
              .update(userAlerts)
              .set(next)
              .where(
                and(
                  eq(userAlerts.tenantId, tenantId),
                  eq(userAlerts.userId, userId)
                )
              )
              .pipe(Effect.mapError(toDatabaseError));

        return next;
      });

      const dueTasks = Effect.fn("db.alertsDueTasks")(function* dueTasks(
        scope: ScopeFilter,
        now: DateTime.Utc
      ) {
        const rows = yield* db
          .select({
            dueAt: tasks.dueAt,
            id: tasks.id,
            orgId: tasks.orgId,
            title: tasks.title,
          })
          .from(tasks)
          .leftJoin(
            projects,
            and(
              eq(projects.tenantId, tasks.tenantId),
              eq(projects.orgId, tasks.orgId)
            )
          )
          .where(
            and(
              eq(tasks.done, false),
              isNotNull(tasks.dueAt),
              lte(tasks.dueAt, DateTime.toDateUtc(now)),
              sql`${projects.archivedAt} IS NULL`,
              scopeWhere(tasks, scope)
            )
          )
          .orderBy(asc(tasks.dueAt), asc(tasks.id))
          .pipe(Effect.mapError(toDatabaseError));

        return rows;
      });

      const dueTaskCount = Effect.fn("db.alertsDueTaskCount")(
        function* dueTaskCount(scope: ScopeFilter, now: DateTime.Utc) {
          const [row] = yield* db
            .select({ value: sql<number>`count(*)::int` })
            .from(tasks)
            .leftJoin(
              projects,
              and(
                eq(projects.tenantId, tasks.tenantId),
                eq(projects.orgId, tasks.orgId)
              )
            )
            .where(
              and(
                eq(tasks.done, false),
                isNotNull(tasks.dueAt),
                lte(tasks.dueAt, DateTime.toDateUtc(now)),
                sql`${projects.archivedAt} IS NULL`,
                scopeWhere(tasks, scope)
              )
            )
            .pipe(Effect.mapError(toDatabaseError));

          return row?.value ?? 0;
        }
      );

      const manageableInvites = Effect.fn("db.alertsManageableInvites")(
        function* manageableInvites(scope: ScopeFilter, now: DateTime.Utc) {
          const rows = yield* db
            .select({
              email: invites.email,
              expiresAt: invites.expiresAt,
              id: invites.id,
              roleKey: invites.roleKey,
              targetOrgId: invites.targetOrgId,
            })
            .from(invites)
            .where(
              and(
                isNull(invites.usedAt),
                isNull(invites.revokedAt),
                gt(invites.expiresAt, DateTime.toDateUtc(now)),
                scopeWhere(invites, scope)
              )
            )
            .orderBy(asc(invites.expiresAt), asc(invites.id))
            .pipe(Effect.mapError(toDatabaseError));

          return rows;
        }
      );

      const manageableInviteCount = Effect.fn("db.alertsManageableInviteCount")(
        function* manageableInviteCount(scope: ScopeFilter, now: DateTime.Utc) {
          const [row] = yield* db
            .select({ value: sql<number>`count(*)::int` })
            .from(invites)
            .where(
              and(
                isNull(invites.usedAt),
                isNull(invites.revokedAt),
                gt(invites.expiresAt, DateTime.toDateUtc(now)),
                scopeWhere(invites, scope)
              )
            )
            .pipe(Effect.mapError(toDatabaseError));

          return row?.value ?? 0;
        }
      );

      const decidableInvoices = Effect.fn("db.alertsDecidableInvoices")(
        function* decidableInvoices(scope: ScopeFilter) {
          const rows = yield* db
            .select({
              id: invoices.id,
              orgId: invoices.orgId,
              supplier: invoices.supplier,
            })
            .from(invoices)
            .leftJoin(
              projects,
              and(
                eq(projects.tenantId, invoices.tenantId),
                eq(projects.orgId, invoices.orgId)
              )
            )
            .where(
              and(
                eq(invoices.status, "waiting"),
                sql`${projects.archivedAt} IS NULL`,
                scopeWhere(invoices, scope)
              )
            )
            .orderBy(asc(invoices.createdAt), asc(invoices.id))
            .pipe(Effect.mapError(toDatabaseError));

          return rows;
        }
      );

      const decidableInvoiceCount = Effect.fn("db.alertsDecidableInvoiceCount")(
        function* decidableInvoiceCount(scope: ScopeFilter) {
          const [row] = yield* db
            .select({ value: sql<number>`count(*)::int` })
            .from(invoices)
            .leftJoin(
              projects,
              and(
                eq(projects.tenantId, invoices.tenantId),
                eq(projects.orgId, invoices.orgId)
              )
            )
            .where(
              and(
                eq(invoices.status, "waiting"),
                sql`${projects.archivedAt} IS NULL`,
                scopeWhere(invoices, scope)
              )
            )
            .pipe(Effect.mapError(toDatabaseError));

          return row?.value ?? 0;
        }
      );

      const pendingInvitesForOrg = Effect.fn("db.pendingInvitesForOrg")(
        function* pendingInvitesForOrg(orgId: string, now: DateTime.Utc) {
          const rows = yield* db
            .select({
              email: invites.email,
              expiresAt: invites.expiresAt,
              id: invites.id,
              roleKey: invites.roleKey,
              targetOrgId: invites.targetOrgId,
            })
            .from(invites)
            .where(
              and(
                eq(invites.targetOrgId, orgId),
                isNull(invites.usedAt),
                isNull(invites.revokedAt),
                gt(invites.expiresAt, DateTime.toDateUtc(now))
              )
            )
            .orderBy(asc(invites.expiresAt), asc(invites.id))
            .pipe(Effect.mapError(toDatabaseError));

          return rows;
        }
      );

      return AlertsRepo.of({
        decidableInvoiceCount,
        decidableInvoices,
        dueTaskCount,
        dueTasks,
        getPrefs,
        manageableInviteCount,
        manageableInvites,
        pendingInvitesForOrg,
        setPrefs,
      });
    })
  );
}
