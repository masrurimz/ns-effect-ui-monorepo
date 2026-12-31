import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { Wheel, WheelGroup } from "./wheel.ts";
import type { WheelItem } from "./wheel.ts";

const items: readonly WheelItem[] = [
  { label: "Alpha", value: "a" },
  { label: "Bravo", value: "b" },
  { label: "Charlie", value: "c" },
  { label: "Delta", value: "d" },
  { label: "Echo", value: "e" },
];

const WheelFixtureMessage = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
});

const WheelFixtureModel = Schema.Struct({
  last: Schema.String,
  picks: Schema.Finite,
  value: Schema.String,
});

const Fixture = Html.component({
  message: WheelFixtureMessage,
  model: WheelFixtureModel,
  name: "WheelFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ last: "none", picks: 0, value: "b" }),
  update: {
    Picked: ($, { value }) =>
      $.evolve({
        last: value,
        picks: (picks) => picks + 1,
        value,
      }),
  },
  view: (h, model) =>
    h.div.children(
      WheelGroup(h).children(
        Wheel(h, {
          id: "hour",
          label: "Hour",
          items,
          onPicked: (value) => WheelFixtureMessage.Picked({ value }),
          value: model.value,
        })
      ),
      h.p
        .id("harness-log")
        .children(
          `value:${model.value}|picks:${model.picks}|last:${model.last}`
        )
    ),
});

const services = TestHost.layer();

const listbox = HtmlLocator.role("listbox", { name: "Hour" });

const harnessLog = Locator.attr("id", "harness-log");

const option = (label: string) => HtmlLocator.role("option", { name: label });

type WheelPlay = Pick<HtmlPlay.HtmlPlay<unknown, never, never>, "expect">;

const expectOnlySelected = (play: WheelPlay, selected: string) =>
  Effect.gen(function* check() {
    let selectedIndex = -1;

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];

      if (item === undefined) {
        continue;
      }

      if (item.label === selected) {
        selectedIndex = index;
      }

      yield* play
        .expect(option(item.label))
        .toHaveAttribute(
          "aria-selected",
          item.label === selected ? "true" : "false"
        );
    }

    yield* play
      .expect(listbox)
      .toHaveAttribute("aria-activedescendant", `hour-option-${selectedIndex}`);
  });

it.effect("exactly one row is selected at the start", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.expect(listbox).toExist();
    yield* expectOnlySelected(play, "Bravo");
    yield* play.expect(harnessLog).toHaveText(
      "value:b|picks:0|last:none"
    );
  }).pipe(Effect.provide(services))
);

it.effect("ArrowDown picks the next row and ArrowUp the previous", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.keydown(listbox, "ArrowDown");

    yield* expectOnlySelected(play, "Charlie");
    yield* play.expect(harnessLog).toHaveText(
      "value:c|picks:1|last:c"
    );

    yield* play.keydown(listbox, "ArrowUp");

    yield* expectOnlySelected(play, "Bravo");
    yield* play.expect(harnessLog).toHaveText(
      "value:b|picks:2|last:b"
    );
  }).pipe(Effect.provide(services))
);

it.effect("tapping a visible row picks it once", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(option("Delta"));

    yield* expectOnlySelected(play, "Delta");
    yield* play.expect(harnessLog).toHaveText(
      "value:d|picks:1|last:d"
    );

    yield* play.click(option("Delta"));

    yield* play.expectIgnored();

    yield* play.expect(harnessLog).toHaveText(
      "value:d|picks:1|last:d"
    );
  }).pipe(Effect.provide(services))
);

it.effect("Home and End pick the first and last rows", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.keydown(listbox, "End");

    yield* expectOnlySelected(play, "Echo");
    yield* play.expect(harnessLog).toHaveText(
      "value:e|picks:1|last:e"
    );

    yield* play.keydown(listbox, "Home");

    yield* expectOnlySelected(play, "Alpha");
    yield* play.expect(harnessLog).toHaveText(
      "value:a|picks:2|last:a"
    );
  }).pipe(Effect.provide(services))
);
