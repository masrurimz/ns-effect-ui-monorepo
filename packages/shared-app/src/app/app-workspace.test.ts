import { assert, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { HtmlLocator } from "effect/ui/html/testing";
import { Locator, Play } from "effect/ui/testing";

import { AppRoute } from "../shared/routes/index.ts";
import {
  clearPendingDeleteLog,
  clearSwitchFetchLog,
  byId,
  deleteDialogTask,
  dialogTask,
  dialogTitle,
  fireInput,
  goTo,
  serverHas,
  signIn,
  viewport,
  desktopViewport,
  phoneViewport,
  pendingDeleteLog,
  switchFetchLog,
  switchWorkspaceFromSidebar,
  twoWorkspaces,
} from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

layer(
  makeAppTestLayer({
    failWorkspaceSwitch: true,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app shell workspace switch failure", (it) => {
  it.effect("says the switch failed and stays", () =>
    Effect.gen(function* test() {
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      const workspaceNav = Locator.attr("aria-label", "Workspace");

      yield* play.click(
        Locator.attr("aria-label", "Studio Ruang").pipe(
          Locator.inside(workspaceNav)
        )
      );
      yield* play.click(
        Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
      );
      yield* play
        .expect(Locator.text("Could not switch workspace. Try again."))
        .toExist();
    })
  );
});

layer(
  makeAppTestLayer({
    delayTasksMs: 2000,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app workspace switch refetch", (it) => {
  it.effect(
    "shows loading instead of the old workspace rows while tasks refetch after a switch from Members",
    () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(dialogTask).toExist();
        yield* goTo("/members/invites");
        yield* play.expect(byId("invite-email-input")).toExist();
        const workspaceNav = Locator.attr("aria-label", "Workspace");

        yield* play.click(
          Locator.attr("aria-label", "Studio Ruang").pipe(
            Locator.inside(workspaceNav)
          )
        );
        yield* play.click(
          Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
        );
        yield* play.expect(byId("tasks-loading")).toExist();
        yield* play.expect(dialogTask).toBeAbsent();
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(dialogTask).toExist();
      })
  );
});

layer(makeAppTestLayer({ delayTasksMs: 2000 }), { buildPerTest: true })(
  "Shared sample app task tick refetch",
  (it) => {
    it.effect("keeps the other rows while tasks refetch after a tick", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* TestClock.adjust("2 seconds");
        yield* play.expect(dialogTask).toExist();
        yield* play.click(
          HtmlLocator.role("checkbox", {
            name: "Mark Trigger native Haptics through Effect Layers done",
          })
        );
        yield* play.expect(byId("tasks-loading")).toBeAbsent();
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toExist();
        yield* TestClock.adjust("2 seconds");
        yield* play
          .expect(Locator.text("Trigger native Haptics through Effect Layers"))
          .toExist();
      })
    );
  }
);

