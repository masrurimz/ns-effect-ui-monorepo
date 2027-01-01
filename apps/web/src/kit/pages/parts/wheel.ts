import { Wheel, WheelGroup } from "@ns-effect-ui/shared/ui/wheel";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Rows3 } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const WheelMessage = UiSchema.TaggedEnum({
  DayPicked: { value: Schema.String },
  MonthPicked: { value: Schema.String },
  YearPicked: { value: Schema.String },
});

const WheelModel = Schema.Struct({
  day: Schema.String,
  month: Schema.String,
  picked: Schema.Boolean,
  year: Schema.String,
});

const WheelComponent = Html.component({
  message: WheelMessage,
  model: WheelModel,
  name: "WheelSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ day: "1", month: "1", picked: false, year: "2027" }),
  update: {
    DayPicked: ($, { value }) => $.evolve({ day: value, picked: true }),
    MonthPicked: ($, { value }) => $.evolve({ month: value, picked: true }),
    YearPicked: ($, { value }) => $.evolve({ picked: true, year: value }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col items-center gap-3").children(
      WheelGroup(h).children(
        Wheel(h, {
          id: "wheel-day",
          items: Arr.map(Arr.makeBy(31, Num.increment), (day) => ({
            label: String(day),
            value: String(day),
          })),
          label: "Day",
          onPicked: (value) => WheelMessage.DayPicked({ value }),
          value: model.day,
        }),
        Wheel(h, {
          id: "wheel-month",
          items: Arr.map(
            [
              "Jan",
              "Feb",
              "Mar",
              "Apr",
              "May",
              "Jun",
              "Jul",
              "Aug",
              "Sep",
              "Oct",
              "Nov",
              "Dec",
            ],
            (label, index) => ({ label, value: String(Num.increment(index)) })
          ),
          label: "Month",
          onPicked: (value) => WheelMessage.MonthPicked({ value }),
          size: "wide",
          value: model.month,
        }),
        Wheel(h, {
          id: "wheel-year",
          items: Arr.map([2026, 2027, 2028], (year) => ({
            label: String(year),
            value: String(year),
          })),
          label: "Year",
          onPicked: (value) => WheelMessage.YearPicked({ value }),
          value: model.year,
        })
      ),
      model.picked
        ? h.p
            .class("m-0 text-sm text-muted-foreground")
            .children(
              `Picked ${model.day} ${
                [
                  "Jan",
                  "Feb",
                  "Mar",
                  "Apr",
                  "May",
                  "Jun",
                  "Jul",
                  "Aug",
                  "Sep",
                  "Oct",
                  "Nov",
                  "Dec",
                ][Number(model.month) - 1]
              } ${model.year}.`
            )
        : null
    ),
});

const interactive: KitView = (h) =>
  WheelComponent(h, { key: "wheel-specimen", props: {} });

const WheelHourMessageSchema = UiSchema.TaggedEnum({
  HourPicked: { value: Schema.String },
});

const WheelHourModelSchema = Schema.Struct({
  hour: Schema.String,
});

const WheelHourComponent = Html.component({
  message: WheelHourMessageSchema,
  model: WheelHourModelSchema,
  name: "WheelHour",
  props: Schema.Struct({}),
}).make({
  init: () => ({ hour: "7" }),
  update: {
    HourPicked: ($, { value }) => $.evolve({ hour: value }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col items-center gap-2").children(
      Wheel(h, {
        id: "wheel-hour",
        items: Arr.map(Arr.makeBy(12, Num.increment), (hour) => ({
          label: String(hour),
          value: String(hour),
        })),
        label: "Hour",
        onPicked: (value) => WheelHourMessageSchema.HourPicked({ value }),
        size: "narrow",
        value: model.hour,
      }),
      h.p
        .class("m-0 text-sm text-muted-foreground")
        .children("A narrow wheel, such as hours.")
    ),
});

const single: KitView = (h) =>
  WheelHourComponent(h, { key: "wheel-hour", props: {} });

const WheelCoverMessageSchema = UiSchema.TaggedEnum({
  DayPicked: { value: Schema.String },
  MonthPicked: { value: Schema.String },
  YearPicked: { value: Schema.String },
});

const WheelCoverModelSchema = Schema.Struct({
  day: Schema.String,
  month: Schema.String,
  year: Schema.String,
});

const WheelCoverComponent = Html.component({
  message: WheelCoverMessageSchema,
  model: WheelCoverModelSchema,
  name: "WheelCover",
  props: Schema.Struct({}),
}).make({
  init: () => ({ day: "1", month: "1", year: "2027" }),
  update: {
    DayPicked: ($, { value }) => $.evolve({ day: value }),
    MonthPicked: ($, { value }) => $.evolve({ month: value }),
    YearPicked: ($, { value }) => $.evolve({ year: value }),
  },
  view: (h, model) =>
    WheelGroup(h).children(
      Wheel(h, {
        id: "wheel-cover-day",
        items: Arr.map(Arr.makeBy(31, Num.increment), (day) => ({
          label: String(day),
          value: String(day),
        })),
        label: "Day",
        onPicked: (value) => WheelCoverMessageSchema.DayPicked({ value }),
        value: model.day,
      }),
      Wheel(h, {
        id: "wheel-cover-month",
        items: Arr.map(
          [
            "Jan",
            "Feb",
            "Mar",
            "Apr",
            "May",
            "Jun",
            "Jul",
            "Aug",
            "Sep",
            "Oct",
            "Nov",
            "Dec",
          ],
          (label, index) => ({ label, value: String(Num.increment(index)) })
        ),
        label: "Month",
        onPicked: (value) => WheelCoverMessageSchema.MonthPicked({ value }),
        size: "wide",
        value: model.month,
      }),
      Wheel(h, {
        id: "wheel-cover-year",
        items: Arr.map([2026, 2027, 2028], (year) => ({
          label: String(year),
          value: String(year),
        })),
        label: "Year",
        onPicked: (value) => WheelCoverMessageSchema.YearPicked({ value }),
        value: model.year,
      })
    ),
});

const cover: KitView = (h) =>
  WheelCoverComponent(h, { key: "wheel-cover", props: {} });

export const wheelPage: PartPage = {
  cover,
  files: ["wheel"],
  group: "Inputs",
  icon: Rows3,
  id: "wheel",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Scroll or use the arrow keys. The middle row is the pick.",
      title: "Interactive",
      view: interactive,
    },
    { name: "single", title: "One wheel", view: single },
  ],
  summary: "Scroll through values one at a time.",
  title: "Wheel",
  usage: [
    {
      good: true,
      text: "A few values in a row, like a date.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("Day, month, year"),
    },
    {
      good: false,
      text: "A wheel for a typed value hides the keypad.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("Scroll for an amount in rupiah"),
    },
  ],
};
