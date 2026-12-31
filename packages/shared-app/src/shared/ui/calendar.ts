import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Calendar } from "effect/ui/kit"
import * as Arr from "effect/Array";
import { DateTime } from "effect";
import * as Str from "effect/String";
import { ChevronLeft, ChevronRight } from "lucide"
import { cn } from "#lib/cn"
import { LucideIcon } from "./blocks/lucide-icon.ts"

/** What the kit's `Calendar` passes to its `view` closure. A `DatePicker`'s or `RangeCalendar`'s parts fit too. */
export type CalendarParts = Pick<
  Component.Headless.Parts<typeof Calendar>,
  "root" | "previous" | "next" | "weekday" | "weekdays" | "months"
>

/** One shown month of `calendar.months`: its `title`, `weeks`, and `heading`, `grid`, `cell` and `day` parts. */
export type CalendarMonth = CalendarParts["months"][number]

const rootVariants = {
  card: "rounded-lg border bg-card p-3 shadow-sm",
  ghost: ""
} as const

const navClass = "inline-grid size-7 shrink-0 place-items-center rounded-sm border border-input bg-background " +
  "text-foreground transition-colors duration-fast hover:bg-accent data-[disabled]:cursor-not-allowed " +
  "data-[disabled]:opacity-40 data-[disabled]:hover:bg-background [&_svg]:size-3.5 rtl:[&_svg]:rotate-180"

const cellClass = "flex items-center justify-center p-0"

const dayClass = "inline-grid size-8 place-items-center rounded-sm p-0 text-[0.8125rem] text-foreground tabular-nums " +
  "transition-colors duration-fast hover:bg-accent focus-visible:relative focus-visible:outline-offset-1 " +
  "not-data-[selected]:data-[today]:bg-accent data-[today]:font-semibold " +
  "not-data-[selected]:data-[outside-month]:text-muted-foreground not-data-[selected]:data-[outside-month]:opacity-55 " +
  "data-[selected]:bg-brand data-[selected]:text-brand-foreground data-[selected]:hover:bg-brand " +
  "data-[unavailable]:cursor-not-allowed data-[unavailable]:text-muted-foreground data-[unavailable]:line-through " +
  "data-[unavailable]:hover:bg-transparent " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground data-[disabled]:opacity-35! " +
  "data-[disabled]:hover:bg-transparent"

/** The element around the header and the grid. `variant: "ghost"` drops the card, for a calendar inside one. */
export const CalendarRoot = <Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  options: { readonly variant?: keyof typeof rootVariants | undefined; readonly class?: string | undefined } = {}
) =>
  calendar.root(
    h.div.class(
      cn(
        "inline-flex w-fit flex-col gap-2.5 text-[13px] outline-none data-[disabled]:opacity-60",
        rootVariants[options.variant ?? "card"],
        options.class
      )
    )
  )

const navSizes = {
  default: "",
  sm: "size-9 rounded-full border-0 bg-transparent hover:bg-accent [&_svg]:size-4",
  touch: "size-11 rounded-full border-0 bg-transparent hover:bg-accent [&_svg]:size-5"
} as const

export type CalendarNavSize = keyof typeof navSizes

const headingVariants = {
  default: "",
  start: "flex-none text-start text-sm font-semibold"
} as const

export type CalendarHeadingVariant = keyof typeof headingVariants

/**
 * The month and year. It labels the grid, so keep it in the tree: hide it with `class: "sr-only"`.
 * `month` picks one of `calendar.months`, the first by default. `variant: "start"` puts it at the start, semibold.
 */
export const CalendarHeading = <Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  options: { readonly month?: CalendarMonth | undefined; readonly variant?: CalendarHeadingVariant | undefined; readonly class?: string | undefined } = {}
) => {
  const month = options.month ?? calendar.months[0]
  return month.heading(h.div.class(cn("flex-1 text-center text-[13px] font-medium", headingVariants[options.variant ?? "default"], options.class))).children(
    month.title
  )
}

const monthYearSelectClass =
  "rounded-sm bg-transparent px-1 py-0.5 font-medium text-foreground outline-none hover:bg-accent focus-visible:outline-offset-1";

const firstOfMonth = (year: number, month: number): DateTime.Utc =>
  DateTime.makeUnsafe(
    `${year}-${Str.padStart(String(month), 2, "0")}-01T00:00:00Z`
  );

