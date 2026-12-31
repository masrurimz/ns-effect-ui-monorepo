import { DateTime } from "effect";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import type { View } from "effect/ui";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Calendar } from "effect/ui/kit";
import { Calendar as CalendarIcon, Check } from "lucide";

import { Button } from "#ui/button";
import type { CalendarParts } from "#ui/calendar";
import { Input, InputGroup, InputIcon } from "#ui/input";

import {
  DatePanelMessage,
  DatePanelModel,
  DatePanelPropsSchema,
  formatPanelText,
  monthStart,
} from "./date-panel-model.ts";
import type { DatePanelModelType, DatePanelProps } from "./date-panel-model.ts";
import {
  datePanelCalendarBody,
  datePanelMonthGrid,
  datePanelTimeColumns,
} from "./date-panel-view.ts";
import { parseTypedDateTime } from "./date-wheels-model.ts";
import type { IsoDate } from "./date-wheels-model.ts";
import { QuickPicks } from "./date-wheels.ts";
import { LucideIcon } from "./lucide-icon.ts";

export const DatePanelEvents = UiSchema.TaggedEnum({
  Cleared: {},
  Committed: {
    day: Schema.String,
    hour: Schema.NullOr(Schema.Finite),
    minute: Schema.NullOr(Schema.Finite),
  },
});

const seedTime = (props: DatePanelProps): DatePanelModelType["time"] => {
  if (props.kind === "date-only") {
    return null;
  }

  const [hour, minute] = Str.split(props.seedTime, ":");

  return { hour: Number(hour), minute: Number(minute ?? "0") };
};

const pick = (
  model: DatePanelModelType,
  change: {
    readonly day?: IsoDate;
    readonly time?: DatePanelModelType["time"];
  },
  locale: string | undefined
): DatePanelModelType => {
  const day = change.day ?? model.day;

  const time = change.time ?? model.time;

  return {
    ...model,
    day,
    error: null,
    text: formatPanelText(day, time, locale),
    time,
    viewMonth: monthStart(day),
  };
};

const rangeError = (day: IsoDate, props: DatePanelProps): string | null => {
  if (props.min !== undefined && day < props.min) {
    return `Pick ${formatPanelText(props.min, null, props.locale)} or later`;
  }

  if (props.max !== undefined && day > props.max) {
    return `Pick ${formatPanelText(props.max, null, props.locale)} or earlier`;
  }

  return null;
};

const parseText = (
  text: string,
  model: DatePanelModelType,
  props: DatePanelProps
) =>
  text === formatPanelText(model.day, model.time, props.locale)
    ? { day: model.day, hour: null, minute: null }
    : parseTypedDateTime(text, {
        baseDay: model.day,
        missingYear: model.time === null ? "current" : "next",
        today: props.today,
        withTime: model.time !== null,
      });

const committed = (day: IsoDate, time: DatePanelModelType["time"]) =>
  DatePanelEvents.Committed({
    day,
    hour: time?.hour ?? null,
    minute: time?.minute ?? null,
  });

const panelFooter = (
  h: Html.H<typeof DatePanelMessage.Type>,
  props: DatePanelProps
): View.Content<typeof DatePanelMessage.Type> | null => {
  const clear =
    props.value === null || props.clearLabel === undefined
      ? null
      : Button(h, {
          onPress: DatePanelMessage.ClearPressed(),
          size: "decision-sm",
          variant: "ghost",
        }).children(props.clearLabel);

  if (props.kind === "date-only") {
    return clear === null ? null : h.div.class("flex").children(clear);
  }

  return h.div.class("flex items-center gap-2").children(
    clear,
    h.div.class("ms-auto"),
    Button(h, {
      onPress: DatePanelMessage.Submitted(),
      size: "decision-sm",
      variant: "brand-solid",
    }).children(LucideIcon(h, { class: "size-4", icon: Check }), "Done")
  );
};

