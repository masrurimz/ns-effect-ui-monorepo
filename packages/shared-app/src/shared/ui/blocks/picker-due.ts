import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { TimeOfDay } from "effect/ui/kit";
import type { TimeOfDay as TimeOfDayType } from "effect/ui/kit";

export interface DueDraft {
  readonly date: DateTime.Utc | null;
  readonly month: DateTime.Utc;
  readonly time: TimeOfDayType | null;
}

export const defaultDueTime: TimeOfDayType = TimeOfDay.make("09:00");

const pad2 = (value: number): string => Str.padStart(String(value), 2, "0");

export const wallDateUtc = (zoned: DateTime.Zoned): DateTime.Utc =>
  DateTime.makeUnsafe(
    `${DateTime.getPart(zoned, "year")}-${pad2(DateTime.getPart(zoned, "month"))}-${pad2(DateTime.getPart(zoned, "day"))}T00:00:00Z`
  );

const wallTimeOfDay = (zoned: DateTime.Zoned): TimeOfDayType =>
  TimeOfDay.make(
    `${pad2(DateTime.getPart(zoned, "hour"))}:${pad2(DateTime.getPart(zoned, "minute"))}`
  );

export const draftTimeFromText = (text: string): TimeOfDayType | null => {
  const match =
    /^(?<hour>\d{1,2}):(?<minute>\d{2})(?::(?<second>\d{2}))?$/u.exec(
      Str.trim(text)
    );

  if (match?.groups === undefined) {
    return null;
  }

  const hour = Number(match.groups.hour);

  const minute = Number(match.groups.minute);

  const second = Number(match.groups.second ?? 0);

  return hour > 23 || minute > 59 || second > 59
    ? null
    : TimeOfDay.make(
        `${pad2(hour)}:${pad2(minute)}${second === 0 ? "" : `:${pad2(second)}`}`
      );
};

export const draftDateFromText = (text: string): DateTime.Utc | null => {
  const match = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/u.exec(
    Str.trim(text)
  );

  if (match?.groups === undefined) {
    return null;
  }

  const parsed = DateTime.makeUnsafe(
    `${match.groups.year}-${match.groups.month}-${match.groups.day}T00:00:00Z`
  );

  return DateTime.getPartUtc(parsed, "year") === Number(match.groups.year) &&
    DateTime.getPartUtc(parsed, "month") === Number(match.groups.month) &&
    DateTime.getPartUtc(parsed, "day") === Number(match.groups.day)
    ? parsed
    : null;
};

export const dueDraftForValue = (
  value: DateTime.Utc | null,
  timeZone: string,
  now: DateTime.Utc
): DueDraft => {
  if (value === null) {
    return {
      date: null,
      month: wallDateUtc(DateTime.setZoneNamedUnsafe(now, timeZone)),
      time: null,
    };
  }

  const source = DateTime.setZoneNamedUnsafe(value, timeZone);

  const date = wallDateUtc(source);

  return {
    date,
    month: date,
    time: wallTimeOfDay(source),
  };
};

const addWallDays = (date: DateTime.Utc, days: number): DateTime.Utc =>
  DateTime.makeUnsafe(date.epochMilliseconds + days * 86_400_000);

export interface DueDefault {
  readonly date: DateTime.Utc;
  readonly time: TimeOfDayType;
}

export const defaultDue = (timeZone: string, now: DateTime.Utc): DueDefault => {
  const zoned = DateTime.setZoneNamedUnsafe(now, timeZone);

  const today = wallDateUtc(zoned);

  const pastNine =
    `${pad2(DateTime.getPart(zoned, "hour"))}:${pad2(DateTime.getPart(zoned, "minute"))}:${pad2(DateTime.getPart(zoned, "second"))}` >
    "09:00:00";

  return {
    date: pastNine ? addWallDays(today, 1) : today,
    time: defaultDueTime,
  };
};

export const dueDraftForOpen = (
  value: DateTime.Utc | null,
  timeZone: string,
  now: DateTime.Utc
): DueDraft => {
  if (value === null) {
    const seeded = defaultDue(timeZone, now);

    return { date: seeded.date, month: seeded.date, time: seeded.time };
  }

  return dueDraftForValue(value, timeZone, now);
};

export const commitDueDraft = (
  draftDate: DateTime.Utc | null,
  draftTime: TimeOfDayType | null,
  timeZone: string
): DateTime.Utc | null => {
  if (draftDate === null) {
    return null;
  }

  const effective = draftTime ?? defaultDueTime;

  const [hourText, minuteText, secondText] = Str.split(effective, ":");

  const hour = Number(hourText);

  const minute = Number(minuteText);

  const second = Number(secondText ?? "0");

  const wall = `${DateTime.formatIsoDateUtc(draftDate)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;

  const zoned = DateTime.makeZonedUnsafe(wall, {
    adjustForTimeZone: true,
    timeZone,
  });

  return DateTime.makeUnsafe(zoned.epochMilliseconds);
};

const yearInZone = (date: Date, timeZone: string, locale?: string): string =>
  Option.getOrUndefined(
    Arr.findFirst(
      new Intl.DateTimeFormat(locale, {
        timeZone,
        year: "numeric",
      }).formatToParts(date),
      (part) => part.type === "year"
    )
  )?.value ?? "";

export const formatDueAt = (
  value: DateTime.Utc,
  timeZone: string,
  locale?: string,
  now: DateTime.Utc = DateTime.nowUnsafe()
): string => {
  const date = DateTime.toDateUtc(value);

  const sameYear =
    yearInZone(date, timeZone, locale) ===
    yearInZone(DateTime.toDateUtc(now), timeZone, locale);

  return new Intl.DateTimeFormat(
    locale,
    sameYear
      ? {
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          month: "short",
          timeZone,
        }
      : { dateStyle: "medium", timeStyle: "short", timeZone }
  ).format(date);
};
