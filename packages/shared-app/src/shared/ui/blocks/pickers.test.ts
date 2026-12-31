import { expect, it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { TimeOfDay } from "effect/ui/kit";
import { Locator, Story, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { PickerCombobox } from "./picker-combobox.ts";
import { PickerDateTime } from "./picker-date-time.ts";
import { formatDueAt } from "./picker-due.ts";
import { PickerSelect } from "./picker-select.ts";

const PickerFixtureMessage = UiSchema.TaggedEnum({
  DueCommitted: { value: Schema.NullOr(Schema.Finite) },
  DueDraftDate: { date: Schema.NullOr(Schema.String) },
  DueDraftDateTime: { date: Schema.String, time: Schema.String },
  DueDraftMonth: { month: Schema.String },
  DueDraftTime: { time: Schema.NullOr(Schema.String) },
  DueDayPicked: {},
  DueOpen: { open: Schema.Boolean },
  PriorityOpen: { open: Schema.Boolean },
  PriorityPicked: { value: Schema.String },
  TagCleared: {},
  TagInput: { value: Schema.String },
  TagOpen: { open: Schema.Boolean },
  TagPicked: { value: Schema.String },
  TagQuery: { value: Schema.String },
  ToggledSurface: {},
});

const PickerFixtureModel = Schema.Struct({
  draftDate: Schema.NullOr(Schema.String),
  draftMonth: Schema.String,
  draftTime: Schema.NullOr(Schema.String),
  dueOpen: Schema.Boolean,
  dueValue: Schema.NullOr(Schema.Finite),
  phone: Schema.Boolean,
  priority: Schema.String,
  priorityOpen: Schema.Boolean,
  tag: Schema.NullOr(Schema.String),
  tagOpen: Schema.Boolean,
  tagQuery: Schema.String,
});

const priorities = [
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
];

const tags = [
  { label: "Work", value: "Work" },
  { label: "Home", value: "Home" },
  { label: "Urgent", value: "Urgent" },
];

const utcDate = (date: string | null) =>
  date === null ? null : DateTime.makeUnsafe(`${date}T00:00:00Z`);

const Fixture = Html.component({
  message: PickerFixtureMessage,
  model: PickerFixtureModel,
  name: "PickerFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    draftDate: null,
    draftMonth: "2026-12-01",
    draftTime: null,
    dueOpen: false,
    dueValue: null,
    phone: true,
    priority: "medium",
    priorityOpen: false,
    tag: null,
    tagOpen: false,
    tagQuery: "",
  }),
  update: {
    DueCommitted: ($, { value }) =>
      $.evolve({ dueOpen: false, dueValue: value }),
    DueDraftDate: ($, { date }) => $.evolve({ draftDate: date }),
    DueDraftDateTime: ($, { date, time }) =>
      $.evolve({ draftDate: date, draftTime: time }),
    DueDraftMonth: ($, { month }) => $.evolve({ draftMonth: month }),
    DueDraftTime: ($, { time }) => $.evolve({ draftTime: time }),
    DueDayPicked: ($) => $.evolve({ dueOpen: false }),
    DueOpen: ($, { open }) => $.evolve({ dueOpen: open }),
    PriorityOpen: ($, { open }) => $.evolve({ priorityOpen: open }),
    PriorityPicked: ($, { value }) =>
      $.evolve({ priority: value, priorityOpen: false }),
    TagCleared: ($) => $.evolve({ tag: null, tagOpen: false, tagQuery: "" }),
    TagInput: ($, { value }) => $.evolve({ tag: value === "" ? null : value }),
    TagOpen: ($, { open }) =>
      $.evolve({
        tagOpen: open,
        tagQuery: open ? $.model.tagQuery : "",
      }),
    TagPicked: ($, { value }) =>
      $.evolve({ tag: value, tagOpen: false, tagQuery: "" }),
    TagQuery: ($, { value }) => $.evolve({ tagQuery: value }),
    ToggledSurface: ($) => $.evolve({ phone: (phone) => !phone }),
  },
  view: (h, model) => {
    const surface = model.phone ? "sheet" : "popover";

    const dueText =
      model.dueValue === null
        ? "No due date"
        : formatDueAt(
            DateTime.makeUnsafe(model.dueValue),
            "Asia/Jakarta",
            "en-US"
          );

    return h.div.children(
      surface === "sheet"
        ? Button(h, {
            onPress: PickerFixtureMessage.DueOpen({ open: true }),
            size: "touch",
          })
            .attr("aria-label", `Due date ${dueText}`)
            .children(h.span.id("due-picker-value").children(dueText))
        : null,
      Button(h, {
        onPress: PickerFixtureMessage.ToggledSurface(),
        size: "touch",
      })
        .id("toggle-surface-btn")
        .children("Toggle surface"),
      PickerCombobox(h, {
        id: "tag-combobox",
        items: tags,
        label: "Tag",
        newItemFields: () => ({ description: "New tag" }),
        onCleared: () => PickerFixtureMessage.TagCleared(),
        onInputValue: (value) => PickerFixtureMessage.TagInput({ value }),
        onOpenChange: (open) => PickerFixtureMessage.TagOpen({ open }),
        onPicked: (value) => PickerFixtureMessage.TagPicked({ value }),
        onQuery: (value) => PickerFixtureMessage.TagQuery({ value }),
        open: model.tagOpen,
        placeholder: "No tag",
        query: model.tagQuery,
        surface,
        value: model.tag,
      }),
      PickerSelect(h, {
        id: "priority-select",
        items: priorities,
        label: "Priority",
        onOpenChange: (open) => PickerFixtureMessage.PriorityOpen({ open }),
        onPicked: (value) => PickerFixtureMessage.PriorityPicked({ value }),
        open: model.priorityOpen,
        placeholder: "Select priority",
        surface,
        value: model.priority,
      }),
      PickerDateTime(h, {
        draftDate: utcDate(model.draftDate),
        draftMonth: DateTime.makeUnsafe(`${model.draftMonth}T00:00:00Z`),
        draftTime:
          model.draftTime === null ? null : TimeOfDay.make(model.draftTime),
        id: "due-picker",
        label: "Due date",
        locale: "en-US",
        onCommit: (value) =>
          PickerFixtureMessage.DueCommitted({
            value: value === null ? null : value.epochMilliseconds,
          }),
        onDayPicked: () => PickerFixtureMessage.DueDayPicked(),
        onDraftDate: (date) =>
          PickerFixtureMessage.DueDraftDate({
            date: date === null ? null : DateTime.formatIsoDateUtc(date),
          }),
        onDraftDateTime: (date, time) =>
          PickerFixtureMessage.DueDraftDateTime({
            date: DateTime.formatIsoDateUtc(date),
            time: String(time),
          }),
        onDraftMonth: (month) =>
          PickerFixtureMessage.DueDraftMonth({
            month: DateTime.formatIsoDateUtc(month),
          }),
        onDraftTime: (time) =>
          PickerFixtureMessage.DueDraftTime({
            time: time === null ? null : String(time),
          }),
        onOpenChange: (open) => PickerFixtureMessage.DueOpen({ open }),
        open: model.dueOpen,
        surface,
        timeZone: "Asia/Jakarta",
        value:
          model.dueValue === null ? null : DateTime.makeUnsafe(model.dueValue),
      })
    );
  },
});