export const DatePanel = Html.component({
  events: DatePanelEvents,
  message: DatePanelMessage,
  model: DatePanelModel,
  name: "DatePanel",
  props: DatePanelPropsSchema,
}).make({
  init: ({ props }) => {
    const time = seedTime(props);

    return {
      day: props.seedDay,
      error: null,
      monthGrid: false,
      text: formatPanelText(props.seedDay, time, props.locale),
      time,
      viewMonth: monthStart(props.seedDay),
    };
  },
  update: {
    ClearPressed: ($) => $.emit(DatePanelEvents.Cleared()),
    DayPicked: ($, { day }) => {
      const next = pick($.model, { day }, $.props.locale);

      return next.time === null
        ? $.set(next).emit(committed(day, null))
        : $.set(next);
    },
    MonthGridToggled: ($) => $.evolve({ monthGrid: (open) => !open }),
    MonthPicked: ($, { month }) =>
      $.evolve({ monthGrid: false, viewMonth: month }),
    MonthViewed: ($, { month }) => $.evolve({ viewMonth: month }),
    Submitted: ($) => {
      const { model, props } = $;

      const parsed = parseText(model.text, model, props);

      if (parsed === null) {
        return $.evolve({
          error:
            model.time === null ? "Try 1 Jan 2027" : "Try 1 Jan 2027, 14:35",
        });
      }

      const error = rangeError(parsed.day, props);

      if (error !== null) {
        return $.evolve({ error });
      }

      return $.emit(
        committed(
          parsed.day,
          model.time === null
            ? null
            : {
                hour: parsed.hour ?? model.time.hour,
                minute: parsed.minute ?? model.time.minute,
              }
        )
      );
    },
    TextChanged: ($, { text }) => {
      const { model, props } = $;

      const parsed = parseText(text, model, props);

      if (parsed === null) {
        return $.evolve({ error: null, text });
      }

      const error = rangeError(parsed.day, props);

      if (error !== null) {
        return $.evolve({ error, text });
      }

      return $.set({
        ...model,
        day: parsed.day,
        error: null,
        text,
        time:
          model.time === null
            ? null
            : {
                hour: parsed.hour ?? model.time.hour,
                minute: parsed.minute ?? model.time.minute,
              },
        viewMonth: monthStart(parsed.day),
      });
    },
    TimePicked: ($, { hour, minute }) =>
      $.set(pick($.model, { time: { hour, minute } }, $.props.locale)),
  },
  view: (h, model) => {
    const { props } = h;

    const { time } = model;

    const body = (calendarParts: CalendarParts) =>
      h.div
        .class("flex flex-row gap-3")
        .children(
          model.monthGrid
            ? datePanelMonthGrid(h, model, props)
            : datePanelCalendarBody(h, model, props, calendarParts),
          time === null ? null : datePanelTimeColumns(h, time, props)
        );

    return Calendar(h, {
      onEmit: {
        Picked: ({ date }) =>
          DatePanelMessage.DayPicked({ day: DateTime.formatIsoDateUtc(date) }),
        RequestedMonth: ({ month }) =>
          DatePanelMessage.MonthViewed({
            month: DateTime.formatIsoDateUtc(month),
          }),
      },
      props: {
        firstDayOfWeek: 1,
        locale: props.locale,
        max:
          props.max === undefined
            ? undefined
            : DateTime.makeUnsafe(`${props.max}T00:00:00Z`),
        min:
          props.min === undefined
            ? undefined
            : DateTime.makeUnsafe(`${props.min}T00:00:00Z`),
        month: DateTime.makeUnsafe(`${model.viewMonth}T00:00:00Z`),
        today: DateTime.makeUnsafe(`${props.today}T00:00:00Z`),
        value: DateTime.makeUnsafe(`${model.day}T00:00:00Z`),
      },
      view: (calendarParts) =>
        h.div.class("flex flex-col gap-3").children(
          InputGroup(h, { size: "panel-field" }).children(
            InputIcon(h).children(
              LucideIcon(h, { class: "size-4 shrink-0", icon: CalendarIcon })
            ),
            Input(h, {
              onUpdate: ({ value }) =>
                DatePanelMessage.TextChanged({ text: value }),
              props: { value: model.text },
            })
              .attr("aria-invalid", model.error === null ? undefined : "true")
              .attr("aria-label", time === null ? "Date" : "Date and time")
              .on(
                "keydown",
                (payload: Html.KeyPayload) =>
                  payload.key === "Enter" && !payload.composing
                    ? DatePanelMessage.Submitted()
                    : undefined,
                { preventDefault: true }
              ),
            h.kbd
              .class(
                "me-3 shrink-0 font-sans rounded-sm bg-popover px-1.5 text-option-detail font-medium text-muted-foreground"
              )
              .attr("aria-hidden", "true")
              .children("Enter")
          ),
          model.error === null
            ? null
            : h.p
                .class("m-0 px-1 text-detail text-destructive")
                .attr("role", "alert")
                .children(model.error),
          QuickPicks(h, {
            max: props.max,
            min: props.min,
            onPicked: (day) => DatePanelMessage.DayPicked({ day }),
            picks: props.picks,
            size: "sm",
            value: model.day,
          }),
          body(calendarParts),
          panelFooter(h, props)
        ),
    });
  },
});
