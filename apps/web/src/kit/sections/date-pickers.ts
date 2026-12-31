import { DateRow, DateWheelsSheet, QuickPicks } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import { Wheel, WheelGroup } from "@ns-effect-ui/shared/ui/wheel";
import type { WheelItem } from "@ns-effect-ui/shared/ui/wheel";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

const DatePickersSectionMessage = UiSchema.TaggedEnum({
  DateChanged: { date: Schema.String },
  DateClosed: {},
  DateDone: {},
  DateOpened: {},
  DayPicked: { value: Schema.String },
  MonthPicked: { value: Schema.String },
  NearChanged: { date: Schema.String, time: Schema.String },
  NearClosed: {},
  NearDone: {},
  NearOpened: {},
  PickPicked: { date: Schema.String },
  PopDraftChanged: { value: Schema.NullOr(Schema.String) },
  PopMonthChanged: { month: Schema.String },
  PopOpenChanged: { open: Schema.Boolean },
  PopValueChanged: { value: Schema.String },
});

const DatePickersSectionModel = Schema.Struct({
  dateDraft: Schema.String,
  dateOpen: Schema.Boolean,
  dayValue: Schema.String,
  monthValue: Schema.String,
  nearDate: Schema.String,
  nearOpen: Schema.Boolean,
  nearTime: Schema.String,
  pickValue: Schema.NullOr(Schema.String),
  popDraft: Schema.NullOr(Schema.String),
  popMonth: Schema.String,
  popOpen: Schema.Boolean,
  popValue: Schema.String,
});

const today = "2027-01-01";

const duePicks = [
  { date: "2027-01-01", label: "Today" },
  { date: "2027-01-02", label: "Tomorrow" },
  { date: "2027-01-08", label: "Next week" },
] as const;

const dayItems: readonly WheelItem[] = Arr.makeBy(31, (index) => {
  const day = String(index + 1);

  return { label: day, value: day };
});

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const monthItems: readonly WheelItem[] = Arr.map(
  monthNames,
  (label, index) => ({
    label,
    value: String(index + 1),
  })
);

