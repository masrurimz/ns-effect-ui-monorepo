import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { DatePanel } from "./date-panel.ts";
import { dueQuickPicks } from "./date-wheels-model.ts";

const PanelMessage = UiSchema.TaggedEnum({
  Cleared: {},
  Committed: {
    day: Schema.String,
    hour: Schema.NullOr(Schema.Finite),
    minute: Schema.NullOr(Schema.Finite),
  },
});

const PanelModel = Schema.Struct({
  last: Schema.String,
  commits: Schema.Finite,
  clears: Schema.Finite,
});

const makeFixture = (props: {
  readonly kind: "date-time" | "date-only" | "month-only";
  readonly seedDay: string;
  readonly seedTime?: string;
  readonly value: string | null;
  readonly max?: string;
  readonly min?: string;
  readonly minuteStep?: number;
}) =>
  Html.component({
    message: PanelMessage,
    model: PanelModel,
    name: "DatePanelFixture",
    props: Schema.Struct({}),
  }).make({
    init: () => ({ last: "none", commits: 0, clears: 0 }),
    update: {
      Cleared: ($) => $.evolve({ clears: (n) => n + 1, last: "cleared" }),
      Committed: ($, { day, hour, minute }) =>
        $.evolve({
          commits: (n) => n + 1,
          last: `${day} ${hour ?? "-"}:${minute ?? "-"}`,
        }),
    },
    view: (h, model) =>
      h.div.children(
        DatePanel(h, {
          key: "panel",
          onEmit: {
            Cleared: () => PanelMessage.Cleared(),
            Committed: ({ day, hour, minute }) =>
              PanelMessage.Committed({ day, hour, minute }),
          },
          props: {
            kind: props.kind,
            seedDay: props.seedDay,
            seedTime: props.seedTime ?? "14:35",
            value: props.value,
            max: props.max,
            min: props.min,
            minuteStep: props.minuteStep,
            picks: dueQuickPicks("2026-12-31"),
            today: "2026-12-31",
          },
        }),
        h.p
          .id("panel-log")
          .children(
            `last:${model.last}|commits:${model.commits}|clears:${model.clears}`
          )
      ),
  });

const services = TestHost.layer();

const input = HtmlLocator.role("textbox", { name: "Date and time" });

it.effect("renders the draft text and hour/min columns", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.expect(input).toHaveValue("Fri 1 Jan 2027, 14:35");
    yield* play.expect(HtmlLocator.role("listbox", { name: "Hour" })).toExist();
    yield* play.expect(HtmlLocator.role("listbox", { name: "Min" })).toExist();
    yield* play.expect(Locator.text("Mon")).toExist();
  }).pipe(Effect.provide(services))
);

it.effect("typing a full date and time then Enter saves it", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.type(input, "2 Jan 2027, 16:20");
    yield* play.keydown(input, "Enter");
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/commits:1/u);
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2027-01-02 16:20/u);
  }).pipe(Effect.provide(services))
);

it.effect("typing a bare time joins the minute list and Enter saves it", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.type(input, "14:37");
    yield* play
      .expect(
        Locator.inside(
          HtmlLocator.role("listbox", { name: "Min" }),
          HtmlLocator.role("option", { name: "37" })
        )
      )
      .toExist();
    yield* play.keydown(input, "Enter");
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2027-01-01 14:37/u);
  }).pipe(Effect.provide(services))
);

it.effect("invalid text on Enter saves nothing and shows a hint", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.type(input, "31 Feb 2027, 14:35");
    yield* play.keydown(input, "Enter");
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/commits:0/u);
    yield* play.expect(input).toHaveAttribute("aria-invalid", "true");
    yield* play.expect(Locator.text("Try 1 Jan 2027, 14:35")).toExist();
  }).pipe(Effect.provide(services))
);

it.effect("hour and minute clicks save 14:35", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "09:00",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Hour" }),
        HtmlLocator.role("option", { name: "14" })
      )
    );
    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Min" }),
        HtmlLocator.role("option", { name: "35" })
      )
    );
    yield* play.click(HtmlLocator.role("button", { name: "Done" }));
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2027-01-01 14:35/u);
  }).pipe(Effect.provide(services))
);

it.effect("the month grid jumps to Feb 2028 and day 29 saves", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.click(HtmlLocator.role("button", { name: /January 2027/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Next year" }));
    yield* play.click(HtmlLocator.role("button", { name: "Feb" }));
    yield* play
      .expect(HtmlLocator.role("button", { name: /February 29, 2028/u }))
      .toExist();
    yield* play.click(
      HtmlLocator.role("button", { name: /February 29, 2028/u })
    );
    yield* play.click(HtmlLocator.role("button", { name: "Done" }));
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2028-02-29 14:35/u);
  }).pipe(Effect.provide(services))
);