layer(
  makeAppTestLayer({
    deleteLog: pendingDeleteLog,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app pending delete", (it) => {
  it.effect(
    "finishes a pending delete in the old workspace before switching workspace",
    () =>
      Effect.gen(function* test() {
        clearPendingDeleteLog();
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play
          .expect(HtmlLocator.role("button", { name: "Undo" }))
          .toExist();
        yield* switchWorkspaceFromSidebar(play);
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.isFalse(yield* serverHas(dialogTitle));
        yield* play.expect(dialogTask).toBeAbsent();
      })
  );

  it.effect(
    "finishes a pending delete with the old token before signing out from search",
    () =>
      Effect.gen(function* test() {
        clearPendingDeleteLog();
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play
          .expect(HtmlLocator.role("button", { name: "Undo" }))
          .toExist();
        yield* play.fire(byId("new-task-btn"), "keydown", {
          code: "KeyK",
          key: "k",
          ctrl: true,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Go to page or action"))
          .toExist();
        yield* play.click(Locator.attr("aria-label", "Sign out"));
        yield* play.expect(byId("email-input")).toExist();
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.isFalse(yield* serverHas(dialogTitle));
        yield* play.expect(byId("email-input")).toExist();
      })
  );

  it.effect(
    "undo in time cancels a pending delete across a workspace switch",
    () =>
      Effect.gen(function* test() {
        clearPendingDeleteLog();
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play.click(HtmlLocator.role("button", { name: "Undo" }));
        yield* play.expect(dialogTask).toExist();
        yield* switchWorkspaceFromSidebar(play);
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, []);
        assert.isTrue(yield* serverHas(dialogTitle));
      })
  );
});

layer(
  makeAppTestLayer({
    deleteLog: pendingDeleteLog,
    failDeletes: true,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app pending delete failure", (it) => {
  it.effect(
    "still switches workspace when finishing a pending delete fails",
    () =>
      Effect.gen(function* test() {
        clearPendingDeleteLog();
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.click(deleteDialogTask);
        yield* play
          .expect(HtmlLocator.role("button", { name: "Undo" }))
          .toExist();
        yield* switchWorkspaceFromSidebar(play);
        yield* TestClock.adjust("10 seconds");
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.isTrue(yield* serverHas(dialogTitle));
        yield* play.expect(Locator.attr("aria-label", "Warga RT 05")).toExist();
      })
  );

  it.effect("still signs out when finishing a pending delete fails", () =>
    Effect.gen(function* test() {
      clearPendingDeleteLog();
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.click(deleteDialogTask);
      yield* play
        .expect(HtmlLocator.role("button", { name: "Undo" }))
        .toExist();
      yield* play.fire(byId("new-task-btn"), "keydown", {
        code: "KeyK",
        key: "k",
        ctrl: true,
      });
      yield* play
        .expect(Locator.attr("aria-label", "Go to page or action"))
        .toExist();
      yield* play.click(Locator.attr("aria-label", "Sign out"));
      yield* play.expect(byId("email-input")).toExist();
      yield* TestClock.adjust("10 seconds");
      assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
      assert.isTrue(yield* serverHas(dialogTitle));
      yield* play.expect(byId("email-input")).toExist();
    })
  );
});

layer(
  makeAppTestLayer({
    delayDeleteMs: 1000,
    delaySwitchMs: 1000,
    deleteLog: pendingDeleteLog,
    staleTenantId: "tenant-1",
    tasksFetchLog: switchFetchLog,
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app workspace switch key", (it) => {
  it.effect(
    "fetches no tasks with the old tenant after a switch is requested",
    () =>
      Effect.gen(function* test() {
        clearPendingDeleteLog();
        clearSwitchFetchLog();
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.expect(dialogTask).toExist();
        yield* play.click(deleteDialogTask);
        yield* play
          .expect(HtmlLocator.role("button", { name: "Undo" }))
          .toExist();

        const fetchesBeforeSwitch = switchFetchLog.length;
        const workspaceNav = Locator.attr("aria-label", "Workspace");

        yield* play.click(
          Locator.attr("aria-label", "Studio Ruang").pipe(
            Locator.inside(workspaceNav)
          )
        );
        yield* play.click(
          Locator.text("Warga RT 05").pipe(Locator.inside(workspaceNav))
        );
        yield* TestClock.adjust("3 seconds");
        yield* play
          .expect(
            Locator.attr("aria-label", "Warga RT 05").pipe(
              Locator.inside(workspaceNav)
            )
          )
          .toExist();
        assert.deepStrictEqual(pendingDeleteLog, ["tenant-1|true"]);
        assert.deepStrictEqual(switchFetchLog.slice(fetchesBeforeSwitch), [
          "tenant-2",
        ]);
      })
  );
});

layer(
  makeAppTestLayer({
    delayWorkspacesMs: 2000,
    staleTenantId: "tenant-1",
    workspaces: twoWorkspaces,
  }),
  { buildPerTest: true }
)("Shared sample app first tasks load", (it) => {
  it.effect("loads tasks without waiting for workspaces", () =>
    Effect.gen(function* test() {
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(dialogTask).toExist();
      yield* TestClock.adjust("2 seconds");
      yield* play
        .expect(
          Locator.attr("aria-label", "Studio Ruang").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        )
        .toExist();
    })
  );
});

layer(makeAppTestLayer({ delayCreateMs: 2000 }), { buildPerTest: true })(
  "Shared sample app slow create",
  (it) => {
    it.effect(
      "creates the task after leaving the composer before the create answers",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* fireInput(play, "draft-title-input", "Slow created task");
          yield* play.fire(Locator.tag("form"), "submit", {
            entries: [["title", "Slow created task"]],
            fields: { title: "Slow created task" },
          });
          yield* play.click(Locator.attr("aria-label", "Up to Tasks"));
          yield* TestClock.adjust("3 seconds");
          yield* play.expect(Locator.text("Slow created task")).toExist();
          assert.isTrue(yield* serverHas("Slow created task"));
        })
    );
  }
);
