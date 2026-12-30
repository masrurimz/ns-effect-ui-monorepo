import { layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { Router } from "effect/ui";
import { Play } from "effect/ui/testing";

import { AppRoute } from "../shared/routes/index.ts";
import { goTo, signIn, circleT3, doneDots } from "./app-test-helpers.ts";
import { makeAppTestLayer } from "./app-test-layer.ts";
import { App } from "./app.ts";

layer(makeAppTestLayer(), { buildPerTest: true })(
  "Shared sample app task finish state",
  (it) => {
    it.effect(
      "marks only the just-finished task, with six dots, and clears on the next toggle",
      () =>
        Effect.gen(function* test() {
          const play = yield* Play.make(App, Router.props(AppRoute));

          yield* signIn(play);
          yield* goTo("/tasks/all");

          yield* play.expect(circleT3("false", "false")).toExist();
          yield* play.expect(doneDots).toHaveCount(0);

          yield* play.click(circleT3("false", "false"));

          yield* play.expect(circleT3("false", "false")).toBeAbsent();

          yield* goTo("/tasks/done");

          yield* play.expect(circleT3("true", "true")).toExist();
          yield* play.expect(doneDots).toHaveCount(6);

          yield* play.click(circleT3("true", "true"));

          yield* play.expect(circleT3("true", "true")).toBeAbsent();

          yield* goTo("/tasks/all");

          yield* play.expect(circleT3("false", "false")).toExist();
          yield* play.expect(doneDots).toHaveCount(0);
        })
    );
  }
);
