import { it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { TimeOfDay } from "effect/ui/kit";
import { Locator, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { DatePicker, DatePickerMinuteDraft } from "./date-picker.ts";
import { dueQuickPicks } from "./date-wheels-model.ts";

const PickerMessage = UiSchema.TaggedEnum({
  Changed: { value: Schema.NullOr(Schema.DateTimeUtc) },
  DraftChanged: { draft: DatePickerMinuteDraft },
  OpenChanged: { open: Schema.Boolean },
  SurfaceToggled: {},
});

const PickerModel = Schema.Struct({
  draft: DatePickerMinuteDraft,
  open: Schema.Boolean,
  phone: Schema.Boolean,
  value: Schema.NullOr(Schema.DateTimeUtc),
});

const epochOf = (value: DateTime.Utc | null): number | null =>
  value === null ? null : value.epochMilliseconds;

const byId = (id: string) => Locator.attr("id", id);

const Fixture = Html.component({
  message: PickerMessage,
  model: PickerModel,
  name: "DatePickerFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    draft: {
      date: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      time: TimeOfDay.make("09:00"),
    },
    open: false,
    phone: false,
    value: null,
  }),
  update: {
    Changed: ($, { value }) => $.evolve({ open: false, value }),
    DraftChanged: ($, { draft }) => $.set({ ...$.model, draft }),
    OpenChanged: ($, { open }) => $.evolve({ open }),
    SurfaceToggled: ($) => $.evolve({ phone: (phone) => !phone }),
  },
  view: (h, model) => {
    const surface = model.phone ? "sheet" : "popover";

    return h.div.children(
      Button(h, { onPress: PickerMessage.SurfaceToggled() })
        .id("toggle-surface-btn")
        .children("Toggle surface"),
      DatePicker(h, {
        draft: model.draft,
        id: "due-picker",
        label: "Due",
        locale: "en-US",
        max: "2027-01-01",
        onChange: (value) => PickerMessage.Changed({ value }),
        onDraftChange: (draft) => PickerMessage.DraftChanged({ draft }),
        onOpenChange: (open) => PickerMessage.OpenChanged({ open }),
        open: model.open,
        picks: dueQuickPicks("2027-01-01"),
        precision: "minute",
        surface,
        timeZone: "Asia/Jakarta",
        value: model.value,
      }),
      h.p
        .id("picker-log")
        .children(`value:${epochOf(model.value) ?? "none"}|open:${model.open}`)
    );
  },
});

const services = TestHost.layer();

it.effect("minute without an anchor opens the row and commits on desktop", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.expect(HtmlLocator.role("button", { name: /Due/u })).toExist();
    yield* play.click(HtmlLocator.role("button", { name: /Due/u }));
    yield* play.expect(Locator.attr("aria-label", "Choose Due")).toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Today" }));
    yield* play.click(HtmlLocator.role("button", { name: "Done" }));

    yield* play
      .expect(byId("picker-log"))
      .toHaveText(/value:1798768800000\|open:false/u);
  }).pipe(Effect.provide(services))
);

it.effect(
  "minute without an anchor opens the sheet and commits on the phone",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {});

      yield* play.click(byId("toggle-surface-btn"));
      yield* play.click(HtmlLocator.role("button", { name: /Due/u }));
      yield* play.expect(Locator.text("Due")).toExist();
      yield* play.click(HtmlLocator.role("button", { name: "Due Done" }));

      yield* play
        .expect(byId("picker-log"))
        .toHaveText(/value:1798768800000\|open:false/u);
    }).pipe(Effect.provide(services))
);

it.effect("minute max disables a later quick pick", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: /Due/u }));

    const tomorrow = HtmlLocator.role("button", { name: "Tomorrow" });

    yield* play.expect(tomorrow).toHaveAttribute("data-disabled", "");
  }).pipe(Effect.provide(services))
);

const MonthMessage = UiSchema.TaggedEnum({
  Changed: { value: Schema.String },
  DraftChanged: { draft: Schema.NullOr(Schema.String) },
  OpenChanged: { open: Schema.Boolean },
});

const MonthFixture = Html.component({
  message: MonthMessage,
  model: Schema.Struct({
    draft: Schema.NullOr(Schema.String),
    open: Schema.Boolean,
    value: Schema.String,
  }),
  name: "MonthPickerFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ draft: null, open: false, value: "2027-01" }),
  update: {
    Changed: ($, { value }) => $.evolve({ open: false, value }),
    DraftChanged: ($, { draft }) => $.evolve({ draft }),
    OpenChanged: ($, { open }) => $.evolve({ open }),
  },
  view: (h, model) =>
    h.div.children(
      DatePicker(h, {
        draft: model.draft,
        id: "month-picker",
        label: "Month",
        max: "2027-12",
        min: "2026-01",
        onChange: (value) => MonthMessage.Changed({ value }),
        onDraftChange: (draft) => MonthMessage.DraftChanged({ draft }),
        onOpenChange: (open) => MonthMessage.OpenChanged({ open }),
        open: model.open,
        picks: [
          { date: "2027-01", label: "Jan" },
          { date: "2027-02", label: "Feb" },
        ],
        precision: "month",
        surface: "sheet",
        value: model.value,
      }),
      h.p.id("month-log").children(`value:${model.value}|open:${model.open}`)
    ),
});

it.effect("month commits on the phone sheet", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(MonthFixture, {});

    yield* play.click(HtmlLocator.role("button", { name: /Month/u }));
    yield* play
      .expect(
        Locator.inside(
          HtmlLocator.role("listbox", { name: "Month" }),
          HtmlLocator.role("option", { name: "February" })
        )
      )
      .toExist();
    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Month" }),
        HtmlLocator.role("option", { name: "February" })
      )
    );
    yield* play.click(HtmlLocator.role("button", { name: "Month Done" }));

    yield* play
      .expect(byId("month-log"))
      .toHaveText(/value:2027-02\|open:false/u);
  }).pipe(Effect.provide(services))
);