export const DatePickersSection = Html.component({
  message: DatePickersSectionMessage,
  model: DatePickersSectionModel,
  name: "DatePickersSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    dateDraft: "2027-01-01",
    dateOpen: false,
    dayValue: "15",
    monthValue: "6",
    nearDate: "2027-01-02",
    nearOpen: false,
    nearTime: "09:00",
    pickValue: null,
    popDraft: null,
    popMonth: "2027-01-01",
    popOpen: false,
    popValue: "2027-01-01",
  }),
  update: {
    DateChanged: ($, { date }) => $.evolve({ dateDraft: date }),
    DateClosed: ($) => $.evolve({ dateOpen: false }),
    DateDone: ($) => $.evolve({ dateOpen: false }),
    DateOpened: ($) => $.evolve({ dateOpen: true }),
    DayPicked: ($, { value }) => $.evolve({ dayValue: value }),
    MonthPicked: ($, { value }) => $.evolve({ monthValue: value }),
    NearChanged: ($, { date, time }) =>
      $.evolve({ nearDate: date, nearTime: time }),
    NearClosed: ($) => $.evolve({ nearOpen: false }),
    NearDone: ($) => $.evolve({ nearOpen: false }),
    NearOpened: ($) => $.evolve({ nearOpen: true }),
    PickPicked: ($, { date }) => $.evolve({ pickValue: date }),
    PopDraftChanged: ($, { value }) => $.evolve({ popDraft: value }),
    PopMonthChanged: ($, { month }) => $.evolve({ popMonth: month }),
    PopOpenChanged: ($, { open }) => $.evolve({ popOpen: open }),
    PopValueChanged: ($, { value }) => $.evolve({ popValue: value }),
  },
  view: (h, model) => {
    const monthLabel =
      Option.getOrUndefined(
        Arr.findFirst(monthItems, (item) => item.value === model.monthValue)
      )?.label ?? model.monthValue;

    return h.div.class("flex flex-col gap-6").children(
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Phone wheels"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            `Day ${model.dayValue}, ${monthLabel}. Spin, tap a row, or use the arrow keys.`
          ),
        h.div.class("w-[390px] max-w-full bg-background p-4").children(
          WheelGroup(h)
            .key("date-pickers-plain-wheels")
            .children(
              Wheel(h, {
                id: "gallery-day-wheel",
                items: dayItems,
                label: "Day",
                onPicked: (value) =>
                  DatePickersSectionMessage.DayPicked({ value }),
                value: model.dayValue,
              }),
              Wheel(h, {
                id: "gallery-month-wheel",
                items: monthItems,
                label: "Month",
                onPicked: (value) =>
                  DatePickersSectionMessage.MonthPicked({ value }),
                size: "wide",
                value: model.monthValue,
              })
            )
        )
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Phone sheets"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            `Near: ${model.nearDate} at ${model.nearTime}. Date: ${model.dateDraft}. Quick picks move the wheels without closing.`
          ),
        h.div.class("flex flex-wrap gap-2").children(
          Button(h, {
            onPress: DatePickersSectionMessage.NearOpened(),
            size: "decision-sm",
            variant: "muted",
          }).children("Open near date sheet"),
          Button(h, {
            onPress: DatePickersSectionMessage.DateOpened(),
            size: "decision-sm",
            variant: "muted",
          }).children("Open date sheet")
        ),
        DateWheelsSheet(h, {
          clear: {
            label: "No due date",
            onPress: DatePickersSectionMessage.NearClosed(),
          },
          draft: {
            kind: "near",
            date: model.nearDate,
            time: model.nearTime,
            onChange: (date, time) =>
              DatePickersSectionMessage.NearChanged({ date, time }),
          },
          id: "gallery-near-sheet",
          label: "Due",
          onClose: DatePickersSectionMessage.NearClosed(),
          onDone: DatePickersSectionMessage.NearDone(),
          open: model.nearOpen,
          picks: duePicks,
          today,
        }).key("date-pickers-near-sheet"),
        DateWheelsSheet(h, {
          draft: {
            kind: "date",
            date: model.dateDraft,
            onChange: (date) => DatePickersSectionMessage.DateChanged({ date }),
          },
          id: "gallery-date-sheet",
          label: "Issued on",
          onClose: DatePickersSectionMessage.DateClosed(),
          onDone: DatePickersSectionMessage.DateDone(),
          open: model.dateOpen,
          picks: duePicks,
          today,
        }).key("date-pickers-date-sheet")
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Quick picks"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            `Picked: ${model.pickValue ?? "none"}. The matching pick is lit.`
          ),
        h.div.class("w-[390px] max-w-full bg-background p-4").children(
          QuickPicks(h, {
            onPicked: (date) => DatePickersSectionMessage.PickPicked({ date }),
            picks: duePicks,
            size: "sm",
            value: model.pickValue,
          }).key("date-pickers-quick-picks")
        )
      ),
      h.section.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-base font-semibold").children("Desktop popover"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children(
            "The calendar popover with month and year menus and the same quick picks."
          ),
        h.div.class("w-80 max-w-full").children(
          DateRow(h, {
            draft: model.popDraft,
            id: "gallery-popover-date",
            label: "Due date",
            month: model.popMonth,
            onChange: (value) =>
              DatePickersSectionMessage.PopValueChanged({ value }),
            onDraftChange: (value) =>
              DatePickersSectionMessage.PopDraftChanged({ value }),
            onMonthChange: (month) =>
              DatePickersSectionMessage.PopMonthChanged({ month }),
            onOpenChange: (open) =>
              DatePickersSectionMessage.PopOpenChanged({ open }),
            open: model.popOpen,
            picks: duePicks,
            surface: "popover",
            value: model.popValue,
          })
        )
      )
    );
  },
});
