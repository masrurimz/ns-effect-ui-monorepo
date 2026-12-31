import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import type { WheelItem } from "#ui/wheel";

export type IsoDate = string;

export interface QuickPick {
  readonly label: string;
  readonly date: IsoDate;
}

const dayMs = 86_400_000;

const pad2 = (value: number): string => Str.padStart(String(value), 2, "0");

const toUtc = (date: IsoDate): DateTime.Utc =>
  DateTime.makeUnsafe(`${date}T00:00:00Z`);

const fromParts = (year: number, month: number, day: number): IsoDate =>
  DateTime.formatIsoDateUtc(
    DateTime.makeUnsafe(
      `${Str.padStart(String(year), 4, "0")}-${pad2(month)}-${pad2(day)}T00:00:00Z`
    )
  );

export const partsOf = (date: IsoDate) => {
  const utc = toUtc(date);

  return {
    day: DateTime.getPartUtc(utc, "day"),
    month: DateTime.getPartUtc(utc, "month"),
    year: DateTime.getPartUtc(utc, "year"),
  };
};

const daysInMonth = (year: number, month: number): number => {
  const first = toUtc(fromParts(year, month, 1));

  const last = DateTime.subtract(DateTime.add(first, { months: 1 }), {
    days: 1,
  });

  return DateTime.getPartUtc(last, "day");
};

const diffDays = (date: IsoDate, from: IsoDate): number =>
  Math.round(
    (toUtc(date).epochMilliseconds - toUtc(from).epochMilliseconds) / dayMs
  );

export const addDays = (date: IsoDate, days: number): IsoDate =>
  DateTime.formatIsoDateUtc(DateTime.add(toUtc(date), { days }));

export const addMonths = (date: IsoDate, months: number): IsoDate =>
  DateTime.formatIsoDateUtc(DateTime.add(toUtc(date), { months }));

export const withDatePart = (
  date: IsoDate,
  part: "day" | "month" | "year",
  value: number
): IsoDate => {
  const current = partsOf(date);

  const year = part === "year" ? value : current.year;

  const month = part === "month" ? value : current.month;

  const day = Math.min(
    part === "day" ? value : current.day,
    daysInMonth(year, month)
  );

  return fromParts(year, month, day);
};

export const clampDate = (
  date: IsoDate,
  range: {
    readonly min?: IsoDate | undefined;
    readonly max?: IsoDate | undefined;
  }
): IsoDate => {
  if (range.min !== undefined && date < range.min) {
    return range.min;
  }

  if (range.max !== undefined && date > range.max) {
    return range.max;
  }

  return date;
};

export const dueQuickPicks = (today: IsoDate): readonly QuickPick[] => [
  { date: today, label: "Today" },
  { date: addDays(today, 1), label: "Tomorrow" },
  { date: addDays(today, 7), label: "Next week" },
];

export const pastQuickPicks = (today: IsoDate): readonly QuickPick[] => [
  { date: today, label: "Today" },
  { date: addDays(today, -1), label: "Yesterday" },
  { date: addDays(today, -7), label: "Last week" },
];

export const startQuickPicks = (today: IsoDate): readonly QuickPick[] => [
  { date: today, label: "Today" },
  { date: addDays(today, 7), label: "Next week" },
  { date: addMonths(today, 1), label: "Next month" },
];

export const endQuickPicks = (from: IsoDate): readonly QuickPick[] => [
  { date: addMonths(from, 1), label: "1 month" },
  { date: addMonths(from, 3), label: "3 months" },
  { date: addMonths(from, 6), label: "6 months" },
];

const nameFormatter = (
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });

export const nearDayItems = (
  today: IsoDate,
  value: IsoDate,
  locale?: string
): readonly WheelItem[] => {
  const start = value < addDays(today, -30) ? value : addDays(today, -30);

  const end = value > addDays(today, 366) ? value : addDays(today, 366);

  const count = diffDays(end, start) + 1;

  const todayYear = partsOf(today).year;

  const weekday = nameFormatter(locale, { weekday: "short" });

  const month = nameFormatter(locale, { month: "short" });

  return Arr.makeBy(count, (index) => {
    const date = addDays(start, index);

    if (date === today) {
      return { label: "Today", value: date };
    }

    const { year, day } = partsOf(date);

    const epoch = toUtc(date).epochMilliseconds;

    const yearText =
      year !== todayYear && Math.abs(diffDays(date, today)) > 60
        ? ` ${year}`
        : "";

    return {
      label: `${weekday.format(epoch)} ${day} ${month.format(
        epoch
      )}${yearText}`,
      value: date,
    };
  });
};

export const dayItems = (date: IsoDate): readonly WheelItem[] => {
  const { year, month } = partsOf(date);

  return Arr.makeBy(daysInMonth(year, month), (index) => {
    const day = String(index + 1);

    return { label: day, value: day };
  });
};

export const monthItems = (locale?: string): readonly WheelItem[] => {
  const month = nameFormatter(locale, { month: "long" });

  return Arr.makeBy(12, (index) => ({
    label: month.format(toUtc(fromParts(2024, index + 1, 1)).epochMilliseconds),
    value: String(index + 1),
  }));
};

export const yearItems = (
  today: IsoDate,
  value: IsoDate
): readonly WheelItem[] => {
  const todayYear = partsOf(today).year;

  const valueYear = partsOf(value).year;

  const first = Math.min(todayYear - 10, valueYear);

  const last = Math.max(todayYear + 10, valueYear);

  return Arr.makeBy(last - first + 1, (index) => {
    const year = String(first + index);

    return { label: year, value: year };
  });
};

export const hourItems = (): readonly WheelItem[] =>
  Arr.makeBy(24, (index) => {
    const hour = pad2(index);

    return { label: hour, value: hour };
  });

export const minuteItems = (time: string): readonly WheelItem[] => {
  const minute = Number(Str.split(time, ":")[1] ?? "0");

  const stepped = Arr.makeBy(12, (index) => index * 5);

  const minutes =
    Num.between(minute, { minimum: 0, maximum: 59 }) && minute % 5 !== 0
      ? Option.getOrElse(
          Arr.insertAt(stepped, Math.floor(minute / 5) + 1, minute),
          () => stepped
        )
      : stepped;

  return Arr.map(minutes, (value) => {
    const text = pad2(value);

    return { label: text, value: text };
  });
};

export const formatSheetTitle = (
  date: IsoDate,
  time: string | null,
  today: IsoDate,
  locale?: string
): string => {
  const { year, day } = partsOf(date);

  const epoch = toUtc(date).epochMilliseconds;

  const weekday = nameFormatter(locale, { weekday: "short" }).format(epoch);

  const month = nameFormatter(locale, { month: "short" }).format(epoch);

  const showYear =
    time === null ||
    (year !== partsOf(today).year && Math.abs(diffDays(date, today)) > 60);

  const dateText = `${weekday}, ${day} ${month}${showYear ? ` ${year}` : ""}`;

  if (time === null) {
    return dateText;
  }

  return `${dateText} at ${time}`;
};
