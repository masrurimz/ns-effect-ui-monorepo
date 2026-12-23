import { DateTime } from "effect";
import type { Html } from "effect/ui/html";
import {
  Calendar,
  DateField,
  DatePicker,
  TimeField,
  TimeOfDay,
  timeOfDayParts,
} from "effect/ui/kit";
import type { TimeOfDay as TimeOfDayType } from "effect/ui/kit";
import { ChevronDown, X } from "lucide";

import {
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarRoot,
  DateFieldInput,
  DatePickerControl,
  DatePickerInput,
  DatePickerPopup,
  DatePickerTrigger,
  TimeFieldInput,
} from "./effectcn/index.ts";
import type {
  CalendarParts,
  DateFieldParts,
  DatePickerParts,
  TimeFieldParts,
} from "./effectcn/index.ts";
import { LucideIcon } from "./lucide-icon.ts";
import { sheetDialogClass } from "./picker-surface.ts";
import type { PickerSurfaceKind } from "./picker-surface.ts";

export interface DueDraft {
  readonly date: DateTime.Utc | null;
  readonly month: DateTime.Utc;
  readonly time: TimeOfDayType | null;
}

const defaultDueTime: TimeOfDayType = TimeOfDay.make("09:00");

const pad2 = (value: number): string => String(value).padStart(2, "0");

const wallDateUtc = (zoned: DateTime.Zoned): DateTime.Utc =>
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
      text.trim()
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
    text.trim()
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