const monthName = (month: number, locale?: string): string =>
  new Intl.DateTimeFormat(locale, {
    month: "short",
    timeZone: "UTC",
  }).format(DateTime.toDateUtc(firstOfMonth(2000, month)));

/**
 * The month and year as two menus, styled like the heading they replace.
 * The year menu runs ten years either side of the shown year. Picking a
 * value only moves the shown month; the caller decides what commits.
 */
export const CalendarMonthYear = <Msg>(
  h: Html.H<Msg>,
  parts: CalendarParts,
  options: {
    readonly month: DateTime.Utc;
    readonly locale?: string | undefined;
    readonly onMonth: (month: DateTime.Utc) => Msg;
  }
) => {
  const shownMonth = DateTime.getPartUtc(options.month, "month");
  const shownYear = DateTime.getPartUtc(options.month, "year");

  const heading = parts.months[0];

  return heading
    .heading(h.div.class("flex flex-1 items-center gap-1 text-[13px]"))
    .children(
      h.select
        .attr("aria-label", "Month")
        .class(monthYearSelectClass)
        .on("change", ({ value }) =>
          options.onMonth(firstOfMonth(shownYear, Number(value)))
        )
        .children(
          ...Arr.range(1, 12).map((month) =>
            h.option
              .prop("value", String(month))
              .selected(month === shownMonth)
              .children(monthName(month, options.locale))
          )
        ),
      h.select
        .attr("aria-label", "Year")
        .class(monthYearSelectClass)
        .on("change", ({ value }) =>
          options.onMonth(firstOfMonth(Number(value), shownMonth))
        )
        .children(
          ...Arr.range(shownYear - 10, shownYear + 10).map((year) =>
            h.option
              .prop("value", String(year))
              .selected(year === shownYear)
              .children(String(year))
          )
        )
    );
};

export const CalendarPrevious = <Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  options: { readonly size?: CalendarNavSize | undefined; readonly class?: string | undefined } = {}
) => calendar.previous(h.button.class(cn(navClass, navSizes[options.size ?? "default"], options.class))).children(LucideIcon(h, { icon: ChevronLeft }))

export const CalendarNext = <Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  options: { readonly size?: CalendarNavSize | undefined; readonly class?: string | undefined } = {}
) => calendar.next(h.button.class(cn(navClass, navSizes[options.size ?? "default"], options.class))).children(LucideIcon(h, { icon: ChevronRight }))

/** The usual header: previous, the title, next. Compose the three parts yourself for another layout. */
export const CalendarHeader = <Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  options: { readonly month?: CalendarMonth | undefined; readonly class?: string | undefined } = {}
) =>
  h.div.class(cn("flex min-h-7 items-center gap-1", options.class)).children(
    CalendarPrevious(h, calendar),
    CalendarHeading(h, calendar, { month: options.month }),
    CalendarNext(h, calendar)
  )

/**
 * The whole table: the weekday row and a button for every day.
 * `month` picks one of `calendar.months`, the first by default.
 */
export const CalendarGrid = <Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  options: {
    readonly month?: CalendarMonth | undefined
    readonly class?: string | undefined
    /** Replace the look of every cell or day, as `#ui/range-calendar` does. */
    readonly cellClass?: string | undefined
    readonly dayClass?: string | undefined
  } = {}
) => {
  const month = options.month ?? calendar.months[0]
  return month.grid(h.table.class(cn("block w-full", options.class))).children(
    h.thead.class("block").attr("role", "rowgroup").children(
      h.tr.class("grid grid-cols-7").attr("role", "row").children(
        ...calendar.weekdays.map((weekday, index) =>
          calendar.weekday({
            element: h.th.attr("role", "columnheader").class("h-6 p-0 text-center text-xs font-normal text-muted-foreground"),
            index
          }).children(weekday.short)
        )
      )
    ),
    h.tbody.class("block").attr("role", "rowgroup").children(
      ...month.weeks.map((week) =>
        h.tr.class("grid grid-cols-7").attr("role", "row").children(
          ...week.map((date) =>
            month.cell({ element: h.td.class(options.cellClass ?? cellClass), date }).children(
              month.day({
                element: h.button.class(options.dayClass ?? dayClass),
                date,
              }).children(String(DateTime.getPartUtc(date, "day")))
            )
          )
        )
      )
    )
  )
}