const services = TestHost.layer();

const optionIn = (name: string) =>
  Locator.and(HtmlLocator.role("option", { name }), Locator.tag("div"));

const sheetDialog = (label: string) =>
  Locator.and(Locator.tag("dialog"), Locator.attr("aria-label", label));

const choiceIn = (name: string) =>
  Locator.inside(
    HtmlLocator.role("group", { name: "Priority" }),
    HtmlLocator.role("button", { name })
  );

it.effect("picks a priority in the sheet without a text field", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Priority Medium" }));
    yield* play
      .expect(choiceIn("Priority Medium"))
      .toHaveAttribute("aria-current", "true");
    yield* play
      .expect(HtmlLocator.role("combobox", { name: "Priority" }))
      .toBeAbsent();
    yield* play.click(choiceIn("Priority High"));
    yield* play.expect(choiceIn("Priority High")).toBeAbsent();
    yield* play
      .expect(HtmlLocator.role("button", { name: "Priority High" }))
      .toExist();
  }).pipe(Effect.provide(services))
);

it.effect("closes the priority sheet on Escape without picking", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const trigger = HtmlLocator.role("button", { name: "Priority Medium" });

    yield* play.click(trigger);
    yield* play.expect(choiceIn("Priority High")).toExist();
    yield* play.fire(sheetDialog("Priority"), "cancel", {});
    yield* play.expect(choiceIn("Priority High")).toBeAbsent();
    yield* play.expect(trigger).toExist();
  }).pipe(Effect.provide(services))
);

