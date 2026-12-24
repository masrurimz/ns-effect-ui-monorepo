import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { RangeCalendar } from "effect/ui/kit";

import { CalendarGrid, CalendarHeader, CalendarRoot } from "./calendar.ts";

export type RangeCalendarParts = Component.Headless.Parts<typeof RangeCalendar>;

const cellClass =
  "flex items-center justify-center p-0 text-center has-data-[in-range]:bg-brand-wash first:rounded-s-sm last:rounded-e-sm " +
  "has-data-[range-start]:rounded-s-sm has-data-[range-end]:rounded-e-sm";

const dayClass =
  "inline-grid size-8 place-items-center rounded-sm p-0 text-[13px] text-foreground tabular-nums " +
  "transition-colors duration-150 hover:bg-accent focus-visible:relative focus-visible:outline-offset-1 " +
  "not-data-[in-range]:data-[today]:bg-accent data-[today]:font-semibold " +
  "not-data-[in-range]:data-[outside-month]:text-muted-foreground not-data-[in-range]:data-[outside-month]:opacity-55 " +
  "data-[range-start]:bg-brand data-[range-start]:text-brand-foreground data-[range-start]:hover:bg-brand " +
  "data-[range-end]:bg-brand data-[range-end]:text-brand-foreground data-[range-end]:hover:bg-brand " +
  "data-[unavailable]:cursor-not-allowed data-[unavailable]:text-muted-foreground data-[unavailable]:line-through " +
  "data-[unavailable]:hover:bg-transparent " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground data-[disabled]:opacity-35! " +
  "data-[disabled]:hover:bg-transparent";

export const RangeCalendarRoot = <Msg>(
  h: Html.H<Msg>,
  rangeCalendar: RangeCalendarParts,
  options: {
    readonly variant?: "card" | "ghost" | undefined;
    readonly class?: string | undefined;
  } = {}
) => CalendarRoot(h, rangeCalendar, options);

export const RangeCalendarHeader = <Msg>(
  h: Html.H<Msg>,
  rangeCalendar: RangeCalendarParts,
  options: { readonly class?: string | undefined } = {}
) => CalendarHeader(h, rangeCalendar, options);

export const RangeCalendarGrid = <Msg>(
  h: Html.H<Msg>,
  rangeCalendar: RangeCalendarParts,
  options: {
    readonly class?: string | undefined;
  } = {}
) => CalendarGrid(h, rangeCalendar, { ...options, cellClass, dayClass });
