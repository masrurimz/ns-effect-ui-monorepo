import { DateTime } from "effect";
import type { Html } from "effect/ui/html";
import { Calendar, DatePicker, Popover, TimeField } from "effect/ui/kit";
import type { TimeOfDay as TimeOfDayType } from "effect/ui/kit";

import { Button } from "#ui/button";
import {
  CalendarGrid,
  CalendarMonthYear,
  CalendarNext,
  CalendarPrevious,
  CalendarRoot,
} from "#ui/calendar";
import type { CalendarParts } from "#ui/calendar";
import {
  DatePickerControl,
  DatePickerInput,
  DatePickerPopup,
  DatePickerTrigger,
} from "#ui/date-picker";
import { PopoverPopup, PopoverPositioner } from "#ui/popover";
import { TimeFieldInput } from "#ui/time-field";
import type { TimeFieldParts } from "#ui/time-field";

import { dueQuickPicks } from "./date-wheels-model.ts";
import type { IsoDate } from "./date-wheels-model.ts";
import { DateWheelsSheet, QuickPicks } from "./date-wheels.ts";
import { FormRowFrame } from "./form/form-row.ts";
import {
  commitDueDraft,
  defaultDue,
  draftDateFromText,
  draftTimeFromText,
  wallDateUtc,
} from "./picker-due.ts";
import { PickerRowMessage, pickerRowMessageId } from "./picker-surface.ts";
import type { PickerRowOptions, PickerSurfaceKind } from "./picker-surface.ts";

export interface PickerDateTimeOptions<Msg> extends PickerRowOptions<Msg> {
  readonly draftDate: DateTime.Utc | null;
  readonly draftMonth: DateTime.Utc;
  readonly draftTime: TimeOfDayType | null;
  readonly edgeToEdge?: boolean | undefined;
  /** Opens the panel beside this element instead of drawing a field of its own. */
  readonly anchorId?: string | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly label: string;
  readonly locale?: string | undefined;
  readonly onCommit: (value: DateTime.Utc | null) => Msg;
  readonly onDayPicked?: (() => Msg) | undefined;
  readonly onDraftDate: (date: DateTime.Utc | null) => Msg;
  readonly onDraftDateTime: (date: DateTime.Utc, time: TimeOfDayType) => Msg;
  readonly onDraftMonth: (month: DateTime.Utc) => Msg;
  readonly onDraftTime: (time: TimeOfDayType | null) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly open: boolean;
  readonly surface: PickerSurfaceKind;
  readonly timeZone: string;
  readonly value: DateTime.Utc | null;
}

const ignoreSettled = (): undefined => undefined;

