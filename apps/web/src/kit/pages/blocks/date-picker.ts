import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import {
  compactInputFor,
  DatePanel,
  DatePicker,
  DatePickerMinuteDraft,
  DateWheelsSheet,
  dueQuickPicks,
  endQuickPicks,
  pickerSurface,
  QuickPicks,
  startQuickPicks,
} from "@ns-effect-ui/shared/kit";
import type { QuickPick } from "@ns-effect-ui/shared/kit";
import { DateTime } from "effect";
import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";
import { CalendarDays } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const MonthMessage = UiSchema.TaggedEnum({
  MonthChanged: { value: Schema.String },
  MonthDrafted: { draft: Schema.NullOr(Schema.String) },
  MonthOpened: { open: Schema.Boolean },
});

const MonthPicker = Component.provide(
  Html.component({
    message: MonthMessage,
    model: Schema.Struct({
      month: Schema.String,
      monthDraft: Schema.NullOr(Schema.String),
      monthOpen: Schema.Boolean,
    }),
    name: "MonthPicker",
    reads: { device: Device },
  }).make({
    init: () => ({ month: "2027-01", monthDraft: null, monthOpen: false }),
    update: {
      MonthChanged: ($, { value }) =>
        $.evolve({ month: value, monthDraft: null, monthOpen: false }),
      MonthDrafted: ($, { draft }) => $.evolve({ monthDraft: draft }),
      MonthOpened: ($, { open }) => $.evolve({ monthOpen: open }),
    },
    view: (h, model) => {
      const { device } = h.reads;

      return DatePicker(h, {
        draft: model.monthDraft,
        id: "date-picker-month",
        label: "Report month",
        max: "2027-12",
        min: "2026-01",
        onChange: (value) => MonthMessage.MonthChanged({ value }),
        onDraftChange: (draft) => MonthMessage.MonthDrafted({ draft }),
        onOpenChange: (open) => MonthMessage.MonthOpened({ open }),
        open: model.monthOpen,
        optional: true,
        picks: monthPicks,
        precision: "month",
        surface: pickerSurface(compactInputFor(device)),
        value: model.month,
      });
    },
  }),
  [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
);

const monthPicks = [
  { date: "2026-12", label: "This month" },
  { date: "2027-01", label: "Next month" },
];

const DayMessage = UiSchema.TaggedEnum({
  DayChanged: { value: Schema.String },
  DayDrafted: { draft: Schema.NullOr(Schema.String) },
  DayOpened: { open: Schema.Boolean },
  Ignored: { value: Schema.String },
});

const DayPicker = Component.provide(
  Html.component({
    message: DayMessage,
    model: Schema.Struct({
      day: Schema.String,
      dayDraft: Schema.NullOr(Schema.String),
      dayOpen: Schema.Boolean,
    }),
    name: "DayPicker",
    props: Schema.Struct({
      part: Schema.Literals(["plain", "picks", "error", "locked", "empty"]),
    }),
    reads: { device: Device },
  }).make({
    init: () => ({ day: "2027-01-01", dayDraft: null, dayOpen: false }),
    update: {
      DayChanged: ($, { value }) =>
        $.evolve({ day: value, dayDraft: null, dayOpen: false }),
      DayDrafted: ($, { draft }) => $.evolve({ dayDraft: draft }),
      DayOpened: ($, { open }) => $.evolve({ dayOpen: open }),
      Ignored: ($) => $.model,
    },
    view: (h, model) => {
      const { device } = h.reads;

      const { part } = h.props;

      const live = part === "plain" || part === "picks" || part === "error";

      let label = "Due";

      if (part === "plain") {
        label = "Issued on";
      } else if (part === "error") {
        label = "End";
      }

      let value = model.day;

      if (part === "locked") {
        value = "2026-12-31";
      } else if (part === "empty") {
        value = "";
      }

      const dayChanged = (picked: string) =>
        live
          ? DayMessage.DayChanged({ value: picked })
          : DayMessage.Ignored({ value: picked });

      return DatePicker(h, {
        draft: live ? model.dayDraft : null,
        error:
          part === "error" ? "Pick a day after the start, 12 Nov" : undefined,
        id: `date-picker-day-${part}`,
        label,
        locked: part === "locked",
        max: part === "picks" ? "2027-12-31" : undefined,
        min: part === "picks" ? "2026-01-01" : undefined,
        onChange: dayChanged,
        onDraftChange: (draft) =>
          live
            ? DayMessage.DayDrafted({ draft })
            : DayMessage.Ignored({ value: "" }),
        onOpenChange: (open) =>
          live
            ? DayMessage.DayOpened({ open })
            : DayMessage.Ignored({ value: String(open) }),
        open: live ? model.dayOpen : false,
        optional: part === "picks" || part === "empty",
        picks: part === "plain" ? undefined : dueQuickPicks("2026-12-15"),
        precision: "day",
        surface: pickerSurface(compactInputFor(device)),
        value,
      });
    },
  }),
  [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
);

const MinuteMessage = UiSchema.TaggedEnum({
  MinuteChanged: { value: Schema.NullOr(Schema.DateTimeUtc) },
  MinuteDrafted: { draft: DatePickerMinuteDraft },
  MinuteOpened: { open: Schema.Boolean },
  QuarterChanged: { value: Schema.NullOr(Schema.DateTimeUtc) },
  QuarterDrafted: { draft: DatePickerMinuteDraft },
  QuarterOpened: { open: Schema.Boolean },
});

const MinutePicker = Component.provide(
  Html.component({
    message: MinuteMessage,
    model: Schema.Struct({
      minute: Schema.NullOr(Schema.DateTimeUtc),
      minuteDraft: DatePickerMinuteDraft,
      minuteOpen: Schema.Boolean,
      quarter: Schema.NullOr(Schema.DateTimeUtc),
      quarterDraft: DatePickerMinuteDraft,
      quarterOpen: Schema.Boolean,
    }),
    name: "MinutePicker",
    props: Schema.Struct({ kind: Schema.Literals(["minute", "quarter"]) }),
    reads: { device: Device },
  }).make({
    init: () => {
      const seed = DateTime.makeUnsafe("2027-01-01T00:00:00Z");

      return {
        minute: DateTime.makeUnsafe("2027-01-01T07:37:00Z"),
        minuteDraft: { date: seed, time: TimeOfDay.make("14:37") },
        minuteOpen: false,
        quarter: DateTime.makeUnsafe("2027-01-01T07:37:00Z"),
        quarterDraft: { date: seed, time: TimeOfDay.make("14:45") },
        quarterOpen: false,
      };
    },
    update: {
      MinuteChanged: ($, { value }) =>
        $.evolve({ minute: value, minuteOpen: false }),
      MinuteDrafted: ($, { draft }) => $.evolve({ minuteDraft: draft }),
      MinuteOpened: ($, { open }) => $.evolve({ minuteOpen: open }),
      QuarterChanged: ($, { value }) =>
        $.evolve({ quarter: value, quarterOpen: false }),
      QuarterDrafted: ($, { draft }) => $.evolve({ quarterDraft: draft }),
      QuarterOpened: ($, { open }) => $.evolve({ quarterOpen: open }),
    },
    view: (h, model) => {
      const { device } = h.reads;

      const { kind } = h.props;

      const surface = pickerSurface(compactInputFor(device));

      const isMinute = kind === "minute";

      return DatePicker(h, {
        draft: isMinute ? model.minuteDraft : model.quarterDraft,
        id: isMinute ? "date-picker-minute" : "date-picker-quarter",
        label: isMinute ? "Starts at" : "Booking slot",
        locale: "en-GB",
        max: "2027-06-30",
        minuteStep: isMinute ? undefined : 15,
        onChange: (value) =>
          isMinute
            ? MinuteMessage.MinuteChanged({ value })
            : MinuteMessage.QuarterChanged({ value }),
        onDraftChange: (draft) =>
          isMinute
            ? MinuteMessage.MinuteDrafted({ draft })
            : MinuteMessage.QuarterDrafted({ draft }),
        onOpenChange: (open) =>
          isMinute
            ? MinuteMessage.MinuteOpened({ open })
            : MinuteMessage.QuarterOpened({ open }),
        open: isMinute ? model.minuteOpen : model.quarterOpen,
        optional: true,
        picks: dayPicks,
        precision: "minute",
        surface,
        timeZone: "Asia/Jakarta",
        value: isMinute ? model.minute : model.quarter,
      });
    },
  }),
  [Device, Viewport.layerWeb, Insets.layerWeb, keyboardLayerWeb]
);

const dayPicks = [
  { date: "2026-12-31", label: "Today" },
  { date: "2027-01-01", label: "Tomorrow" },
  { date: "2027-01-07", label: "Next week" },
];

const PanelMessage = UiSchema.TaggedEnum({
  Ignored: { value: Schema.String },
  PanelCleared: {},
  PanelCommitted: {
    day: Schema.String,
    hour: Schema.NullOr(Schema.Finite),
    minute: Schema.NullOr(Schema.Finite),
  },
});

const DatePanelExample = Html.component({
  message: PanelMessage,
  model: Schema.Struct({
    picked: Schema.NullOr(Schema.String),
  }),
  name: "DatePanelExample",
  props: Schema.Struct({
    part: Schema.Literals(["date-time", "quarter", "month"]),
  }),
}).make({
  init: () => ({ picked: null }),
  update: {
    Ignored: ($) => $.model,
    PanelCleared: ($) => $.evolve({ picked: null }),
    PanelCommitted: ($, { day }) =>
      $.evolve({
        picked: `Picked ${DateTime.formatUtc(DateTime.makeUnsafe(`${day}T00:00:00Z`), { locale: "en-GB", weekday: "short", day: "numeric", month: "short", year: "numeric" })}`,
      }),
  },
  view: (h, model) => {
    const { part } = h.props;

    const panel = DatePanel(h, {
      key: `date-picker-panel-${part}`,
      onEmit: {
        Cleared: () =>
          part === "month"
            ? PanelMessage.Ignored({ value: "cleared" })
            : PanelMessage.PanelCleared(),
        Committed: ({ day, hour, minute }) =>
          part === "month"
            ? PanelMessage.Ignored({ value: day })
            : PanelMessage.PanelCommitted({ day, hour, minute }),
      },
      props:
        part === "month"
          ? {
              kind: "month-only",
              picks: monthPicks,
              seedDay: "2027-01-01",
              today: "2026-12-31",
              value: "2027-01",
            }
          : {
              kind: "date-time",
              minuteStep: part === "quarter" ? 15 : 5,
              picks: dueQuickPicks("2026-12-31"),
              seedDay: "2027-01-01",
              seedTime: part === "quarter" ? "14:45" : "14:37",
              today: "2026-12-31",
              value: "2027-01-01",
            },
    });

    if (part !== "date-time") {
      return panel;
    }

    if (model.picked === null) {
      return panel;
    }

    return h.div
      .class("flex flex-col gap-3")
      .children(
        panel,
        h.p.class("m-0 text-sm text-muted-foreground").children(model.picked)
      );
  },
});

const WheelsMessage = UiSchema.TaggedEnum({
  SheetClosed: {},
  SheetDone: {},
  SheetDrafted: { draft: Schema.String },
  SheetTimeDrafted: { date: Schema.String, time: Schema.String },
});

const DateWheelsExample = Html.component({
  message: WheelsMessage,
  model: Schema.Struct({
    sheetDate: Schema.String,
    sheetTouched: Schema.Boolean,
    sheetTime: Schema.String,
    sheetValue: Schema.String,
  }),
  name: "DateWheelsExample",
  props: Schema.Struct({ part: Schema.Literals(["day", "minute"]) }),
}).make({
  init: () => ({
    sheetDate: "2027-01-01",
    sheetTouched: false,
    sheetTime: "14:37",
    sheetValue: "2027-01-01",
  }),
  update: {
    SheetClosed: ($) => $.model,
    SheetDone: ($) => $.model,
    SheetDrafted: ($, { draft }) =>
      $.evolve({ sheetDate: draft, sheetTouched: true, sheetValue: draft }),
    SheetTimeDrafted: ($, { date, time }) =>
      $.evolve({ sheetDate: date, sheetTime: time, sheetTouched: true }),
  },
  view: (h, model) => {
    const { part } = h.props;

    if (part === "day") {
      return h.div.class("flex flex-col gap-3").children(
        DateWheelsSheet(h, {
          draft: {
            date: model.sheetDate,
            kind: "date",
            onChange: (date) => WheelsMessage.SheetDrafted({ draft: date }),
          },
          id: "date-picker-wheels-day",
          label: "Due",
          max: "2027-12-31",
          min: "2026-01-01",
          onClose: WheelsMessage.SheetClosed(),
          onDone: WheelsMessage.SheetDone(),
          open: true,
          picks: dayPicks,
          today: "2026-12-31",
        }),
        model.sheetTouched
          ? h.p
              .class("m-0 text-sm text-muted-foreground")
              .children(
                `Picked ${DateTime.formatUtc(DateTime.makeUnsafe(`${model.sheetDate}T00:00:00Z`), { locale: "en-GB", weekday: "short", day: "numeric", month: "short", year: "numeric" })}`
              )
          : null
      );
    }

    return DateWheelsSheet(h, {
      draft: {
        date: model.sheetDate,
        kind: "near",
        minuteStep: 15,
        onChange: (date, time) =>
          WheelsMessage.SheetTimeDrafted({ date, time }),
        time: model.sheetTime,
      },
      id: "date-picker-wheels-minute",
      label: "Booking slot",
      locale: "en-GB",
      max: "2027-06-30",
      onClose: WheelsMessage.SheetClosed(),
      onDone: WheelsMessage.SheetDone(),
      open: true,
      picks: dayPicks,
      today: "2026-12-31",
    });
  },
});

const QuickPicksMessage = UiSchema.TaggedEnum({
  ValuePicked: { value: Schema.String },
});

const QuickPickRows = Html.component({
  message: QuickPicksMessage,
  model: Schema.Struct({ sheetValue: Schema.NullOr(Schema.String) }),
  name: "QuickPickRows",
}).make({
  init: () => ({ sheetValue: null }),
  update: {
    ValuePicked: ($, { value }) => $.evolve({ sheetValue: value }),
  },
  view: (h, model) => {
    const row = (
      label: string,
      picks: readonly QuickPick[],
      value: string | null
    ) =>
      h.div.class("flex flex-col gap-2").children(
        h.p.class("m-0 text-sm font-medium").children(label),
        QuickPicks(h, {
          onPicked: (date) => QuickPicksMessage.ValuePicked({ value: date }),
          picks,
          value,
        })
      );

    return h.div
      .class("flex flex-col gap-3")
      .children(
        row("Due", dueQuickPicks("2026-12-15"), "2026-12-31"),
        row("Start", startQuickPicks("2026-12-15"), null),
        row("End", endQuickPicks("2026-12-15"), null),
        model.sheetValue === null
          ? null
          : h.p
              .class("m-0 text-sm text-muted-foreground")
              .children(
                `Picked ${DateTime.formatUtc(DateTime.makeUnsafe(`${model.sheetValue}T00:00:00Z`), { locale: "en-GB", weekday: "short", day: "numeric", month: "short", year: "numeric" })}`
              )
      );
  },
});

const monthPicker: KitView = (h) => MonthPicker(h, { key: "month-picker" });

const dayPicker: KitView = (h) =>
  DayPicker(h, { key: "day-picker", props: { part: "plain" } });

const withPicks: KitView = (h) =>
  DayPicker(h, { key: "day-picker-with-picks", props: { part: "picks" } });

const dayPickerError: KitView = (h) =>
  DayPicker(h, { key: "day-picker-error", props: { part: "error" } });

const dayPickerLocked: KitView = (h) =>
  DayPicker(h, { key: "day-picker-locked", props: { part: "locked" } });

const dayPickerEmpty: KitView = (h) =>
  DayPicker(h, { key: "day-picker-empty", props: { part: "empty" } });

const minutePicker: KitView = (h) =>
  MinutePicker(h, { key: "minute-picker", props: { kind: "minute" } });

const quarter: KitView = (h) =>
  MinutePicker(h, { key: "quarter-picker", props: { kind: "quarter" } });

const panelDateTime: KitView = (h) =>
  DatePanelExample(h, { key: "panel-date-time", props: { part: "date-time" } });

const panelQuarter: KitView = (h) =>
  DatePanelExample(h, { key: "panel-quarter", props: { part: "quarter" } });

const panelMonth: KitView = (h) =>
  DatePanelExample(h, { key: "panel-month", props: { part: "month" } });

const wheelsDay: KitView = (h) =>
  DateWheelsExample(h, { key: "wheels-day", props: { part: "day" } });

const wheelsMinute: KitView = (h) =>
  DateWheelsExample(h, { key: "wheels-minute", props: { part: "minute" } });

const quickPickRows: KitView = (h) =>
  QuickPickRows(h, { key: "quick-pick-rows" });

export const datePickerPage: BlockPage = {
  cover: (h) => MonthPicker(h, { key: "date-picker-cover" }),
  exports: ["DatePicker", "DatePanel", "DateWheelsSheet", "QuickPicks"],
  group: "Forms",
  icon: CalendarDays,
  id: "date-picker",
  level: "blocks",
  specimens: [
    { name: "monthPicker", title: "Month", view: monthPicker },
    { name: "dayPicker", title: "Day", view: dayPicker },
    { name: "withPicks", title: "Day with picks", view: withPicks },
    { name: "dayPickerError", title: "Day error", view: dayPickerError },
    { name: "dayPickerLocked", title: "Day locked", view: dayPickerLocked },
    { name: "dayPickerEmpty", title: "Day empty", view: dayPickerEmpty },
    { name: "minutePicker", title: "Minute", view: minutePicker },
    { name: "quarter", title: "Minute, steps of 15", view: quarter },
    {
      name: "panelDateTime",
      title: "Panel, date and time",
      view: panelDateTime,
    },
    { name: "panelQuarter", title: "Panel, quarter hours", view: panelQuarter },
    { name: "panelMonth", title: "Panel, month only", view: panelMonth },
    { name: "wheelsDay", title: "Wheels, day", view: wheelsDay },
    { name: "wheelsMinute", title: "Wheels, minute", view: wheelsMinute },
    { name: "quickPickRows", title: "Quick picks", view: quickPickRows },
  ],
  summary: "Date, month and time fields that follow the device.",
  title: "Date picker",
};