export const commitDueDraft = (
  draftDate: DateTime.Utc | null,
  draftTime: TimeOfDayType | null,
  timeZone: string
): DateTime.Utc | null => {
  if (draftDate === null) {
    return null;
  }

  const { hour, minute, second } = timeOfDayParts(draftTime ?? defaultDueTime);
  const wall = `${DateTime.formatIsoDateUtc(draftDate)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;

  const zoned = DateTime.makeZonedUnsafe(wall, {
    adjustForTimeZone: true,
    timeZone,
  });

  return DateTime.makeUnsafe(zoned.epochMilliseconds);
};

const yearInZone = (date: Date, timeZone: string, locale?: string): string =>
  new Intl.DateTimeFormat(locale, { timeZone, year: "numeric" })
    .formatToParts(date)
    .find((part) => part.type === "year")?.value ?? "";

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

export const dueRowText = (
  dueAt: DateTime.Utc | null | undefined,
  timeZone: string,
  locale?: string,
  now?: DateTime.Utc
): string | null =>
  dueAt === null || dueAt === undefined
    ? null
    : `Due ${formatDueAt(dueAt, timeZone, locale, now)}`;

export const DueRowSpan = <Msg>(
  h: Html.H<Msg>,
  dueAt: DateTime.Utc | null | undefined,
  timeZone: string,
  locale?: string,
  options?: { readonly trailing?: boolean | undefined }
) => {
  const text =
    dueAt === null || dueAt === undefined
      ? null
      : formatDueAt(dueAt, timeZone, locale);

  return text === null
    ? null
    : h.span
        .class(
          options?.trailing === true
            ? "shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums"
            : "min-w-0 shrink-0 whitespace-nowrap text-xs text-muted-foreground"
        )
        .children(h.span.class("sr-only").children("Due "), text);
};

export interface PickerDateTimeOptions<Msg> {
  readonly draftDate: DateTime.Utc | null;
  readonly draftMonth: DateTime.Utc;
  readonly draftTime: TimeOfDayType | null;
  readonly edgeToEdge?: boolean | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly keyboardHeight?: number | undefined;
  readonly label: string;
  readonly locale?: string | undefined;
  readonly onCommit: (value: DateTime.Utc | null) => Msg;
  readonly onDayPicked?: (() => Msg) | undefined;
  readonly onDraftDate: (date: DateTime.Utc | null) => Msg;
  readonly onDraftMonth: (month: DateTime.Utc) => Msg;
  readonly onDraftTime: (time: TimeOfDayType | null) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly open: boolean;
  readonly surface: PickerSurfaceKind;
  readonly timeZone: string;
  readonly today: DateTime.Utc;
  readonly value: DateTime.Utc | null;
}

const tallDayClass =
  "inline-grid h-11 min-h-11 w-10 place-items-center rounded-sm p-0 text-[13px] text-foreground tabular-nums " +
  "transition-colors duration-150 hover:bg-accent focus-visible:relative focus-visible:outline-offset-1 " +
  "not-data-[selected]:data-[today]:bg-accent data-[today]:font-semibold " +
  "not-data-[selected]:data-[outside-month]:text-muted-foreground not-data-[selected]:data-[outside-month]:opacity-55 " +
  "data-[selected]:bg-brand data-[selected]:text-brand-foreground data-[selected]:hover:bg-brand " +
  "data-[unavailable]:cursor-not-allowed data-[unavailable]:text-muted-foreground data-[unavailable]:line-through " +
  "data-[unavailable]:hover:bg-transparent " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground data-[disabled]:opacity-35! " +
  "data-[disabled]:hover:bg-transparent";

export const PickerDateTime = <Msg>(
  h: Html.H<Msg>,
  options: PickerDateTimeOptions<Msg>
) => {
  const tall = options.surface === "sheet";

  const navClass = tall ? "size-11 h-11 w-11" : undefined;

  const footer = h.div
    .class("mt-1 flex flex-row items-center justify-end gap-2")
    .children(
      ...(options.value === null
        ? []
        : [
            h.button
              .attr("type", "button")
              .attr("aria-label", `${options.label} Clear`)
              .class(
                "flex h-11 items-center justify-center rounded-xl px-4 text-xs font-semibold text-destructive"
              )
              .on("click", options.onCommit(null))
              .children("Clear date"),
          ]),
      h.button
        .attr("type", "button")
        .attr("aria-label", `${options.label} Cancel`)
        .class(
          "flex h-11 items-center justify-center rounded-xl bg-secondary px-4 text-xs font-semibold text-secondary-foreground"
        )
        .on("click", options.onOpenChange(false))
        .children("Cancel"),
      h.button
        .attr("type", "button")
        .attr("aria-label", `${options.label} Done`)
        .class(
          "flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
        )
        .on(
          "click",
          options.onCommit(
            commitDueDraft(
              options.draftDate,
              options.draftTime,
              options.timeZone
            )
          )
        )
        .children("Done")
    );

  const calendarFor = (parts: CalendarParts) =>
    CalendarRoot(h, parts, {
      class: tall ? "w-full" : undefined,
      variant: "ghost",
    }).children(
      h.div
        .class("flex min-h-7 items-center gap-1")
        .children(
          CalendarPrevious(h, parts, { class: navClass }),
          CalendarHeading(h, parts),
          CalendarNext(h, parts, { class: navClass })
        ),
      CalendarGrid(h, parts, {
        class: tall ? "mx-auto" : undefined,
        dayClass: tall ? tallDayClass : undefined,
      })
    );

  const timeRow = (timeParts: TimeFieldParts) =>
    h.div.class("flex flex-col gap-1.5").children(
      h.label
        .class("text-[13px] font-semibold text-muted-foreground")
        .children("Due time"),
      TimeFieldInput(h, timeParts, {
        class: tall ? "h-11 w-full" : "w-full",
      })
        .attr("aria-label", "Due time")
        .on("input", ({ value }) => {
          const time = draftTimeFromText(value);

          return time === null ? undefined : options.onDraftTime(time);
        })
    );

  const dateRow = (dateParts: DateFieldParts | DatePickerParts) =>
    h.div.class("flex flex-col gap-1.5").children(
      DateFieldInput(h, dateParts, {
        class: tall ? "h-11 w-full" : "w-full",
      })
        .attr("aria-label", `${options.label} text`)
        .on("input", ({ value }) => {
          const date = draftDateFromText(value);

          return date === null ? undefined : options.onDraftDate(date);
        })
    );

  const panel = (
    calendarParts: CalendarParts,
    timeParts: TimeFieldParts,
    dateParts: DateFieldParts | DatePickerParts | undefined
  ) =>
    h.div
      .class("flex flex-col gap-3")
      .children(
        ...(dateParts === undefined ? [] : [dateRow(dateParts)]),
        calendarFor(calendarParts),
        timeRow(timeParts),
        footer
      );

  const withTimeField = (
    calendarParts: CalendarParts,
    dateParts?: DateFieldParts | DatePickerParts
  ) =>
    TimeField(h, {
      onEmit: {
        Committed: ({ time }) => options.onDraftTime(time),
      },
      props: { locale: options.locale, value: options.draftTime },
      view: (timeParts) => panel(calendarParts, timeParts, dateParts),
    });

  const triggerText =
    options.value === null
      ? "No due date"
      : formatDueAt(options.value, options.timeZone, options.locale);

  const plainTrigger = h.button
    .attr("type", "button")
    .attr("aria-label", options.label)
    .class(
      "border-input bg-background inline-flex h-11 w-full items-center justify-between gap-2 rounded-md border px-3 text-start text-sm text-foreground shadow-sm"
    )
    .on("click", options.onOpenChange(true))
    .children(
      h.span.children(triggerText),
      LucideIcon(h, ChevronDown, "text-muted-foreground size-4 shrink-0")
    );

  const labelledTrigger =
    options.id === undefined ? plainTrigger : plainTrigger.id(options.id);

  if (options.surface === "popover") {
    const fieldId = `${options.id ?? "due-date"}-field`;

    return DatePicker(h, {
      onEmit: {
        Picked: ({ date }) => options.onDraftDate(date),
        RequestedClose: ({ reason }) =>
          reason === "day-press"
            ? (options.onDayPicked?.() ?? options.onOpenChange(false))
            : options.onOpenChange(false),
        RequestedMonth: ({ month }) => options.onDraftMonth(month),
        RequestedOpen: () => options.onOpenChange(true),
      },
      props: {
        anchor: fieldId,
        collisionAvoidance: { fallbackAxisSide: "none" },
        locale: options.locale,
        month: options.draftMonth,
        open: options.open,
        sideOffset: 6,
        today: options.today,
        topLayer: true,
        value: options.draftDate,
      },
      view: (datePicker) =>
        h.div
          .id(fieldId)
          .class("flex flex-col")
          .children(
            h.label
              .attr("for", "due-date-input")
              .class(
                "mb-1.5 cursor-default text-[13px] leading-snug font-medium"
              )
              .children(options.label),
            DatePickerControl(h, { class: "w-full" }).children(
              DatePickerInput(h, datePicker, { class: "h-11 w-full" })
                .attr("aria-label", `${options.label} text`)
                .id("due-date-input")
                .on("focus", options.onOpenChange(true))
                .on("input", ({ value }) => {
                  const date = draftDateFromText(value);

                  return date === null ? undefined : options.onDraftDate(date);
                }),
              DatePickerTrigger(h, datePicker, {
                class: "size-11 h-11 w-11",
              }).attr("aria-label", options.label),
              DatePickerPopup(h, datePicker, { class: "flex-col" })
                .attr("aria-label", "Choose due date")
                .children(withTimeField(datePicker))
            )
          ),
    });
  }

  const nestedPanel = DateField(h, {
    onEmit: {
      Committed: ({ date }) => options.onDraftDate(date),
    },
    props: { locale: options.locale, value: options.draftDate },
    view: (dateParts) =>
      Calendar(h, {
        onEmit: {
          Picked: ({ date }) => options.onDraftDate(date),
          RequestedMonth: ({ month }) => options.onDraftMonth(month),
        },
        props: {
          locale: options.locale,
          month: options.draftMonth,
          today: options.today,
          value: options.draftDate,
        },
        view: (calendarParts) => withTimeField(calendarParts, dateParts),
      }),
  });

  const sheet = h.dialog
    .attr("data-presentation", "sheet")
    .attr("data-corner-radius", "28")
    .modal(options.open)
    .class(sheetDialogClass(options.edgeToEdge === true))
    .style(
      options.edgeToEdge === true
        ? {
            marginBottom: `-${16 + (options.insetBottom ?? 0)}px`,
            marginLeft: "-16px",
            marginRight: "-16px",
            paddingBottom: `${32 + (options.insetBottom ?? 0) + (options.keyboardHeight ?? 0)}px`,
          }
        : {
            paddingBottom: `${16 + (options.keyboardHeight ?? 0)}px`,
          }
    )
    .on("cancel", options.onOpenChange(false))
    .children(
      h.div.class("mx-auto w-full max-w-[640px]").children(
        h.div
          .class("flex justify-center")
          .children(
            h.span
              .class("bg-border h-1 w-8 shrink-0 rounded-full")
              .attr("aria-hidden", "true")
          ),
        h.div.class("flex h-12 flex-row items-center justify-between").children(
          h.h2.class("text-base font-semibold").children(options.label),
          h.button
            .attr("type", "button")
            .attr("aria-label", "Close")
            .class(
              "flex size-11 items-center justify-center text-muted-foreground"
            )
            .on("click", options.onOpenChange(false))
            .children(LucideIcon(h, X, "text-muted-foreground size-4 shrink-0"))
        ),
        nestedPanel
      )
    );

  return h.div
    .class("flex flex-col")
    .children(
      h.label
        .class("mb-1.5 cursor-default text-[13px] leading-snug font-medium")
        .children(options.label),
      labelledTrigger,
      sheet
    );
};