export const PickerDateTime = <Msg>(
  h: Html.H<Msg>,
  options: PickerDateTimeOptions<Msg>
) => {
  const now = DateTime.nowUnsafe();

  const today = wallDateUtc(DateTime.setZoneNamedUnsafe(now, options.timeZone));

  const todayIso: IsoDate = DateTime.formatIsoDateUtc(today);

  const picks = dueQuickPicks(todayIso);

  const fallback = defaultDue(options.timeZone, now);

  const effectiveDate = options.draftDate ?? fallback.date;

  const effectiveTime = options.draftTime ?? fallback.time;

  const popoverFooter = h.div
    .class("mt-1 flex flex-row items-center justify-end gap-2")
    .children(
      ...(options.value === null
        ? []
        : [
            Button(h, {
              onPress: options.onCommit(null),
              size: "touch",
              variant: "ghost",
            })
              .attr("aria-label", `${options.label} Clear`)
              .children("Clear date"),
          ]),
      Button(h, {
        onPress: options.onOpenChange(false),
        size: "touch",
        variant: "secondary",
      })
        .attr("aria-label", `${options.label} Cancel`)
        .children("Cancel"),
      Button(h, {
        onPress: options.onCommit(
          commitDueDraft(effectiveDate, effectiveTime, options.timeZone)
        ),
        size: "touch",
        variant: "default",
      })
        .attr("aria-label", `${options.label} Done`)
        .children("Done")
    );

  const calendarFor = (parts: CalendarParts) =>
    CalendarRoot(h, parts, {
      class: "w-full",
      variant: "ghost",
    }).children(
      h.div.class("flex min-h-9 flex-wrap items-center gap-1 ps-2").children(
        CalendarMonthYear(h, parts, {
          month: options.draftMonth,
          locale: options.locale,
          onMonth: (month) => options.onDraftMonth(month),
        }),
        h.div
          .class("ms-auto flex flex-row items-center")
          .children(
            CalendarPrevious(h, parts, { size: "sm" }),
            CalendarNext(h, parts, { size: "sm" })
          )
      ),
      CalendarGrid(h, parts, { class: "mx-auto" })
    );

  const timeRow = (timeParts: TimeFieldParts) =>
    h.div.class("flex flex-col gap-1.5").children(
      h.label
        .attr("for", `${options.id ?? "due-date"}-time`)
        .class("text-sm leading-snug font-semibold text-foreground")
        .children("Due time"),
      TimeFieldInput(h, timeParts, { size: "touch" })
        .id(`${options.id ?? "due-date"}-time`)
        .on("input", ({ value }) => {
          const time = draftTimeFromText(value);

          return time === null ? undefined : options.onDraftTime(time);
        })
    );

  const panel = (calendarParts: CalendarParts, timeParts: TimeFieldParts) =>
    h.div.class("flex flex-col gap-4").children(
      QuickPicks(h, {
        picks,
        value: DateTime.formatIsoDateUtc(effectiveDate),
        onPicked: (date) => options.onDraftDate(draftDateFromText(date)),
        size: "sm",
      }),
      calendarFor(calendarParts),
      timeRow(timeParts),
      popoverFooter
    );

  const withTimeField = (calendarParts: CalendarParts) =>
    TimeField(h, {
      onEmit: {
        Committed: ({ time }) => options.onDraftTime(time),
      },
      props: {
        locale: options.locale,
        value: effectiveTime,
      },
      view: (timeParts) => panel(calendarParts, timeParts),
    });

  const { anchorId } = options;

  const duePlaceholder = options.value === null ? "No due date" : undefined;

  const row = options.look === "row";

  const messageId = pickerRowMessageId(options.id);

  const rowMessage = PickerRowMessage(h, {
    error: options.error,
    help: options.help,
    id: options.id,
  });

  const nestedPanel = Calendar(h, {
    onEmit: {
      Picked: ({ date }) => options.onDraftDate(date),
      RequestedMonth: ({ month }) => options.onDraftMonth(month),
    },
    props: {
      locale: options.locale,
      month: options.draftMonth,
      today,
      value: options.draftDate,
      disabled: row && options.locked === true ? true : undefined,
    },
    view: (calendarParts) => withTimeField(calendarParts),
  });

  if (options.surface === "popover" && anchorId !== undefined) {
    return Popover(h, {
      key: `${anchorId}-popover`,
      onEmit: {
        RequestedClose: () => options.onOpenChange(false),
        RequestedOpen: () => options.onOpenChange(true),
        Settled: ignoreSettled,
      },
      props: {
        align: "end",
        anchor: anchorId,
        open: options.open,
        sideOffset: 8,
      },
      view: (popover) =>
        h.div
          .class("contents")
          .children(
            popover
              .portal(h.div)
              ?.children(
                PopoverPositioner(h, popover).children(
                  PopoverPopup(h, popover, { size: "calendar" })
                    .attr("aria-label", "Choose due date")
                    .children(nestedPanel)
                )
              )
          ),
    });
  }

  if (options.surface === "popover") {
    const fieldId = `${options.id ?? "due-date"}-field`;
    const inputId = `${fieldId}-input`;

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
        align: "start",
        anchor: fieldId,
        collisionAvoidance: { fallbackAxisSide: "end", side: "flip" },
        collisionPadding: 16,
        locale: options.locale,
        month: options.draftMonth,
        open: options.open,
        side: "inline-end",
        sideOffset: 6,
        today,
        topLayer: true,
        value: options.draftDate,
        disabled: row && options.locked === true ? true : undefined,
      },
      view: (datePicker) => {
        const control = DatePickerControl(h, { class: "w-full" }).children(
          DatePickerInput(h, datePicker, { size: row ? "row" : "touch" })
            .id(inputId)
            .attr(
              "aria-describedby",
              row && (options.error !== undefined || options.help !== undefined)
                ? messageId
                : undefined
            )
            .attr(
              "aria-invalid",
              row && options.error !== undefined ? "true" : undefined
            )
            .attr("placeholder", duePlaceholder ?? datePicker.pattern)
            .on("focus", options.onOpenChange(true))
            .on("input", ({ value }) => {
              const date = draftDateFromText(value);

              return date === null ? undefined : options.onDraftDate(date);
            }),
          DatePickerTrigger(h, datePicker, {
            class: "end-1.5 size-7",
          }).attr("aria-label", `${options.label} calendar`),
          DatePickerPopup(h, datePicker, { class: "flex-col" })
            .attr("aria-label", "Choose due date")
            .children(withTimeField(datePicker))
        );

        const label = h.label
          .attr("for", inputId)
          .class(
            row
              ? "text-rowlabel text-muted-foreground group-has-[:focus-visible]/row:text-brand"
              : "mb-1.5 text-sm leading-snug font-semibold text-foreground"
          )
          .children(options.label);

        const header = row
          ? FormRowFrame(h, {
              label,
              control,
              leading: options.leading,
              message: rowMessage ?? undefined,
              invalid: options.error !== undefined,
              locked: options.locked ?? false,
            })
          : label;

        return h.div
          .id(fieldId)
          .class("flex flex-col")
          .children(header, row ? null : control);
      },
    });
  }

  return DateWheelsSheet(h, {
    id: options.id ?? "due-date",
    label: options.label,
    open: options.open,
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    today: todayIso,
    locale: options.locale,
    picks,
    draft: {
      kind: "near",
      date: DateTime.formatIsoDateUtc(effectiveDate),
      time: String(effectiveTime),
      onChange: (date, time) => {
        const pickedDate = draftDateFromText(date);

        const pickedTime = draftTimeFromText(time);

        return pickedDate !== null && pickedTime !== null
          ? options.onDraftDateTime(pickedDate, pickedTime)
          : options.onDraftDate(pickedDate);
      },
    },
    clear:
      options.value === null
        ? undefined
        : {
            label: "No due date",
            onPress: options.onCommit(null),
          },
    onDone: options.onCommit(
      commitDueDraft(effectiveDate, effectiveTime, options.timeZone)
    ),
    onClose: options.onOpenChange(false),
  });
};
