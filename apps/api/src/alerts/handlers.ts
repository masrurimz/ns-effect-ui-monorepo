import { Access } from "@ns-effect-ui/contracts";
import { AlertsRepo, Database } from "@ns-effect-ui/db";
import { CurrentUser } from "@ns-effect-ui/domain";
import type {
  AlertItem,
  AlertPrefs,
  AlertsView,
  DatabaseError,
  SetAlertPrefs,
} from "@ns-effect-ui/domain";
import { DateTime, Effect } from "effect";
import * as Arr from "effect/Array";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

export const getHandler = Effect.fn("alerts.get")(function* getAlerts() {
  const access = yield* Access;
  const db = yield* Database;
  const repo = yield* AlertsRepo;
  const user = yield* CurrentUser;
  const { tenantId } = yield* CurrentSubject;
  const now = yield* DateTime.now;

  return yield* db
    .withTenant(
      tenantId,
      Effect.gen(function* loadAlerts() {
        const prefs = yield* repo.getPrefs(user.id);
        const taskScope = yield* access.filter("task.read");
        const inviteScope = yield* access.filter("org.invite");
        const invoiceScope = yield* access.filter("invoice.decide");

        const openTasks = yield* repo.dueTaskCount(taskScope, now);
        const invites = yield* repo.manageableInviteCount(inviteScope, now);
        const invoices = yield* repo.decidableInvoiceCount(invoiceScope);

        const tasks = prefs.tasksDue
          ? yield* repo.dueTasks(taskScope, now)
          : [];

        const inviteRows = prefs.invites
          ? yield* repo.manageableInvites(inviteScope, now)
          : [];

        const invoiceRows = prefs.invoices
          ? yield* repo.decidableInvoices(invoiceScope)
          : [];

        const items: AlertItem[] = [
          ...Arr.map(tasks, (task) => ({
            dueAt:
              task.dueAt === null
                ? null
                : DateTime.makeUnsafe(task.dueAt.toISOString()),
            id: task.id,
            kind: "task" as const,
            label: task.title,
            orgId: task.orgId,
          })),
          ...Arr.map(inviteRows, (invite) => ({
            dueAt: DateTime.makeUnsafe(invite.expiresAt.toISOString()),
            id: invite.id,
            kind: "invite" as const,
            label: invite.email,
            orgId: invite.targetOrgId,
          })),
          ...Arr.map(invoiceRows, (invoice) => ({
            dueAt: null,
            id: invoice.id,
            kind: "invoice" as const,
            label: invoice.supplier,
            orgId: invoice.orgId,
          })),
        ];

        const view: AlertsView = {
          counts: { invoices, invites, openTasks },
          items,
          prefs,
        };

        return view;
      })
    )
    .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));
});

export const setPrefsHandler = Effect.fn("alerts.setPrefs")(function* setPrefs(
  input: SetAlertPrefs
) {
  const db = yield* Database;
  const repo = yield* AlertsRepo;
  const user = yield* CurrentUser;
  const { tenantId } = yield* CurrentSubject;

  const prefs: AlertPrefs = yield* db
    .withTenant(tenantId, repo.setPrefs(user.id, input))
    .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));

  return prefs;
});
