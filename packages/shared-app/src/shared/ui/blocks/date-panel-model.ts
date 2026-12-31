import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Component, Mount, UiSchema } from "effect/ui";

import { partsOf } from "./date-wheels-model.ts";
import type { IsoDate } from "./date-wheels-model.ts";

export const DatePanelMessage = UiSchema.TaggedEnum({
  ClearPressed: {},
  DayPicked: { day: Schema.String },
  MonthGridToggled: {},
  MonthPicked: { month: Schema.String },
  MonthViewed: { month: Schema.String },
  Submitted: {},
  TextChanged: { text: Schema.String },
  TimePicked: { hour: Schema.Finite, minute: Schema.Finite },
});

export const DatePanelModel = Schema.Struct({
  day: Schema.String,
  error: Schema.NullOr(Schema.String),
  monthGrid: Schema.Boolean,
  text: Schema.String,
  /** `null` when the field holds a date only. */
  time: Schema.NullOr(
    Schema.Struct({ hour: Schema.Finite, minute: Schema.Finite })
  ),
  /** The first day of the month on show. */
  viewMonth: Schema.String,
});

export type DatePanelModelType = typeof DatePanelModel.Type;

export const monthStart = (day: IsoDate): IsoDate =>
  `${Str.slice(day, 0, 7)}-01`;

const rowHeight = 32;

export const hourLabel = (value: number): string =>
  Str.padStart(String(value), 2, "0");

export const monthLabel = (month: number, locale?: string): string =>
  new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(
    DateTime.makeUnsafe(`2024-${hourLabel(month)}-01T00:00:00Z`)
      .epochMilliseconds
  );

export const fullMonthLabel = (month: number, locale?: string): string =>
  new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(
    DateTime.makeUnsafe(`2024-${hourLabel(month)}-01T00:00:00Z`)
      .epochMilliseconds
  );

export const formatPanelText = (
  day: IsoDate,
  time: DatePanelModelType["time"],
  locale?: string
): string => {
  const { day: dayOfMonth, month, year } = partsOf(day);

  const dateText = `${new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "short" }).format(DateTime.makeUnsafe(`${day}T00:00:00Z`).epochMilliseconds)} ${dayOfMonth} ${monthLabel(month, locale)} ${year}`;

  return time === null
    ? dateText
    : `${dateText}, ${hourLabel(time.hour)}:${hourLabel(time.minute)}`;
};

export const dayCellClass =
  "relative inline-grid size-9 place-items-center rounded-md p-0 text-detail tabular-nums text-foreground " +
  "data-[today]:after:absolute data-[today]:after:bottom-1 data-[today]:after:start-1/2 data-[today]:after:size-1 data-[today]:after:-translate-x-1/2 data-[today]:after:rounded-full data-[today]:after:bg-brand " +
  "transition-colors duration-fast hover:bg-accent focus-visible:relative focus-visible:outline-offset-1 " +
  "data-[selected]:bg-brand data-[selected]:text-brand-foreground data-[selected]:font-bold data-[selected]:hover:bg-brand " +
  "data-[outside-month]:text-muted-foreground data-[outside-month]:opacity-55 " +
  "not-data-[selected]:not-data-[disabled]:data-[today]:text-brand not-data-[selected]:not-data-[disabled]:data-[today]:font-bold not-data-[selected]:not-data-[disabled]:data-[today]:opacity-100 " +
  "data-[unavailable]:cursor-not-allowed data-[unavailable]:text-muted-foreground data-[unavailable]:opacity-35 data-[unavailable]:hover:bg-transparent " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground data-[disabled]:opacity-35 data-[disabled]:hover:bg-transparent";

const CenterArgs = Schema.Struct({ index: Schema.Finite });

interface ListboxNode {
  readonly clientHeight: number;
  scrollTop: number;
}

const centreIndex = (node: ListboxNode, index: number): void => {
  node.scrollTop = Math.max(
    0,
    index * rowHeight - (node.clientHeight - rowHeight) / 2
  );
};

export const ListboxCenter = Mount.make(
  "DatePanelListboxCenter",
  { args: CenterArgs },
  (node: ListboxNode, initial, changes) =>
    Effect.gen(function* centre() {
      centreIndex(node, initial.index);

      yield* Stream.runForEach(changes, (args) =>
        Effect.sync(() => {
          centreIndex(node, args.index);
        })
      );

      return Component.noop;
    })
);

const sharedProps = {
  clearLabel: Schema.optional(Schema.String),
  locale: Schema.optional(Schema.String),
  max: Schema.optional(Schema.String),
  min: Schema.optional(Schema.String),
  picks: Schema.Array(
    Schema.Struct({ date: Schema.String, label: Schema.String })
  ),
  seedDay: Schema.String,
  today: Schema.String,
  value: Schema.NullOr(Schema.String),
};

export const DatePanelPropsSchema = Schema.Union([
  Schema.Struct({
    ...sharedProps,
    kind: Schema.Literal("date-time"),
    minuteStep: Schema.optional(Schema.Finite),
    seedTime: Schema.String,
  }),
  Schema.Struct({ ...sharedProps, kind: Schema.Literal("date-only") }),
  Schema.Struct({ ...sharedProps, kind: Schema.Literal("month-only") }),
]);

export const formatMonthPanelText = (day: IsoDate, locale?: string): string => {
  const { month, year } = partsOf(day);

  return `${monthLabel(month, locale)} ${year}`;
};

export type DatePanelProps = typeof DatePanelPropsSchema.Type;
