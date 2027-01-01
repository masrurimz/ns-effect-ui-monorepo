import { assert, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { HtmlLocator } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { AppRoute } from "../shared/routes/index.ts";
import {
  byId,
  dispatchShortcut,
  fireInput,
  focusLog,
  goTo,
  keyboard,
  signIn,
  viewport,
  desktopViewport,
  phoneViewport,
  tabletViewport,
  clearFocus,
} from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

layer(makeAppTestLayer({ focusLog }), { buildPerTest: true })(
  "Shared sample app shell",
  (it) => {
    it.effect("keeps the sidebar choice after a restart", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);

        const first = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(first);
        viewport.emit(desktopViewport);
        yield* first.click(Locator.attr("aria-label", "Close sidebar"));
        yield* first
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();

        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toBeAbsent();
      })
    );

    it.effect("opens the floating sidebar at tablet width", () =>
      Effect.gen(function* test() {
        viewport.emit(tabletViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toBeAbsent();
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
        yield* play
          .expect(HtmlLocator.role("dialog", { name: "Workspace" }))
          .toExist();
        yield* play.expect(byId("new-task-btn")).toHaveCount(1);
        const focusBeforeClose = focusLog.length;

        yield* play.click(Locator.attr("aria-label", "Close sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        assert.deepStrictEqual(focusLog.slice(focusBeforeClose), [
          "shell-sidebar-toggle",
        ]);
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play.click(
          Locator.text("Charts").pipe(
            Locator.inside(Locator.attr("aria-label", "Workspace"))
          )
        );
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.click(Locator.attr("aria-label", "Open sidebar"));
        yield* play
          .expect(HtmlLocator.role("dialog", { name: "Workspace" }))
          .toExist();
        const focusBeforeEscape = focusLog.length;

        yield* play.fire(
          Locator.attr("aria-label", "Close sidebar"),
          "keydown",
          {
            key: "Escape",
          }
        );
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play
          .expect(HtmlLocator.role("dialog", { name: "Workspace" }))
          .toBeAbsent();
        assert.deepStrictEqual(focusLog.slice(focusBeforeEscape), [
          "shell-sidebar-toggle",
        ]);
      })
    );

    it.effect("keeps the rail menu open on a second press of its trigger", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/tasks/today");
        yield* play.click(Locator.attr("aria-label", "Close sidebar"));
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.fire(byId("shell-rail-stack-tasks"), "pointerenter", {});
        yield* TestClock.adjust("500 millis");
        yield* play.expect(Locator.text("Upcoming")).toExist();
        yield* play.click(byId("shell-rail-stack-tasks"));
        yield* play.expect(Locator.text("Upcoming")).toExist();
      })
    );

    it.effect("shows the phone bar and opens its menu sheet", () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
        yield* play.expect(byId("new-task-btn")).toHaveCount(1);
        yield* play.click(Locator.attr("aria-label", "Workspace menu"));
        yield* play.click(
          Locator.text("Charts").pipe(
            Locator.inside(Locator.attr("aria-label", "Menu"))
          )
        );
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
        yield* play.expect(Locator.attr("aria-label", "Charts menu")).toExist();
      })
    );

    it.effect("keeps only the bottom bar on form and detail pages", () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));
        const pills = Locator.attr("data-phonebar-tabs", "");

        yield* signIn(play);

        yield* goTo("/tasks/all");
        yield* play.expect(pills).toExist();

        yield* goTo("/tasks/all/t-1");
        yield* play.expect(pills).toBeAbsent();
        yield* play.expect(Locator.attr("aria-label", "Up to All")).toExist();

        yield* goTo("/projects/new");
        yield* play.expect(pills).toBeAbsent();
        yield* play
          .expect(Locator.attr("aria-label", "Up to All projects"))
          .toExist();

        yield* goTo("/tasks/new");
        yield* play.expect(pills).toBeAbsent();
        yield* play.expect(Locator.attr("aria-label", "Up to Tasks")).toExist();

        yield* goTo("/tasks/all");
        yield* play.expect(pills).toExist();
      })
    );

    it.effect("hides the phone bar when the keyboard shows", () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        keyboard.emit({ height: 0, visible: false });
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
        keyboard.emit({ height: 300, visible: true });
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toBeAbsent();
        keyboard.emit({ height: 0, visible: false });
        yield* play
          .expect(Locator.attr("aria-label", "Workspace menu"))
          .toExist();
      })
    );

    it.effect("opens search by keyboard and jumps to a page", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* play.fire(byId("new-task-btn"), "keydown", {
          code: "KeyK",
          key: "k",
          ctrl: true,
        });
        const searchInput = Locator.attr("aria-label", "Go to page or action");

        yield* play.expect(searchInput).toExist();
        yield* play.fire(searchInput, "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "chart",
        });
        yield* play.fire(searchInput, "keydown", {
          code: "Enter",
          key: "Enter",
        });
        yield* play.expect(Locator.text("Stacked Bar")).toExist();
      })
    );

    it.effect(
      "clears the due date when leaving the phone composer and reopening it",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* play.click(HtmlLocator.role("radio", { name: "Tomorrow" }));
          yield* play
            .expect(HtmlLocator.role("radio", { name: "Tomorrow" }))
            .toHaveAttribute("aria-checked", "true");
          yield* play.click(Locator.attr("aria-label", "Up to Tasks"));
          yield* play.click(HtmlLocator.role("button", { name: "Discard" }));
          yield* play.expect(byId("new-task-btn")).toExist();
          yield* play.click(byId("new-task-btn"));
          yield* play
            .expect(HtmlLocator.role("radio", { name: "Tomorrow" }))
            .toHaveAttribute("aria-checked", "false");
        })
    );

    it.effect(
      "keeps the typed draft when New task is chosen from search on the composer",
      () =>
        Effect.gen(function* test() {
          viewport.emit(desktopViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(byId("new-task-btn"));
          yield* fireInput(play, "draft-title-input", "Keep me");
          yield* play.fire(byId("draft-title-input"), "keydown", {
            code: "KeyK",
            key: "k",
            ctrl: true,
          });
          yield* play
            .expect(Locator.attr("aria-label", "Go to page or action"))
            .toExist();
          yield* play.click(Locator.attr("aria-label", "New task"));
          yield* play.expect(byId("draft-title-input")).toExist();
          yield* play.fire(Locator.tag("form"), "submit", {
            entries: [["title", "Keep me"]],
            fields: { title: "Keep me" },
          });
          yield* play.expect(Locator.text("Keep me")).toExist();
        })
    );

    it.effect("opens search from the shortcut with Caps Lock on", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* dispatchShortcut("K");
        yield* play
          .expect(Locator.attr("aria-label", "Go to page or action"))
          .toExist();
      })
    );

    it.effect(
      "opens search from the window shortcut and returns focus to the desktop trigger",
      () =>
        Effect.gen(function* test() {
          viewport.emit(desktopViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          const prevented = yield* dispatchShortcut("k");
          yield* play
            .expect(Locator.attr("aria-label", "Go to page or action"))
            .toExist();
          assert.isTrue(prevented);
          clearFocus();
          yield* play.fire(
            Locator.attr("aria-label", "Go to page or action"),
            "keydown",
            { key: "Escape" }
          );
          yield* play
            .expect(Locator.attr("aria-label", "Go to page or action"))
            .toBeAbsent();
          assert.deepStrictEqual(focusLog, ["shell-search-trigger"]);
        })
    );

    it.effect(
      "opens search from the window shortcut and returns focus to the phone trigger",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          const prevented = yield* dispatchShortcut("k");
          yield* play
            .expect(Locator.attr("aria-label", "Go to page or action"))
            .toExist();
          assert.isTrue(prevented);
          clearFocus();
          yield* play.fire(
            Locator.attr("aria-label", "Go to page or action"),
            "keydown",
            { key: "Escape" }
          );
          assert.deepStrictEqual(focusLog, ["phone-menu-trigger"]);
        })
    );

    it.effect(
      "opens search from the phone menu and returns focus to the menu button",
      () =>
        Effect.gen(function* test() {
          viewport.emit(phoneViewport);
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* play.click(Locator.attr("aria-label", "Workspace menu"));
          yield* play
            .expect(HtmlLocator.role("dialog", { name: "Menu" }))
            .toExist();
          yield* play.click(
            HtmlLocator.role("button", {
              name: "Go to page or action",
            }).pipe(Locator.inside(Locator.attr("aria-label", "Menu")))
          );
          yield* play
            .expect(HtmlLocator.role("dialog", { name: "Menu" }))
            .toBeAbsent();
          yield* play
            .expect(HtmlLocator.role("dialog", { name: "Search" }))
            .toExist();
          clearFocus();
          yield* play.fire(byId("shell-search-input"), "keydown", {
            key: "Escape",
          });
          yield* play
            .expect(HtmlLocator.role("dialog", { name: "Search" }))
            .toBeAbsent();
          assert.deepStrictEqual(focusLog, ["phone-menu-trigger"]);
        })
    );

    it.effect("ignores the window shortcuts while signed out", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* play.expect(byId("email-input")).toExist();
        const preventedK = yield* dispatchShortcut("k");
        const preventedB = yield* dispatchShortcut("b");
        yield* signIn(play);
        assert.isFalse(preventedK);
        assert.isFalse(preventedB);
        yield* play
          .expect(Locator.attr("aria-label", "Go to page or action"))
          .toBeAbsent();
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
      })
    );

    it.effect("updates the page title as the route changes", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/charts/bars");
        yield* TestHost.settle;
        assert.include(play.root.head().title ?? "", "Charts");
        yield* goTo("/members/people");
        yield* TestHost.settle;
        assert.include(play.root.head().title ?? "", "Members");
        yield* goTo("/charts/lines");
        yield* TestHost.settle;
        assert.include(play.root.head().title ?? "", "Charts");
      })
    );

    it.effect("toggles the sidebar by keyboard", () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        viewport.emit(desktopViewport);
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
        yield* play.fire(byId("main-content"), "keydown", {
          code: "KeyB",
          key: "b",
          ctrl: true,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Open sidebar"))
          .toExist();
        yield* play.fire(byId("main-content"), "keydown", {
          code: "KeyB",
          key: "b",
          ctrl: true,
        });
        yield* play
          .expect(Locator.attr("aria-label", "Close sidebar"))
          .toExist();
      })
    );
  }
);

