import { layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Str from "effect/String";
import { Router } from "effect/ui";
import { HtmlLocator } from "effect/ui/html/testing";
import { Locator, Play } from "effect/ui/testing";

import { AppRoute } from "../shared/routes/index.ts";
import { byId, goTo, signIn } from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

const garbleOnce = (tag: string) => {
  let left = 1;

  return (body: string): boolean => {
    if (left === 0 || !Str.includes(tag)(body)) {
      return false;
    }

    left -= 1;

    return true;
  };
};

const tryAgain = HtmlLocator.role("button", { name: "Try again" });

layer(makeAppTestLayer({ garbleRpcReply: garbleOnce("projects.list") }), {
  buildPerTest: true,
})("a reply the shell cannot read", (it) => {
  it.effect("says so and recovers on Try again", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(tryAgain).toExist();
      yield* play.click(tryAgain);
      yield* play.expect(byId("new-task-btn")).toExist();
    })
  );
});

layer(makeAppTestLayer({ garbleRpcReply: garbleOnce("tasks.list") }), {
  buildPerTest: true,
})("a reply one page cannot read", (it) => {
  it.effect("keeps the menu and recovers on the same page", () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(App, Router.props(AppRoute));

      yield* signIn(play);
      yield* play.expect(tryAgain).toExist();
      yield* play.expect(Locator.attr("aria-label", "Workspace")).toExist();
      yield* goTo("/tasks/all");
      yield* play.click(tryAgain);
      yield* play.expect(tryAgain).toBeAbsent();
      yield* play
        .expect(
          HtmlLocator.role("heading", { name: "All tasks: 3 tasks still open" })
        )
        .toExist();
    })
  );
});
