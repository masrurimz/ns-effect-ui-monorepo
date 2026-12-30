import { expect, layer } from "@effect/vitest";
import {
  AccessRepo,
  AlertsRepo,
  Database,
  projects,
  userAlerts,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer } from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import { getHandler, setPrefsHandler } from "../../src/alerts/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import {
  alertsTenantId,
  seedAlertsWorkspace,
} from "../support/alerts-workspace.ts";

const currentSubjectLive = (
  userId: string,
  tenantId: string = alertsTenantId
) =>
  Layer.effect(
    CurrentSubject,
    Effect.gen(function* loadCurrentSubject() {
      const db = yield* Database;

      const subject = yield* db.withTenant(
        tenantId,
        Effect.gen(function* loadSubject() {
          const repo = yield* AccessRepo;
          const [loaded] = yield* repo.loadSubjects([userId]);

          return loaded ?? userSubject(userId);
        })
      );

      return CurrentSubject.of({ subject, tenantId });
    })
  ).pipe(Layer.provide(Layer.merge(AccessRepo.layer, Database.layer)));

const alertsAs = (userId: string, tenantId: string = alertsTenantId) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId, tenantId))
    ),
    AlertsRepo.layer.pipe(Layer.provide(Database.layer)),
    AccessRepo.layer,
    currentSubjectLive(userId, tenantId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(
  userId: string,
  operation: Effect.Effect<A, E, R>,
  tenantId?: string
) => operation.pipe(Effect.provide(alertsAs(userId, tenantId)));

const inAlerts = <A, E>(operation: Effect.Effect<A, E, Database>) =>
  inTree(operation);

const itemIds = (items: readonly { readonly id: string }[]) =>
  Arr.sort(
    Arr.map(items, (item) => item.id),
    Order.String
  );

const prefsRow = (userId: string) =>
  Effect.gen(function* readPrefsRow() {
    const db = yield* Database;

    const rows = yield* db.withTenant(
      alertsTenantId,
      db.select().from(userAlerts).where(eq(userAlerts.userId, userId))
    );

    return rows[0];
  });

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("alerts on Postgres", (it) => {
  it.effect("a member gets no invites or invoices, only readable tasks", () =>
    inAlerts(
      Effect.gen(function* memberAlerts() {
        yield* seedAlertsWorkspace;

        const view = yield* asUser("eastmember", getHandler());

        expect(view.prefs).toEqual({
          invoices: true,
          invites: true,
          tasksDue: true,
        });
        expect(view.counts).toEqual({
          invoices: 0,
          invites: 0,
          openTasks: 2,
        });
        expect(itemIds(view.items)).toEqual([
          "task-due-east-mine",
          "task-due-east-other",
        ]);
        expect(Arr.every(view.items, (item) => item.kind === "task")).toBe(
          true
        );
      })
    )
  );

  it.effect("a project chair counts only that project's waiting invoices", () =>
    inAlerts(
      Effect.gen(function* eastChairAlerts() {
        yield* seedAlertsWorkspace;

        const view = yield* asUser("eastchair", getHandler());

        expect(view.counts).toEqual({
          invoices: 1,
          invites: 1,
          openTasks: 2,
        });
        expect(
          Arr.filter(view.items, (item) => item.kind === "invoice")
        ).toEqual([
          {
            dueAt: null,
            id: "inv-east-1",
            kind: "invoice",
            label: "inv-east-1-supplier",
            orgId: "east",
          },
        ]);
        expect(
          Arr.filter(view.items, (item) => item.kind === "invite")
        ).toEqual([
          {
            dueAt: DateTime.makeUnsafe("2030-01-01T00:00:00Z"),
            id: "invite-east",
            kind: "invite",
            label: "new-east@example.com",
            orgId: "east",
          },
        ]);
      })
    )
  );

  it.effect("an officer manages invites but decides no invoices", () =>
    inAlerts(
      Effect.gen(function* officerAlerts() {
        yield* seedAlertsWorkspace;

        const view = yield* asUser("officer", getHandler());

        expect(view.counts).toEqual({
          invoices: 0,
          invites: 1,
          openTasks: 2,
        });
        expect(
          Arr.filter(view.items, (item) => item.kind === "invoice")
        ).toEqual([]);
      })
    )
  );

  it.effect(
    "a workspace chair sees every project but not the other tenant",
    () =>
      inAlerts(
        Effect.gen(function* chairAlerts() {
          yield* seedAlertsWorkspace;

          const view = yield* asUser("chair", getHandler());

          expect(view.counts).toEqual({
            invoices: 2,
            invites: 2,
            openTasks: 4,
          });
          expect(itemIds(view.items)).toEqual(
            Arr.sort(
              [
                "inv-east-1",
                "inv-west-1",
                "invite-east",
                "invite-west",
                "task-due-east-mine",
                "task-due-east-other",
                "task-due-root",
                "task-due-west",
              ],
              Order.String
            )
          );
          expect(
            Arr.some(view.items, (item) =>
              Str.startsWith(item.id, "task-other")
            )
          ).toBe(false);
        })
      )
  );

  it.effect("the other tenant contributes nothing to its own caller", () =>
    inAlerts(
      Effect.gen(function* otherTenantAlerts() {
        yield* seedAlertsWorkspace;

        const view = yield* asUser("outsider", getHandler(), "tenant2");

        expect(view.counts).toEqual({
          invoices: 1,
          invites: 0,
          openTasks: 1,
        });
        expect(itemIds(view.items)).toEqual(["inv-other-1", "task-other-due"]);
      })
    )
  );

  it.effect("setPrefs changes only the caller's own row", () =>
    inAlerts(
      Effect.gen(function* setPrefsOwnOnly() {
        yield* seedAlertsWorkspace;

        const saved = yield* asUser(
          "chair",
          setPrefsHandler({ invoices: false })
        );

        expect(saved).toEqual({
          invoices: false,
          invites: true,
          tasksDue: true,
        });

        const chairRow = yield* prefsRow("chair");
        expect(chairRow?.invoices).toBe(false);
        expect(chairRow?.invites).toBe(true);
        expect(chairRow?.tasksDue).toBe(true);

        const memberRow = yield* prefsRow("eastmember");
        expect(memberRow).toBeUndefined();

        const memberView = yield* asUser("eastmember", getHandler());
        expect(memberView.prefs).toEqual({
          invoices: true,
          invites: true,
          tasksDue: true,
        });
      })
    )
  );

  it.effect("setting one pref keeps the others", () =>
    inAlerts(
      Effect.gen(function* partialMerge() {
        yield* seedAlertsWorkspace;

        yield* asUser("chair", setPrefsHandler({ invoices: false }));

        const saved = yield* asUser(
          "chair",
          setPrefsHandler({ tasksDue: false })
        );

        expect(saved).toEqual({
          invoices: false,
          invites: true,
          tasksDue: false,
        });

        const chairRow = yield* prefsRow("chair");
        expect(chairRow?.invoices).toBe(false);
        expect(chairRow?.invites).toBe(true);
        expect(chairRow?.tasksDue).toBe(false);
      })
    )
  );

  it.effect(
    "a turned-off kind leaves the items but keeps the badge count",
    () =>
      inAlerts(
        Effect.gen(function* turnedOff() {
          yield* seedAlertsWorkspace;

          yield* asUser("eastchair", setPrefsHandler({ invoices: false }));

          const view = yield* asUser("eastchair", getHandler());

          expect(view.prefs.invoices).toBe(false);
          expect(view.counts.invoices).toBe(1);
          expect(Arr.some(view.items, (item) => item.kind === "invoice")).toBe(
            false
          );
          expect(
            Arr.filter(view.items, (item) => item.kind === "invite")
          ).toHaveLength(1);
          expect(view.counts.invites).toBe(1);
          expect(view.counts.openTasks).toBe(2);
        })
      )
  );

  it.effect("an archived project contributes no task or invoice alerts", () =>
    inAlerts(
      Effect.gen(function* archivedProjectAlerts() {
        yield* seedAlertsWorkspace;

        const db = yield* Database;

        yield* db.withTenant(
          alertsTenantId,
          db.insert(projects).values({
            archivedAt: DateTime.toDateUtc(
              DateTime.makeUnsafe("2026-01-01T00:00:00Z")
            ),
            ledgerPath: `${alertsTenantId}.east`,
            note: "",
            orgId: "east",
            ownerId: "chair",
            tenantId: alertsTenantId,
          })
        );

        const view = yield* asUser("eastchair", getHandler());

        expect(view.counts).toEqual({
          invoices: 0,
          invites: 1,
          openTasks: 0,
        });
        expect(view.items).toEqual([
          {
            dueAt: DateTime.makeUnsafe("2030-01-01T00:00:00Z"),
            id: "invite-east",
            kind: "invite",
            label: "new-east@example.com",
            orgId: "east",
          },
        ]);
      })
    )
  );

  it.effect("a seat in two orgs counts the union, not a sibling", () =>
    inAlerts(
      Effect.gen(function* dualAlerts() {
        yield* seedAlertsWorkspace;

        const view = yield* asUser("dual", getHandler());

        expect(view.counts).toEqual({
          invoices: 1,
          invites: 1,
          openTasks: 3,
        });
        expect(
          Arr.some(view.items, (item) => item.id === "task-due-west")
        ).toBe(false);
      })
    )
  );
});
