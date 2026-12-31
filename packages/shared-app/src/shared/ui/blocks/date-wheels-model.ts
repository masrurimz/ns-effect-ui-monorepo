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

export const monthOf = (date: IsoDate): string => Str.slice(date, 0, 7);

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

export const minuteItems = (
  time: string,
  minuteStep = 5
): readonly WheelItem[] => {
  const minute = Number(Str.split(time, ":")[1] ?? "0");

  const step =
    Num.between(minuteStep, { minimum: 1, maximum: 60 }) &&
    Number.isInteger(minuteStep)
      ? minuteStep
      : 5;

  const stepped = Arr.makeBy(
    Math.max(1, Math.floor(60 / step)),
    (index) => index * step
  );

  const minutes =
    Num.between(minute, { minimum: 0, maximum: 59 }) && minute % step !== 0
      ? Option.getOrElse(
          Arr.insertAt(stepped, Math.floor(minute / step) + 1, minute),
          () => stepped
        )
      : stepped;

  return Arr.map(minutes, (value) => {
    const text = pad2(value);

    return { label: text, value: text };
  });
};

export const formatMonthSheetTitle = (
  date: IsoDate,
  locale?: string
): string => {
  const { month, year } = partsOf(date);

  return `${nameFormatter(locale, { month: "long" }).format(
    toUtc(fromParts(year, month, 1)).epochMilliseconds
  )} ${year}`;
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

export interface ParsedTypedDateTime {
  readonly day: IsoDate;
  readonly hour: number | null;
  readonly minute: number | null;
}

const typedMonths = new Map<string, number>([
  ["apr", 4],
  ["april", 4],
  ["aug", 8],
  ["august", 8],
  ["dec", 12],
  ["december", 12],
  ["feb", 2],
  ["february", 2],
  ["jan", 1],
  ["january", 1],
  ["jul", 7],
  ["july", 7],
  ["jun", 6],
  ["june", 6],
  ["mar", 3],
  ["march", 3],
  ["may", 5],
  ["nov", 11],
  ["november", 11],
  ["oct", 10],
  ["october", 10],
  ["sep", 9],
  ["sept", 9],
  ["september", 9],
]);

const typedWeekdays = new Map<string, number>([
  ["fri", 5],
  ["friday", 5],
  ["mon", 1],
  ["monday", 1],
  ["sat", 6],
  ["saturday", 6],
  ["sun", 0],
  ["sunday", 0],
  ["thu", 4],
  ["thursday", 4],
  ["tue", 2],
  ["tuesday", 2],
  ["wed", 3],
  ["wednesday", 3],
]);

const isValidDateParts = (year: number, month: number, day: number): boolean =>
  Num.between(month, { minimum: 1, maximum: 12 }) &&
  day >= 1 &&
  day <= daysInMonth(year, month);

const resolveTypedYear = (
  options: {
    readonly missingYear: "next" | "current";
    readonly today: IsoDate;
  },
  month: number,
  day: number
): number | null => {
  const todayParts = partsOf(options.today);

  if (options.missingYear === "current") {
    return isValidDateParts(todayParts.year, month, day)
      ? todayParts.year
      : null;
  }

  let year =
    month < todayParts.month ||
    (month === todayParts.month && day < todayParts.day)
      ? todayParts.year + 1
      : todayParts.year;

  for (
    let attempt = 0;
    attempt < 8 && !isValidDateParts(year, month, day);
    attempt += 1
  ) {
    year += 1;
  }

  return isValidDateParts(year, month, day) ? year : null;
};

interface TypedParts {
  readonly year: number | null;
  readonly month: number | null;
  readonly day: number | null;
  readonly weekday: number | undefined;
}

const typedDateParts = (
  dateText: string,
  options: {
    readonly missingYear: "next" | "current";
    readonly today: IsoDate;
  }
): TypedParts => {
  const named =
    /^(?:(?<weekday>[A-Za-z]+)\s+)?(?<day>\d{1,2}),?\s+(?<month>[A-Za-z]+)(?:\s*,?\s+(?<year>\d{4}))?$/u.exec(
      dateText
    );

  const iso = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/u.exec(dateText);

  const slash =
    /^(?<day>\d{1,2})\/(?<month>\d{1,2})(?:\/(?<year>\d{4}))?$/u.exec(dateText);

  if (named?.groups !== undefined) {
    const monthWord = Str.toLowerCase(named.groups.month ?? "");

    const month: number | null = typedMonths.get(monthWord) ?? null;

    const day = Number(named.groups.day);

    if (month === null) {
      return { day: null, month: null, weekday: undefined, year: null };
    }

    let weekday: number | undefined;

    if (named.groups.weekday !== undefined) {
      const weekdayWord = Str.toLowerCase(named.groups.weekday);

      weekday = typedWeekdays.get(weekdayWord);

      if (weekday === undefined) {
        return { day: null, month: null, weekday: undefined, year: null };
      }
    }

    const year =
      named.groups.year === undefined
        ? resolveTypedYear(
            { missingYear: options.missingYear, today: options.today },
            month,
            day
          )
        : Number(named.groups.year);

    return { day, month, weekday, year };
  }

  if (iso?.groups !== undefined) {
    return {
      day: Number(iso.groups.day),
      month: Number(iso.groups.month),
      weekday: undefined,
      year: Number(iso.groups.year),
    };
  }

  if (slash?.groups !== undefined) {
    const day = Number(slash.groups.day);

    const month = Number(slash.groups.month);

    const year =
      slash.groups.year === undefined
        ? resolveTypedYear(
            { missingYear: options.missingYear, today: options.today },
            month,
            day
          )
        : Number(slash.groups.year);

    return { day, month, weekday: undefined, year };
  }

  return { day: null, month: null, weekday: undefined, year: null };
};

const splitTypedTime = (
  collapsed: string,
  withTime: boolean
): {
  readonly dateText: string;
  readonly hour: number | null;
  readonly minute: number | null;
} | null => {
  const timeMatch = /(?<hour>\d{1,2}):(?<minute>\d{2})$/u.exec(collapsed);

  if (timeMatch?.groups === undefined) {
    return { dateText: collapsed, hour: null, minute: null };
  }

  const hour = Number(timeMatch.groups.hour);

  const minute = Number(timeMatch.groups.minute);

  if (!withTime || hour > 23 || minute > 59) {
    return null;
  }

  return {
    dateText: Str.replace(
      Str.trim(Str.slice(collapsed, 0, timeMatch.index)),
      /,$/u,
      ""
    ),
    hour,
    minute,
  };
};

/** Parses a typed month: `Feb 2028`, `2028-02` or `02/2028`. */
export const parseTypedMonth = (text: string): string | null => {
  const collapsed = Str.toLowerCase(Str.trim(text));

  const iso = /^(?<year>\d{4})-(?<month>\d{1,2})$/u.exec(collapsed);

  if (iso?.groups !== undefined) {
    const year = Number(iso.groups.year);
    const month = Number(iso.groups.month);

    return Num.between(month, { minimum: 1, maximum: 12 })
      ? `${Str.padStart(String(year), 4, "0")}-${pad2(month)}`
      : null;
  }

  const slash = /^(?<month>\d{1,2})\/(?<year>\d{4})$/u.exec(collapsed);

  if (slash?.groups !== undefined) {
    const month = Number(slash.groups.month);
    const year = Number(slash.groups.year);

    return Num.between(month, { minimum: 1, maximum: 12 })
      ? `${Str.padStart(String(year), 4, "0")}-${pad2(month)}`
      : null;
  }

  const named = /^(?<month>[a-z]+)\s+(?<year>\d{4})$/u.exec(collapsed);

  if (named?.groups !== undefined) {
    const month = typedMonths.get(named.groups.month ?? "");

    return month === undefined
      ? null
      : `${Str.padStart(named.groups.year ?? "", 4, "0")}-${pad2(month)}`;
  }

  return null;
};

export const parseTypedDateTime = (
  text: string,
  options: {
    readonly withTime: boolean;
    readonly today: IsoDate;
    readonly baseDay: IsoDate;
    readonly missingYear?: "next" | "current" | undefined;
  }
): ParsedTypedDateTime | null => {
  const collapsed = Arr.join(Str.split(Str.trim(text), /\s+/u), " ");

  if (collapsed === "") {
    return null;
  }

  const split = splitTypedTime(collapsed, options.withTime);

  if (split === null) {
    return null;
  }

  const { dateText, hour, minute } = split;

  if (dateText === "") {
    return hour === null || minute === null
      ? null
      : { day: options.baseDay, hour, minute };
  }

  const missingYear =
    options.missingYear ?? (options.withTime ? "next" : "current");

  const { day, month, weekday, year } = typedDateParts(dateText, {
    missingYear,
    today: options.today,
  });

  if (
    year === null ||
    month === null ||
    day === null ||
    !isValidDateParts(year, month, day)
  ) {
    return null;
  }

  const isoDay = fromParts(year, month, day);

  if (
    weekday !== undefined &&
    weekday !== DateTime.toPartsUtc(toUtc(isoDay)).weekDay
  ) {
    return null;
  }

  return { day: isoDay, hour, minute };
};
