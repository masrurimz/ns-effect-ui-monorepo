import { it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { dueQuickPicks } from "../date-wheels-model.ts";
import { DateRow } from "./date-row.ts";
import { FormCard } from "./form-card.ts";
import { MoneyRow } from "./money-row.ts";
import { TextRow } from "./text-row.ts";

const FormRowsMessage = UiSchema.TaggedEnum({
  DateChanged: { value: Schema.String },
  DateDraft: { value: Schema.NullOr(Schema.String) },
  DateMonth: { month: Schema.String },
  DateOpen: { open: Schema.Boolean },
  EmailChanged: { value: Schema.String },
  LockedChanged: { value: Schema.String },
  MoneyChanged: { value: Schema.String },
  ToggledSurface: {},
});

const FormRowsModel = Schema.Struct({
  dateDraft: Schema.NullOr(Schema.String),
  dateMonth: Schema.String,
  dateOpen: Schema.Boolean,
  dateValue: Schema.String,
  email: Schema.String,
  lockedValue: Schema.String,
  money: Schema.String,
  phone: Schema.Boolean,
});

const byId = (id: string) => Locator.attr("id", id);

const Fixture = Html.component({
  message: FormRowsMessage,
  model: FormRowsModel,
  name: "FormRowsFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    dateDraft: null,
    dateMonth: "2026-12-01",
    dateOpen: false,
    dateValue: "2026-12-31",
    email: "raka@example",
    lockedValue: "ABC-123",
    money: "",
    phone: false,
  }),
  update: {
    DateChanged: ($, { value }) =>
      $.evolve({
        dateDraft: value === "" ? null : value,
        dateMonth:
          value === "" ? $.model.dateMonth : `${Str.slice(value, 0, 7)}-01`,
        dateOpen: false,
        dateValue: value,
      }),
    DateDraft: ($, { value }) => $.evolve({ dateDraft: value }),
    DateMonth: ($, { month }) => $.evolve({ dateMonth: month }),
    DateOpen: ($, { open }) => {
      let dateDraft: string | null = $.model.dateDraft;

      if (open) {
        dateDraft = $.model.dateValue === "" ? null : $.model.dateValue;
      }

      return $.evolve({ dateDraft, dateOpen: open });
    },
    EmailChanged: ($, { value }) => $.evolve({ email: value }),
    LockedChanged: ($, { value }) => $.evolve({ lockedValue: value }),
    MoneyChanged: ($, { value }) => $.evolve({ money: value }),
    ToggledSurface: ($) => $.evolve({ phone: (phone) => !phone }),
  },
  view: (h, model) => {
    const surface = model.phone ? "sheet" : "popover";

    return h.div.children(
      Button(h, {
        onPress: FormRowsMessage.ToggledSurface(),
        size: "touch",
      })
        .id("toggle-surface-btn")
        .children("Toggle surface"),
      FormCard(h, {
        children: [
          MoneyRow(h, {
            id: "money-input",
            label: "Amount",
            onClear: () => FormRowsMessage.MoneyChanged({ value: "" }),
            onInput: (value) => FormRowsMessage.MoneyChanged({ value }),
            value: model.money,
          }),
          TextRow(h, {
            error: Str.includes(model.email, ".")
              ? undefined
              : "Add the part after the dot, like .com",
            id: "email-input",
            label: "Email",
            onInput: (value) => FormRowsMessage.EmailChanged({ value }),
            value: model.email,
          }),
          TextRow(h, {
            id: "locked-input",
            label: "Project code",
            locked: true,
            onInput: (value) => FormRowsMessage.LockedChanged({ value }),
            value: model.lockedValue,
          }),
          DateRow(h, {
            id: "due-input",
            label: "Due",
            max: "2028-12-31",
            min: "2026-01-01",
            month: model.dateMonth,
            onChange: (value) => FormRowsMessage.DateChanged({ value }),
            onDraftChange: (value) => FormRowsMessage.DateDraft({ value }),
            onMonthChange: (month) => FormRowsMessage.DateMonth({ month }),
            onOpenChange: (open) => FormRowsMessage.DateOpen({ open }),
            open: model.dateOpen,
            optional: true,
            picks: dueQuickPicks("2026-12-15"),
            draft: model.dateDraft,
            surface,
            value: model.dateValue,
          }),
        ],
      }),
      h.p
        .id("harness-log")
        .children(
          `money:${model.money}|date:${model.dateValue}|locked:${model.lockedValue}`
        )
    );
  },
});