it.effect(
  "filters tags as you type in the sheet, picks existing and new tags",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {});

      const input = HtmlLocator.role("combobox", { name: "Search tags" });

      yield* play
        .expect(HtmlLocator.role("button", { name: "Tag No tag" }))
        .toExist();

      yield* play.click(HtmlLocator.role("button", { name: "Tag No tag" }));
      yield* play.type(input, "wo");
      yield* play.expect(optionIn("Tag Work")).toExist();
      yield* play.expect(optionIn("Tag Home")).toBeAbsent();

      yield* play.keydown(input, "ArrowDown");
      yield* play.keydown(input, "Enter");
      yield* play
        .expect(HtmlLocator.role("button", { name: "Tag Work" }))
        .toExist();

      yield* play.click(HtmlLocator.role("button", { name: "Tag Work" }));
      yield* play.expect(input).toExist();
      yield* play.type(input, "garden");
      yield* play.expect(optionIn("Add “garden” as a new tag")).toExist();
      yield* play.keydown(input, "ArrowDown");
      yield* play.keydown(input, "Enter");
      yield* play
        .expect(HtmlLocator.role("button", { name: "Tag garden" }))
        .toExist();
    }).pipe(Effect.provide(services))
);

it.effect(
  "shows a picked tag that is not in the list when the sheet reopens",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {});

      const input = HtmlLocator.role("combobox", { name: "Search tags" });

      yield* play.click(HtmlLocator.role("button", { name: "Tag No tag" }));
      yield* play.type(input, "garden");
      yield* play.expect(optionIn("Add “garden” as a new tag")).toExist();
      yield* play.keydown(input, "ArrowDown");
      yield* play.keydown(input, "Enter");
      yield* play
        .expect(HtmlLocator.role("button", { name: "Tag garden" }))
        .toExist();

      yield* play.click(HtmlLocator.role("button", { name: "Tag garden" }));
      yield* play.expect(optionIn("Tag garden")).toExist();
      yield* play
        .expect(optionIn("Tag garden"))
        .toHaveAttribute("aria-selected", "true");
      yield* play.expect(Locator.text("New tag")).toExist();
    }).pipe(Effect.provide(services))
);

it.effect("closes the tag sheet on Escape without clearing the tag", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const input = HtmlLocator.role("combobox", { name: "Search tags" });

    yield* play.click(HtmlLocator.role("button", { name: "Tag No tag" }));
    yield* play.type(input, "wo");
    yield* play.keydown(input, "ArrowDown");
    yield* play.keydown(input, "Enter");
    yield* play
      .expect(HtmlLocator.role("button", { name: "Tag Work" }))
      .toExist();

    yield* play.click(HtmlLocator.role("button", { name: "Tag Work" }));
    yield* play.click(input);
    yield* play.fire(sheetDialog("Tag"), "cancel", {});
    yield* play
      .expect(HtmlLocator.role("button", { name: "Tag Work" }))
      .toExist();
    yield* play.expect(optionIn("Tag Home")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("picks a priority with arrows on the desktop surface", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));

    const trigger = HtmlLocator.role("combobox", { name: "Priority" });

    yield* play.expect(trigger).toExist();
    yield* play.keydown(trigger, "ArrowDown");
    yield* play.expect(optionIn("Priority High")).toExist();
    const list = HtmlLocator.role("listbox");
    yield* play.keydown(list, "ArrowDown");
    yield* play
      .expect(optionIn("Priority High"))
      .toHaveAttribute("data-highlighted", "");
    yield* play.keydown(list, "Enter");
    yield* play.expect(trigger).toHaveText("High");
  }).pipe(Effect.provide(services))
);

it.effect("closes the desktop priority popup on Escape", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));

    const trigger = HtmlLocator.role("combobox", { name: "Priority" });

    yield* play.keydown(trigger, "ArrowDown");
    yield* play.expect(optionIn("Priority High")).toExist();
    yield* play.keydown(HtmlLocator.role("listbox"), "Escape");
    yield* play.expect(optionIn("Priority High")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("filters and picks a tag on the desktop surface by its label", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));

    const input = HtmlLocator.role("combobox", { name: "Tag" });

    yield* play.expect(input).toExist();
    yield* play.expect(HtmlLocator.label("Tag")).toExist();
    yield* play.click(input);
    yield* play.type(input, "wo");
    yield* play.expect(optionIn("Tag Work")).toExist();
    yield* play.expect(optionIn("Tag Home")).toBeAbsent();
    yield* play.keydown(input, "ArrowDown");
    yield* play.keydown(input, "Enter");
    yield* play.expect(input).toHaveValue("Work");
  }).pipe(Effect.provide(services))
);

