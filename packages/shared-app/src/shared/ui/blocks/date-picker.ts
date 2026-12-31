import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";

import {
  formatMonthPanelText,
  formatPanelText,
  hourLabel,
} from "./date-panel-model.ts";
import { datePickerField } from "./date-picker-field.ts";
import type { DatePickerBaseOptions } from "./date-picker-field.ts";
import { clampDate, monthOf } from "./date-wheels-model.ts";
import type { IsoDate } from "./date-wheels-model.ts";
import {
  commitDueDraft,
  defaultDue,
  draftDateFromText,
  draftTimeFromText,
  todayInZone,
  wallDateUtc,
  wallTimeOfDay,
} from "./picker-due.ts";

/** `value`, `draft`, `min`, `max` and the dates of `picks` are `YYYY-MM`. An empty value is `""`. */
export interface DatePickerMonthOptions<Msg> extends DatePickerBaseOptions<
  Msg,
  string,
  string | null
> {
  readonly precision: "month";
  readonly max?: string | undefined;
  readonly min?: string | undefined;
}

/** `value`, `draft`, `min`, `max` and the dates of `picks` are `YYYY-MM-DD`. An empty value is `""`. */
export interface DatePickerDayOptions<Msg> extends DatePickerBaseOptions<
  Msg,
  string,
  string | null
> {
  readonly precision: "day";
  readonly max?: IsoDate | undefined;
  readonly min?: IsoDate | undefined;
}

export const DatePickerMinuteDraft = Schema.Struct({
  date: Schema.NullOr(Schema.DateTimeUtc),
  time: Schema.NullOr(TimeOfDay),
});

/** An instant, picked as wall time in `timeZone`. `min` and `max` are whole days. */
export interface DatePickerMinuteOptions<Msg> extends DatePickerBaseOptions<
  Msg,
  DateTime.Utc | null,
  typeof DatePickerMinuteDraft.Type
> {
  readonly precision: "minute";
  readonly max?: IsoDate | undefined;
  readonly min?: IsoDate | undefined;
  readonly minuteStep?: number | undefined;
  readonly timeZone: string;
}

export type DatePickerOptions<Msg> =
  | DatePickerMonthOptions<Msg>
  | DatePickerDayOptions<Msg>
  | DatePickerMinuteOptions<Msg>;

const deviceToday = (): IsoDate =>
  DateTime.formatIsoDateUtc(
    todayInZone(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      DateTime.nowUnsafe()
    )
  );

const dayDisplay = (value: IsoDate, today: IsoDate): string => {
  const text = formatPanelText(value, null, "en-GB");

  if (value !== today) {
    return text;
  }

  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(DateTime.toDateUtc(DateTime.makeUnsafe(`${value}T00:00:00Z`)));

  return `Today, ${day}`;
};

const clearLabelOf = (options: {
  readonly clearLabel?: string | undefined;
  readonly optional?: boolean | undefined;
}): string | undefined =>
  options.clearLabel ?? (options.optional === true ? "Clear" : undefined);

const firstDay = (month: string): IsoDate => `${month}-01`;

const firstDayOr = (month: string | undefined): IsoDate | undefined =>
  month === undefined ? undefined : firstDay(month);

const monthPicker = <Msg>(
  h: Html.H<Msg>,
  options: DatePickerMonthOptions<Msg>
) => {
  const range = {
    max: firstDayOr(options.max),
    min: firstDayOr(options.min),
  };

  const today = deviceToday();

  const value = options.value === "" ? null : firstDay(options.value);

  const seed = value ?? clampDate(firstDay(monthOf(today)), range);

  const shown = firstDayOr(options.draft ?? undefined) ?? seed;

  return datePickerField(h, options, {
    display:
      value === null
        ? (options.placeholder ?? "Pick a month")
        : formatMonthPanelText(value, options.locale),
    onCleared: options.onChange(""),
    onCommitted: ({ day }) => options.onChange(monthOf(day)),
    onDone: options.onChange(monthOf(shown)),
    panel: {
      ...range,
      clearLabel: clearLabelOf(options),
      kind: "month-only",
      locale: options.locale,
      picks: Arr.map(options.picks ?? [], (pick) => ({
        date: firstDay(pick.date),
        label: pick.label,
      })),
      seedDay: seed,
      today,
      value,
    },
    wheels: {
      date: shown,
      kind: "month",
      onChange: (date) => options.onDraftChange(monthOf(date)),
    },
  });
};

