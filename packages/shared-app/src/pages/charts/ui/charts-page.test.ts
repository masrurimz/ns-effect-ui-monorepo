import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { ChartsPage } from "./charts-page.ts";

it.effect("bars shows only bar charts", () =>
  Effect.gen(function* run() {
    const play = yield* Play.make(ChartsPage, { view: "bars" });

    yield* play.expect(Locator.text("Stacked Bar")).toExist();
    yield* play.expect(Locator.text("Grouped Bar")).toExist();
    yield* play.expect(Locator.text("Horizontal Bar")).toExist();
    yield* play.expect(Locator.text("Line with Dots")).toBeAbsent();
    yield* play.expect(Locator.text("Pie")).toBeAbsent();
  }).pipe(Effect.provide(TestHost.layer()))
);

it.effect("lines shows line, area and radar charts", () =>
  Effect.gen(function* run() {
    const play = yield* Play.make(ChartsPage, { view: "lines" });

    yield* play.expect(Locator.text("Line with Dots")).toExist();
    yield* play.expect(Locator.text("Stacked Area")).toExist();
    yield* play.expect(Locator.text("Radar")).toExist();
    yield* play.expect(Locator.text("Stacked Bar")).toBeAbsent();
    yield* play.expect(Locator.text("Donut")).toBeAbsent();
  }).pipe(Effect.provide(TestHost.layer()))
);

it.effect("shares shows pie, donut and radial charts", () =>
  Effect.gen(function* run() {
    const play = yield* Play.make(ChartsPage, { view: "shares" });

    yield* play.expect(Locator.text("Pie")).toExist();
    yield* play.expect(Locator.text("Donut")).toExist();
    yield* play.expect(Locator.text("Radial")).toExist();
    yield* play.expect(Locator.text("Stacked Bar")).toBeAbsent();
    yield* play.expect(Locator.text("Line with Dots")).toBeAbsent();
  }).pipe(Effect.provide(TestHost.layer()))
);