layer(
  makeAppTestLayer({
    projects: [
      {
        can: { archive: true, invite: true, money: true, update: true },
        doneTasks: 2,
        endsOn: "2027-03-01",
        hue: "violet",
        id: "p1",
        invoicesWaiting: 1,
        name: "Rumah Lestari",
        note: "House renovation",
        startsOn: "2026-12-01",
        totalTasks: 4,
      },
    ],
    workspaces: [
      {
        hue: null,
        name: "Studio Ruang",
        roleKey: "chair",
        tenantId: "tenant-1",
      },
    ],
  }),
  { buildPerTest: true }
)("Shared sample app project gate", (it) => {
  it.effect(
    "an unknown project shows the not-found body, not an empty board",
    () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/projects/nope/plan/board");
        yield* play.expect(Locator.text("This page does not exist")).toExist();
        yield* play.expect(Locator.text("No tasks yet")).toBeAbsent();
        yield* play.click(Locator.text("Back to home"));
        yield* play
          .expect(Locator.text("This page does not exist"))
          .toBeAbsent();
      })
  );

  it.effect("a known project opens its board", () =>
    Effect.gen(function* test() {
      viewport.emit(desktopViewport);
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* goTo("/projects/p1/plan/board");
      yield* play.expect(Locator.text("This page does not exist")).toBeAbsent();
    })
  );

  it.effect(
    "saving from ?new adds the task and returns to the plain board",
    () =>
      Effect.gen(function* test() {
        viewport.emit(desktopViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/projects/p1/plan/board?new=1");
        yield* play.expect(HtmlLocator.label("Title")).toExist();
        yield* play.fire(byId("board-task-title"), "input", {
          checked: false,
          composing: false,
          files: [],
          inputType: "insertText",
          value: "Paint the hallway",
        });
        yield* play.fire(Locator.tag("form"), "submit", {
          entries: [["title", "Paint the hallway"]],
          fields: { title: "Paint the hallway" },
        });
        yield* play.expect(Locator.text("Paint the hallway")).toExist();
        yield* play.expect(HtmlLocator.label("Title")).toBeAbsent();

        const router = yield* Router.Router;
        assert.strictEqual(router.location().url, "/projects/p1/plan/board");
      })
  );
});

layer(
  makeAppTestLayer({
    can: { createInvoice: false },
    projects: [
      {
        can: { archive: true, invite: true, money: true, update: true },
        doneTasks: 2,
        endsOn: "2027-03-01",
        hue: "violet",
        id: "p1",
        invoicesWaiting: 1,
        name: "Rumah Lestari",
        note: "House renovation",
        startsOn: "2026-12-01",
        totalTasks: 4,
      },
    ],
    workspaces: [
      {
        hue: null,
        name: "Studio Ruang",
        roleKey: "chair",
        tenantId: "tenant-1",
      },
    ],
  }),
  { buildPerTest: true }
)("Shared sample app invoices phone action", (it) => {
  it.effect(
    "money read without create shows no Add button on the phone bar",
    () =>
      Effect.gen(function* test() {
        viewport.emit(phoneViewport);
        const play = yield* Play.make(App, Router.props(AppRoute));

        yield* signIn(play);
        yield* goTo("/projects/p1/money/invoices");
        yield* play.expect(Locator.text("Toko Bangunan Jaya")).toExist();
        yield* play.expect(byId("add-invoice-btn")).toBeAbsent();
        yield* play.expect(byId("new-task-btn")).toBeAbsent();
      })
  );
});
