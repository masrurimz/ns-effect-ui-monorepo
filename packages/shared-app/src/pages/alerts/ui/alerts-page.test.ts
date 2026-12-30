import { assert, it } from "@effect/vitest";
import type { AlertItem } from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Locator, Play, TestHost } from "effect/ui/testing";

import {
  alertsTestApi,
  alertsTestLayer,
} from "../../../shared/testing/index.ts";
import { AlertsPageNoDeps } from "./alerts-page.ts";

const taskItem: AlertItem = {
  dueAt: null,
  id: "task-1",
  kind: "task",
  label: "Finish the report",
  orgId: "root",
};

const inviteItem: AlertItem = {
  dueAt: null,
  id: "invite-1",
  kind: "invite",
  label: "Join Studio Ruang",
  orgId: "root",
};

const invoiceItem: AlertItem = {
  dueAt: null,
  id: "invoice-1",
  kind: "invoice",
  label: "Approve tiles invoice",
  orgId: "root",
  projectId: "p1",
};

const allItems = [taskItem, inviteItem, invoiceItem];

const switchLocator = (id: string) => Locator.attr("id", id);

const makeLayer = (api: ReturnType<typeof alertsTestApi>) =>
  alertsTestLayer(api).pipe(Layer.provideMerge(TestHost.layer()));

it.effect("failed load offers Retry and then loads", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(AlertsPageNoDeps, {
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Could not load alerts.")).toExist();
    yield* play.click(switchLocator("retry-alerts-btn"));
    yield* play.expect(Locator.text("Tasks due today")).toExist();
    yield* play.expect(Locator.text("No alerts")).toExist();
  }).pipe(
    Effect.provide(makeLayer(alertsTestApi({ failGetTimes: 1, items: [] })))
  )
);

it.effect("turning invites off hides its items and survives a reload", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(AlertsPageNoDeps, {
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Join Studio Ruang")).toExist();

    yield* play.click(switchLocator("switch-alert-invites"));
    yield* play.expect(Locator.text("Join Studio Ruang")).toBeAbsent();
    yield* play.expect(Locator.text("Approve tiles invoice")).toExist();

    const reloaded = yield* Play.make(AlertsPageNoDeps, {
      tenantId: "tenant-1",
    });

    yield* reloaded
      .expect(switchLocator("switch-alert-invites"))
      .toHaveAttribute("aria-checked", "false");
    yield* reloaded.expect(Locator.text("Join Studio Ruang")).toBeAbsent();
    yield* reloaded.expect(Locator.text("Finish the report")).toExist();
  }).pipe(Effect.provide(makeLayer(alertsTestApi({ items: allItems }))))
);

it.effect("failed save keeps switch state and says why", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(AlertsPageNoDeps, {
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Join Studio Ruang")).toExist();
    yield* play.click(switchLocator("switch-alert-invites"));

    yield* play
      .expect(switchLocator("switch-alert-invites"))
      .toHaveAttribute("aria-checked", "true");
    yield* play
      .expect(Locator.text("You may not change these alerts."))
      .toExist();
    yield* play.expect(Locator.text("Join Studio Ruang")).toExist();
  }).pipe(
    Effect.provide(
      makeLayer(alertsTestApi({ failSetPrefs: true, items: allItems }))
    )
  )
);

it.effect("clears the pending toggle when a save fails", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(AlertsPageNoDeps, {
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Join Studio Ruang")).toExist();

    yield* play.click(switchLocator("switch-alert-invites"));

    yield* play
      .expect(Locator.text("You may not change these alerts."))
      .toExist();
    assert.isUndefined(
      play.root.get(switchLocator("switch-alert-invites")).attrs?.disabled
    );
  }).pipe(
    Effect.provide(
      makeLayer(alertsTestApi({ failSetPrefs: true, items: allItems }))
    )
  )
);
