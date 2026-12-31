import {
  DatePicker,
  DatePickerMinuteDraft,
  pickerSurface,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import { DateTime } from "effect";
import * as Schema from "effect/Schema";
import type { View } from "effect/ui";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";

const DatePickersSectionMessage = UiSchema.TaggedEnum({
  DayChanged: { value: Schema.String },
  DayDrafted: { draft: Schema.NullOr(Schema.String) },
  MinuteChanged: { value: Schema.NullOr(Schema.DateTimeUtc) },
  MinuteDrafted: { draft: DatePickerMinuteDraft },
  MonthChanged: { value: Schema.String },
  MonthDrafted: { draft: Schema.NullOr(Schema.String) },
  Opened: { id: Schema.String, open: Schema.Boolean },
  SurfaceToggled: {},
});

const DatePickersSectionModel = Schema.Struct({
  day: Schema.String,
  dayDraft: Schema.NullOr(Schema.String),
  minute: Schema.NullOr(Schema.DateTimeUtc),
  minuteDraft: DatePickerMinuteDraft,
  month: Schema.String,
  monthDraft: Schema.NullOr(Schema.String),
  openId: Schema.String,
  phone: Schema.Boolean,
});

const dayPicks = [
  { date: "2026-12-31", label: "Today" },
  { date: "2027-01-01", label: "Tomorrow" },
  { date: "2027-01-07", label: "Next week" },
];

const monthPicks = [
  { date: "2026-12", label: "This month" },
  { date: "2027-01", label: "Next month" },
];

export const DatePickersSection = Html.component({
  message: DatePickersSectionMessage,
  model: DatePickersSectionModel,
  name: "DatePickersSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    day: "2027-01-01",
    dayDraft: null,
    minute: DateTime.makeUnsafe("2027-01-01T07:37:00Z"),
    minuteDraft: {
      date: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      time: TimeOfDay.make("14:37"),
    },
    month: "2027-01",
    monthDraft: null,
    openId: "",
    phone: false,
  }),
  update: {
    DayChanged: ($, { value }) =>
      $.evolve({ day: value, dayDraft: null, openId: "" }),
    DayDrafted: ($, { draft }) => $.evolve({ dayDraft: draft }),
    MinuteChanged: ($, { value }) => $.evolve({ minute: value, openId: "" }),
    MinuteDrafted: ($, { draft }) => $.evolve({ minuteDraft: draft }),
    MonthChanged: ($, { value }) =>
      $.evolve({ month: value, monthDraft: null, openId: "" }),
    MonthDrafted: ($, { draft }) => $.evolve({ monthDraft: draft }),
    Opened: ($, { id, open }) =>
      $.evolve({ dayDraft: null, monthDraft: null, openId: open ? id : "" }),
    SurfaceToggled: ($) => $.evolve({ openId: "", phone: (phone) => !phone }),
  },
  view: (h, model) => {
    const shared = (id: string, label: string) => ({
      id,
      label,
      onOpenChange: (open: boolean) =>
        DatePickersSectionMessage.Opened({ id, open }),
      open: model.openId === id,
      surface: pickerSurface({
        host: "web",
        pointer: model.phone ? "coarse" : "fine",
        width: model.phone ? 390 : 1024,
      }),
    });

    const minute = (id: string, label: string, minuteStep?: number) =>
      DatePicker(h, {
        ...shared(id, label),
        draft: model.minuteDraft,
        locale: "en-GB",
        max: "2027-06-30",
        minuteStep,
        onChange: (value) => DatePickersSectionMessage.MinuteChanged({ value }),
        onDraftChange: (draft) =>
          DatePickersSectionMessage.MinuteDrafted({ draft }),
        optional: true,
        picks: dayPicks,
        precision: "minute",
        timeZone: "Asia/Jakarta",
        value: model.minute,
      });

    const specimen = (
      title: string,
      note: string,
      picker: View.Content<typeof DatePickersSectionMessage.Type>
    ) =>
      h.section
        .key(title)
        .class("flex flex-col gap-3")
        .children(
          h.h3.class("m-0 text-base font-semibold").children(title),
          h.p.class("m-0 text-sm text-muted-foreground").children(note),
          h.div.class("w-80 max-w-full").children(picker)
        );

    return h.div.class("flex flex-col gap-6").children(
      Button(h, {
        onPress: DatePickersSectionMessage.SurfaceToggled(),
        size: "touch",
        variant: "secondary",
      }).children(
        model.phone
          ? "Date surface: sheet (phone)"
          : "Date surface: popover (wide)"
      ),
      specimen(
        "Month",
        "Month grid on desktop, month and year wheels on the phone.",
        DatePicker(h, {
          ...shared("gallery-month", "Report month"),
          draft: model.monthDraft,
          max: "2027-12",
          min: "2026-01",
          onChange: (value) =>
            DatePickersSectionMessage.MonthChanged({ value }),
          onDraftChange: (draft) =>
            DatePickersSectionMessage.MonthDrafted({ draft }),
          optional: true,
          picks: monthPicks,
          precision: "month",
          value: model.month,
        })
      ),
      specimen(
        "Day",
        "One click picks the day on desktop. No quick picks here.",
        DatePicker(h, {
          ...shared("gallery-day", "Issued on"),
          draft: model.dayDraft,
          onChange: (value) => DatePickersSectionMessage.DayChanged({ value }),
          onDraftChange: (draft) =>
            DatePickersSectionMessage.DayDrafted({ draft }),
          precision: "day",
          value: model.day,
        })
      ),
      specimen(
        "Minute",
        "Steps of 5. An exact minute such as 14:37 joins the list.",
        minute("gallery-minute", "Starts at")
      ),
      specimen(
        "Minute, steps of 15",
        "The form asks for quarter hours, on the phone too.",
        minute("gallery-quarter", "Booking slot", 15)
      )
    );
  },
});
