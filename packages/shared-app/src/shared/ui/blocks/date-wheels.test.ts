import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { dueQuickPicks } from "./date-wheels-model.ts";
import { DateWheelsSheet } from "./date-wheels.ts";

const DateWheelsMessage = UiSchema.TaggedEnum({
  ClearPressed: {},
  Closed: {},
  DateChanged: { date: Schema.String },
  DonePressed: {},
  NearChanged: { date: Schema.String, time: Schema.String },
});

const DateWheelsModel = Schema.Struct({
  clears: Schema.Finite,
  closes: Schema.Finite,
  date: Schema.String,
  dones: Schema.Finite,
  hasClear: Schema.Boolean,
  kind: Schema.Literals(["date", "near"]),
  last: Schema.String,
  max: Schema.NullOr(Schema.String),
  minuteStep: Schema.Finite,
  open: Schema.Boolean,
  time: Schema.String,
});

const byId = (id: string) => Locator.attr("id", id);

const minuteOption = (name: string) =>
  Locator.inside(
    HtmlLocator.role("listbox", { name: "Minute" }),
    HtmlLocator.role("option", { name })
  );

const Fixture = Html.component({
  message: DateWheelsMessage,
  model: DateWheelsModel,
  name: "DateWheelsFixture",
  props: Schema.Struct({
    clear: Schema.Boolean,
    date: Schema.String,
    kind: Schema.Literals(["date", "near"]),
    max: Schema.NullOr(Schema.String),
    minuteStep: Schema.Finite,
    open: Schema.Boolean,
    time: Schema.String,
  }),
}).make({
  init: ($) => ({
    clears: 0,
    closes: 0,
    date: $.props.date,
    dones: 0,
    hasClear: $.props.clear,
    kind: $.props.kind,
    minuteStep: $.props.minuteStep,
    last: "",
    max: $.props.max,
    open: $.props.open,
    time: $.props.time,
  }),
  update: {
    ClearPressed: ($) => $.evolve({ clears: $.model.clears + 1 }),
    Closed: ($) => $.evolve({ closes: $.model.closes + 1 }),
    DateChanged: ($, { date }) => $.evolve({ date, last: date }),
    DonePressed: ($) => $.evolve({ dones: $.model.dones + 1 }),
    NearChanged: ($, { date, time }) =>
      $.evolve({ date, last: `${date} ${time}`, time }),
  },
  view: (h, model) =>
    h.div.children(
      DateWheelsSheet(h, {
        clear: model.hasClear
          ? { label: "No due date", onPress: DateWheelsMessage.ClearPressed() }
          : undefined,
        draft:
          model.kind === "date"
            ? {
                date: model.date,
                kind: "date",
                onChange: (date) => DateWheelsMessage.DateChanged({ date }),
              }
            : {
                date: model.date,
                kind: "near",
                minuteStep: model.minuteStep,
                onChange: (date, time) =>
                  DateWheelsMessage.NearChanged({ date, time }),
                time: model.time,
              },
        id: "due-wheels",
        label: "Due",
        locale: "en-GB",
        max: model.max ?? undefined,
        onClose: DateWheelsMessage.Closed(),
        onDone: DateWheelsMessage.DonePressed(),
        open: model.open,
        picks: dueQuickPicks("2026-12-31"),
        today: "2026-12-31",
      }),
      h.p
        .id("wheels-log")
        .children(
          `date:${model.date}|time:${model.time}|done:${model.dones}|clear:${model.clears}|closed:${model.closes}|last:${model.last}`
        )
    ),
});

const services = TestHost.layer();

const nearProps = {
  clear: true,
  date: "2026-12-31",
  kind: "near" as const,
  max: null,
  minuteStep: 5,
  open: true,
  time: "09:00",
};

it.effect(
  "a quick pick moves the near day, keeps the time, and lights up",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, nearProps);

      yield* play.expect(Locator.text("Thu, 31 Dec at 09:00")).toExist();

      const tomorrow = HtmlLocator.role("button", { name: "Tomorrow" });

      yield* play.expect(tomorrow).toHaveAttribute("aria-pressed", "false");

      yield* play.click(tomorrow);

      yield* play.expect(tomorrow).toHaveAttribute("aria-pressed", "true");
      yield* play.expect(Locator.text("Fri, 1 Jan at 09:00")).toExist();
      yield* play
        .expect(byId("wheels-log"))
        .toHaveText(
          "date:2027-01-01|time:09:00|done:0|clear:0|closed:0|last:2027-01-01 09:00"
        );
    }).pipe(Effect.provide(services))
);

it.effect("changing the Month wheel from March to April emits 30 April", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      ...nearProps,
      date: "2027-03-31",
      kind: "date" as const,
    });

    const april = Locator.inside(
      HtmlLocator.role("listbox", { name: "Month" }),
      HtmlLocator.role("option", { name: "April" })
    );

    yield* play.expect(april).toExist();
    yield* play.click(april);

    yield* play.expect(Locator.text("Fri, 30 Apr 2027")).toExist();
    yield* play.expect(byId("wheels-log")).toHaveText(/date:2027-04-30\|/u);
    yield* play.expect(byId("wheels-log")).toHaveText(/last:2027-04-30$/u);
  }).pipe(Effect.provide(services))
);

it.effect("Done emits once per press", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, nearProps);

    yield* play.click(HtmlLocator.role("button", { name: "Due Done" }));

    yield* play.expect(byId("wheels-log")).toHaveText(/done:1\|/u);
  }).pipe(Effect.provide(services))
);

it.effect("Clear shows only when given", () =>
  Effect.gen(function* test() {
    const withoutClear = yield* HtmlPlay.make(Fixture, {
      ...nearProps,
      clear: false,
    });

    yield* withoutClear
      .expect(HtmlLocator.role("button", { name: "Due No due date" }))
      .toBeAbsent();

    const withClear = yield* HtmlPlay.make(Fixture, nearProps);

    const clear = HtmlLocator.role("button", { name: "Due No due date" });

    yield* withClear.expect(clear).toExist();
    yield* withClear.click(clear);

    yield* withClear.expect(byId("wheels-log")).toHaveText(/clear:1\|/u);
  }).pipe(Effect.provide(services))
);

it.effect("a pick outside max is disabled", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      ...nearProps,
      max: "2026-12-31",
    });

    const tomorrow = HtmlLocator.role("button", { name: "Tomorrow" });

    yield* play.expect(tomorrow).toHaveAttribute("data-disabled", "");
    yield* play.expect(tomorrow).toHaveAttribute("aria-pressed", "false");
  }).pipe(Effect.provide(services))
);

it.effect(
  "a fifteen minute step offers only stepped minutes, keeps 14:37, and Done preserves it",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {
        ...nearProps,
        minuteStep: 15,
        time: "14:37",
      });

      yield* play.expect(minuteOption("37")).toExist();
      yield* play.expect(minuteOption("45")).toExist();
      yield* play.expect(minuteOption("35")).toBeAbsent();

      yield* play.click(HtmlLocator.role("button", { name: "Due Done" }));

      yield* play
        .expect(byId("wheels-log"))
        .toHaveText(/time:14:37\|done:1\|/u);
    }).pipe(Effect.provide(services))
);

it.effect("the wheels are not in the page while the sheet is closed", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, { ...nearProps, open: false });

    yield* play
      .expect(HtmlLocator.role("listbox", { name: "Day" }))
      .toBeAbsent();
    yield* play
      .expect(HtmlLocator.role("listbox", { name: "Hour" }))
      .toBeAbsent();
  }).pipe(Effect.provide(services))
);