it.effect("date only: one click on a day saves and closes", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-only",
        seedDay: "2027-01-01",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.click(
      HtmlLocator.role("button", { name: /January 15, 2027/u })
    );
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2027-01-15 -:-/u);
    yield* play
      .expect(HtmlLocator.role("button", { name: "Done" }))
      .toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("a typed date past max is blocked with the limit named", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: "2027-01-01",
        max: "2027-01-10",
      }),
      {}
    );

    yield* play.type(input, "20 Jan 2027, 14:35");
    yield* play.keydown(input, "Enter");
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/commits:0/u);
    yield* play
      .expect(Locator.text("Pick Sun 10 Jan 2027 or earlier"))
      .toExist();
  }).pipe(Effect.provide(services))
);

it.effect("fifteen minute steps show 00, 15, 30, 45", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:45",
        value: "2027-01-01",
        minuteStep: 15,
      }),
      {}
    );

    const minutes = HtmlLocator.role("listbox", { name: "Min" });

    yield* play
      .expect(
        Locator.inside(minutes, HtmlLocator.role("option", { name: "15" }))
      )
      .toExist();
    yield* play
      .expect(
        Locator.inside(minutes, HtmlLocator.role("option", { name: "20" }))
      )
      .toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("typing is left alone and Tomorrow lights for 1 January", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-01",
        seedTime: "14:35",
        value: null,
      }),
      {}
    );

    yield* play
      .expect(HtmlLocator.role("button", { name: "Tomorrow" }))
      .toHaveAttribute("aria-pressed", "true");
    yield* play.type(input, "2 Jan");
    yield* play.expect(input).toHaveValue("2 Jan");
    yield* play.keydown(input, "Enter");
    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2027-01-02 14:35/u);
  }).pipe(Effect.provide(services))
);

it.effect(
  "month-only: one click on a month grid button saves the month and closes",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(
        makeFixture({
          kind: "month-only",
          seedDay: "2027-01-01",
          value: "2027-01-01",
        }),
        {}
      );

      yield* play
        .expect(HtmlLocator.role("textbox", { name: "Month" }))
        .toHaveValue("Jan 2027");

      yield* play.click(HtmlLocator.role("button", { name: "Feb" }));

      yield* play
        .expect(Locator.attr("id", "panel-log"))
        .toHaveText(/commits:1\|/u);
      yield* play
        .expect(Locator.attr("id", "panel-log"))
        .toHaveText(/last:2027-02-01 -:-/u);
    }).pipe(Effect.provide(services))
);

it.effect("month-only: typing Feb 2028 and Enter saves the month", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "month-only",
        seedDay: "2027-01-01",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.type(
      HtmlLocator.role("textbox", { name: "Month" }),
      "Feb 2028"
    );
    yield* play.keydown(
      HtmlLocator.role("textbox", { name: "Month" }),
      "Enter"
    );

    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2028-02-01 -:-/u);
  }).pipe(Effect.provide(services))
);

it.effect("month-only: typing 2028-02 and Enter saves the month", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "month-only",
        seedDay: "2027-01-01",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.type(HtmlLocator.role("textbox", { name: "Month" }), "2028-02");
    yield* play.keydown(
      HtmlLocator.role("textbox", { name: "Month" }),
      "Enter"
    );

    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2028-02-01 -:-/u);
  }).pipe(Effect.provide(services))
);

it.effect("month-only: typing 02/2028 and Enter saves the month", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "month-only",
        seedDay: "2027-01-01",
        value: "2027-01-01",
      }),
      {}
    );

    yield* play.type(HtmlLocator.role("textbox", { name: "Month" }), "02/2028");
    yield* play.keydown(
      HtmlLocator.role("textbox", { name: "Month" }),
      "Enter"
    );

    yield* play
      .expect(Locator.attr("id", "panel-log"))
      .toHaveText(/last:2028-02-01 -:-/u);
  }).pipe(Effect.provide(services))
);

it.effect("jumping to a month keeps the picked day", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(
      makeFixture({
        kind: "date-time",
        seedDay: "2027-01-31",
        seedTime: "14:35",
        value: null,
      }),
      {}
    );

    yield* play.click(HtmlLocator.role("button", { name: /January 2027/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Feb" }));
    yield* play.expect(input).toHaveValue("Sun 31 Jan 2027, 14:35");
  }).pipe(Effect.provide(services))
);