const dayPicker = <Msg>(h: Html.H<Msg>, options: DatePickerDayOptions<Msg>) => {
  const range = { max: options.max, min: options.min };

  const today = deviceToday();

  const value = options.value === "" ? null : options.value;

  const seed = value ?? clampDate(today, range);

  const shown = options.draft ?? seed;

  return datePickerField(h, options, {
    display:
      value === null
        ? (options.placeholder ?? "Pick a date")
        : dayDisplay(value, today),
    onCleared: options.onChange(""),
    onCommitted: ({ day }) => options.onChange(day),
    onDone: options.onChange(shown),
    panel: {
      ...range,
      clearLabel: clearLabelOf(options),
      kind: "date-only",
      locale: options.locale,
      picks: options.picks ?? [],
      seedDay: seed,
      today,
      value,
    },
    wheels: { date: shown, kind: "date", onChange: options.onDraftChange },
  });
};

const minutePicker = <Msg>(
  h: Html.H<Msg>,
  options: DatePickerMinuteOptions<Msg>
) => {
  const range = { max: options.max, min: options.min };

  const now = DateTime.nowUnsafe();

  const fallback = defaultDue(options.timeZone, now);

  const seedDay = clampDate(
    DateTime.formatIsoDateUtc(options.draft.date ?? fallback.date),
    range
  );

  const time = options.draft.time ?? fallback.time;

  const zoned =
    options.value === null
      ? null
      : DateTime.setZoneNamedUnsafe(options.value, options.timeZone);

  const valueDay =
    zoned === null ? null : DateTime.formatIsoDateUtc(wallDateUtc(zoned));

  const commit = (day: IsoDate, at: typeof time) =>
    options.onChange(
      commitDueDraft(draftDateFromText(day), at, options.timeZone)
    );

  return datePickerField(h, options, {
    display:
      zoned === null || valueDay === null
        ? (options.placeholder ?? "Pick a date")
        : `${formatPanelText(valueDay, null, "en-GB")}, ${Str.slice(String(wallTimeOfDay(zoned)), 0, 5)}`,
    onCleared: options.onChange(null),
    onCommitted: ({ day, hour, minute }) =>
      commit(
        day,
        draftTimeFromText(
          `${hourLabel(hour ?? 0)}:${hourLabel(minute ?? 0)}`
        ) ?? time
      ),
    onDone: commit(seedDay, time),
    panel: {
      ...range,
      clearLabel: clearLabelOf(options),
      kind: "date-time",
      locale: options.locale,
      minuteStep: options.minuteStep,
      picks: options.picks ?? [],
      seedDay,
      seedTime: String(time),
      today: DateTime.formatIsoDateUtc(todayInZone(options.timeZone, now)),
      value: valueDay,
    },
    wheels: {
      date: seedDay,
      kind: "near",
      minuteStep: options.minuteStep,
      onChange: (date, text) =>
        options.onDraftChange({
          date: draftDateFromText(date),
          time: draftTimeFromText(text) ?? time,
        }),
      time: String(time),
    },
  });
};

/** One date field for every form. `precision` decides what it shows on the phone and on the desktop. */
export const DatePicker = <Msg>(
  h: Html.H<Msg>,
  options: DatePickerOptions<Msg>
) => {
  if (options.precision === "month") {
    return monthPicker(h, options);
  }

  return options.precision === "day"
    ? dayPicker(h, options)
    : minutePicker(h, options);
};
