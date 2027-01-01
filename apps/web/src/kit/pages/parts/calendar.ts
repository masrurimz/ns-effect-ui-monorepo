import {
  CalendarGrid,
  CalendarHeading,
  CalendarHeader,
  CalendarNext,
  CalendarPrevious,
  CalendarRoot,
} from "@ns-effect-ui/shared/ui/calendar";
import { DateTime } from "effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Calendar } from "effect/ui/kit";
import { CalendarDays } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const CalendarMessage = UiSchema.TaggedEnum({
  MonthViewed: { month: Schema.DateTimeUtc },
  PickedDay: { date: Schema.DateTimeUtc },
});

const CalendarModel = Schema.Struct({
  month: Schema.DateTimeUtc,
  picked: Schema.String,
  value: Schema.NullOr(Schema.DateTimeUtc),
});

const CalendarComponent = Html.component({
  message: CalendarMessage,
  model: CalendarModel,
  name: "CalendarSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    month: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
    picked: "",
    value: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
  }),
  update: {
    MonthViewed: ($, { month }) => $.evolve({ month }),
    PickedDay: ($, { date }) =>
      $.evolve({ picked: DateTime.formatIsoDateUtc(date), value: date }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-2").children(
      Calendar(h, {
        key: "calendar-specimen",
        onEmit: {
          Picked: ({ date }) => CalendarMessage.PickedDay({ date }),
          RequestedMonth: ({ month }) => CalendarMessage.MonthViewed({ month }),
        },
        props: {
          firstDayOfWeek: 1,
          locale: "en-GB",
          max: DateTime.makeUnsafe("2027-03-31T00:00:00Z"),
          min: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
          month: model.month,
          today: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
          value: model.value,
        },
        view: (calendar) =>
          CalendarRoot(h, calendar, { variant: "card" }).children(
            CalendarHeader(h, calendar),
            CalendarGrid(h, calendar)
          ),
      }),
      h.p
        .class("m-0 text-sm text-muted-foreground")
        .children(
          model.picked === ""
            ? "Pick a day in January 2027."
            : `Picked ${model.picked}.`
        )
    ),
});

const interactive: KitView = (h) =>
  CalendarComponent(h, { key: "calendar-specimen", props: {} });

const ghost: KitView = (h) =>
  Calendar(h, {
    key: "calendar-ghost",
    onEmit: {
      Picked: (): undefined => undefined,
      RequestedMonth: (): undefined => undefined,
    },
    props: {
      firstDayOfWeek: 1,
      locale: "en-GB",
      month: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      today: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      value: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
    },
    view: (calendar) =>
      CalendarRoot(h, calendar, { variant: "ghost" }).children(
        CalendarHeader(h, calendar),
        CalendarGrid(h, calendar)
      ),
  });

const navSizes: KitView = (h) =>
  h.div.class("flex min-w-0 flex-col gap-3").children(
    Calendar(h, {
      key: "calendar-nav-sm",
      onEmit: {
        Picked: (): undefined => undefined,
        RequestedMonth: (): undefined => undefined,
      },
      props: {
        firstDayOfWeek: 1,
        locale: "en-GB",
        month: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        today: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        value: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      },
      view: (calendar) =>
        CalendarRoot(h, calendar, { variant: "ghost" }).children(
          CalendarHeading(h, calendar, { variant: "start" }),
          h.div
            .class("flex min-w-0 items-center gap-1")
            .children(
              CalendarPrevious(h, calendar, { size: "sm" }),
              CalendarNext(h, calendar, { size: "sm" })
            ),
          CalendarGrid(h, calendar)
        ),
    }),
    Calendar(h, {
      key: "calendar-nav-touch",
      onEmit: {
        Picked: (): undefined => undefined,
        RequestedMonth: (): undefined => undefined,
      },
      props: {
        firstDayOfWeek: 1,
        locale: "en-GB",
        month: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        today: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
        value: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      },
      view: (calendar) =>
        CalendarRoot(h, calendar, { variant: "ghost" }).children(
          CalendarHeading(h, calendar),
          h.div
            .class("flex min-w-0 items-center gap-1")
            .children(
              CalendarPrevious(h, calendar, { size: "touch" }),
              CalendarNext(h, calendar, { size: "touch" })
            ),
          CalendarGrid(h, calendar)
        ),
    })
  );

const disabled: KitView = (h) =>
  Calendar(h, {
    key: "calendar-disabled",
    onEmit: {
      Picked: (): undefined => undefined,
      RequestedMonth: (): undefined => undefined,
    },
    props: {
      disabled: true,
      firstDayOfWeek: 1,
      locale: "en-GB",
      month: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      today: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      value: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
    },
    view: (calendar) =>
      CalendarRoot(h, calendar, { variant: "card" }).children(
        CalendarHeader(h, calendar),
        CalendarGrid(h, calendar)
      ),
  });

const cover: KitView = (h) =>
  Calendar(h, {
    key: "calendar-cover",
    onEmit: {
      Picked: (): undefined => undefined,
      RequestedMonth: (): undefined => undefined,
    },
    props: {
      firstDayOfWeek: 1,
      locale: "en-GB",
      month: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      today: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
      value: DateTime.makeUnsafe("2027-01-01T00:00:00Z"),
    },
    view: (calendar) =>
      CalendarRoot(h, calendar, { variant: "ghost" }).children(
        CalendarHeader(h, calendar),
        CalendarGrid(h, calendar)
      ),
  });

export const calendarPage: PartPage = {
  cover,
  files: ["calendar"],
  group: "Inputs",
  icon: CalendarDays,
  id: "calendar",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Pick a day. The month arrows move one month at a time.",
      title: "Interactive",
      view: interactive,
    },
    {
      name: "ghost",
      note: "Ghost drops the card, for a calendar inside one.",
      title: "Ghost",
      view: ghost,
    },
    {
      name: "navSizes",
      note: "Small round arrows and touch arrows.",
      title: "Arrow sizes",
      view: navSizes,
    },
    { name: "disabled", title: "Disabled", view: disabled },
  ],
  summary: "Pick a day from a month grid.",
  title: "Calendar",
  usage: [
    {
      good: true,
      text: "One month, one pick.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("January 2027, day 1"),
    },
    {
      good: false,
      text: "Two months at once is a range, not a day.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("January and February side by side"),
    },
  ],
};
