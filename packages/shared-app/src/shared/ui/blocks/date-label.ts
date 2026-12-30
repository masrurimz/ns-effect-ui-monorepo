import { DateTime } from "effect";

export const formatDueDate = (value: DateTime.Utc, timeZone = "UTC"): string =>
  new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone,
    year: "numeric",
  }).format(value.epochMilliseconds);

export const formatShortDay = (value: DateTime.Utc, timeZone: string): string =>
  new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(value.epochMilliseconds);

export const formatDay = (value: string): string =>
  formatDueDate(DateTime.makeUnsafe(`${value}T00:00:00Z`));

export const formatMonth = (value: string): string =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(DateTime.makeUnsafe(`${value}-01T00:00:00Z`).epochMilliseconds);