const services = TestHost.layer();

it.effect("groups money while typing and emits plain digits", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.type(byId("money-input"), "240000000");
    yield* play.expect(byId("money-input")).toHaveValue("240.000.000");
    yield* play.expect(byId("harness-log")).toHaveText(/money:240000000/u);
    yield* play.expect(Locator.text("240 million")).toExist();
  }).pipe(Effect.provide(services))
);

it.effect("announces an invalid row's error through its description", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play
      .expect(byId("email-input"))
      .toHaveAttribute("aria-invalid", "true");
    yield* play.expect(byId("email-input")).toHaveAttribute("aria-describedby");
    yield* play
      .expect(
        byId(
          play.root.get(byId("email-input")).attrs?.["aria-describedby"] ?? ""
        )
      )
      .toHaveText(/Add the part after the dot/u);
  }).pipe(Effect.provide(services))
);

it.effect("a locked row can be read but not edited", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.expect(byId("locked-input")).toHaveValue("ABC-123");
    yield* play.expect(byId("locked-input")).toHaveAttribute("readonly", "");
  }).pipe(Effect.provide(services))
);

it.effect("picking a day in the popover emits the YYYY-MM-DD value", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(
      HtmlLocator.role("button", { name: /December 15, 2026/u })
    );
    yield* play.expect(byId("harness-log")).toHaveText(/date:2026-12-15/u);
    yield* play
      .expect(HtmlLocator.role("button", { name: /Tue 15 Dec 2026/u }))
      .toExist();
  }).pipe(Effect.provide(services))
);

it.effect("picking a day in the sheet commits on Done", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));
    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Day" }),
        HtmlLocator.role("option", { name: "20" })
      )
    );
    yield* play.click(HtmlLocator.role("button", { name: "Due Done" }));
    yield* play.expect(byId("harness-log")).toHaveText(/date:2026-12-20/u);
  }).pipe(Effect.provide(services))
);

it.effect("clearing an optional date emits empty", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play
      .expect(HtmlLocator.role("button", { name: "Clear Due" }))
      .toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Clear Due" }));
    yield* play.expect(byId("harness-log")).toHaveText(/date:\|/u);
    yield* play
      .expect(HtmlLocator.role("button", { name: /Pick a date/u }))
      .toExist();
  }).pipe(Effect.provide(services))
);

it.effect("picking a quick pick in the popover emits its date", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.expect(byId("harness-log")).toHaveText(/date:2026-12-16/u);
    yield* play
      .expect(HtmlLocator.role("button", { name: /16 Dec 2026/u }))
      .toExist();
  }).pipe(Effect.provide(services))
);

it.effect("the desktop month and year menus show February 2028", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.change(HtmlLocator.role("combobox", { name: "Month" }), "2");
    yield* play.change(HtmlLocator.role("combobox", { name: "Year" }), "2028");
    yield* play
      .expect(HtmlLocator.role("button", { name: /February 10, 2028/u }))
      .toExist();
    yield* play.click(
      HtmlLocator.role("button", { name: /February 10, 2028/u })
    );
    yield* play.expect(byId("harness-log")).toHaveText(/date:2028-02-10/u);
  }).pipe(Effect.provide(services))
);

it.effect("closing the sheet keeps the old value", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));
    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Day" }),
        HtmlLocator.role("option", { name: "20" })
      )
    );
    yield* play.click(HtmlLocator.role("button", { name: "Close" }));
    yield* play.expect(byId("harness-log")).toHaveText(/date:2026-12-31/u);
  }).pipe(Effect.provide(services))
);

it.effect("clearing in the sheet empties an optional date", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));
    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Due Clear" }));
    yield* play.expect(byId("harness-log")).toHaveText(/date:\|/u);
  }).pipe(Effect.provide(services))
);

it.effect("an empty sheet opens on today and Done saves it", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const opened = Str.slice(
      DateTime.toDateUtc(DateTime.nowUnsafe()).toISOString(),
      0,
      10
    );

    let expected = opened;

    if (opened < "2026-01-01") {
      expected = "2026-01-01";
    } else if (opened > "2028-12-31") {
      expected = "2028-12-31";
    }

    yield* play.click(HtmlLocator.role("button", { name: "Clear Due" }));
    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));
    yield* play.click(HtmlLocator.role("button", { name: /Pick a date/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Due Done" }));
    yield* play
      .expect(byId("harness-log"))
      .toHaveText(new RegExp(`date:${expected}\\|`, "u"));
  }).pipe(Effect.provide(services))
);