it.effect("closes the desktop tag popup on Escape", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));

    const input = HtmlLocator.role("combobox", { name: "Tag" });

    yield* play.click(input);
    yield* play.expect(optionIn("Tag Work")).toExist();
    yield* play.keydown(input, "Escape");
    yield* play.expect(optionIn("Tag Work")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("links the desktop date and time labels to their inputs", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));

    const dateInput = HtmlLocator.label("Due date");

    yield* play.expect(dateInput).toExist();
    yield* play
      .expect(dateInput)
      .toHaveAttribute("id", "due-picker-field-input");
    yield* play.click(dateInput);
    yield* play
      .expect(HtmlLocator.role("button", { name: "Due date Done" }))
      .toExist();
    yield* play.expect(HtmlLocator.label("Due time")).toExist();

    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.click(HtmlLocator.role("button", { name: "Due date Done" }));
    yield* play
      .expect(HtmlLocator.role("button", { name: "Due date Done" }))
      .toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("commits the sheet wheels with Done", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    const trigger = HtmlLocator.role("button", {
      name: "Due date No due date",
    });

    yield* play.expect(trigger).toExist();
    yield* play.click(trigger);
    yield* play.expect(sheetDialog("Due date")).toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.click(HtmlLocator.role("button", { name: "Due date Done" }));
    yield* play
      .expect(Locator.attr("id", "due-picker-value"))
      .toHaveText(/9:00/u);
  }).pipe(Effect.provide(services))
);

it.effect(
  "saves the seeded default when Done is pressed on an empty sheet",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {});

      yield* play.click(
        HtmlLocator.role("button", { name: "Due date No due date" })
      );
      yield* play.click(HtmlLocator.role("button", { name: "Due date Done" }));
      yield* play
        .expect(Locator.attr("id", "due-picker-value"))
        .toHaveText(/9:00/u);
    }).pipe(Effect.provide(services))
);

it.effect("saves tomorrow at hour 14 from the wheels", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(
      HtmlLocator.role("button", { name: "Due date No due date" })
    );
    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.click(
      Locator.inside(
        HtmlLocator.role("listbox", { name: "Hour" }),
        HtmlLocator.role("option", { name: "14" })
      )
    );
    yield* play.click(HtmlLocator.role("button", { name: "Due date Done" }));
    yield* play
      .expect(Locator.attr("id", "due-picker-value"))
      .toHaveText(/2:00 PM/u);
  }).pipe(Effect.provide(services))
);

it.effect("clears the due date from the sheet with No due date", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(
      HtmlLocator.role("button", { name: "Due date No due date" })
    );
    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.click(HtmlLocator.role("button", { name: "Due date Done" }));
    yield* play.click(HtmlLocator.role("button", { name: /9:00 AM/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Due date Clear" }));
    yield* play
      .expect(Locator.attr("id", "due-picker-value"))
      .toHaveText("No due date");
  }).pipe(Effect.provide(services))
);

it.effect("keeps the saved due date when the sheet closes without Done", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(
      HtmlLocator.role("button", { name: "Due date No due date" })
    );
    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.click(HtmlLocator.role("button", { name: "Due date Done" }));
    yield* play.click(HtmlLocator.role("button", { name: /9:00 AM/u }));
    yield* play.click(HtmlLocator.role("button", { name: "Next week" }));
    yield* play.fire(sheetDialog("Due date"), "cancel", {});
    yield* play
      .expect(Locator.attr("id", "due-picker-value"))
      .toHaveText(/9:00 AM/u);
  }).pipe(Effect.provide(services))
);

it.effect("closes the sheet date on cancel without committing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(
      HtmlLocator.role("button", { name: "Due date No due date" })
    );
    yield* play.click(HtmlLocator.role("button", { name: "Tomorrow" }));
    yield* play.fire(sheetDialog("Due date"), "cancel", {});
    yield* play
      .expect(Locator.attr("id", "due-picker-value"))
      .toHaveText("No due date");
  }).pipe(Effect.provide(services))
);

it.effect("picking a priority closes the sheet in the model", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(Fixture, {});

    story
      .given((model) => ({ ...model, priorityOpen: true }))
      .send(PickerFixtureMessage.PriorityPicked({ value: "high" }));
    expect(story.model.priority).toBe("high");
    expect(story.model.priorityOpen).toBe(false);

    story
      .given((model) => ({ ...model, tagOpen: true, tagQuery: "wo" }))
      .send(PickerFixtureMessage.TagPicked({ value: "Work" }));
    expect(story.model.tag).toBe("Work");
    expect(story.model.tagOpen).toBe(false);
    expect(story.model.tagQuery).toBe("");
  }).pipe(Effect.provide(services))
);
