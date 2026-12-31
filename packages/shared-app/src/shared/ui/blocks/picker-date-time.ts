import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Calendar, DatePicker, Popover, TimeField } from "effect/ui/kit";
import type { TimeOfDay as TimeOfDayType } from "effect/ui/kit";

import { Button } from "#ui/button";
import {
  CalendarGrid,
  CalendarHeading,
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

import { FormRowFrame } from "./form/form-row.ts";
import {
  commitDueDraft,
  defaultDueTime,
  draftDateFromText,
  draftTimeFromText,
  dueShortcuts,
  formatDueAt,
  wallDateUtc,
} from "./picker-due.ts";
import {
  PickerFieldTrigger,
  PickerRowLabel,
  PickerRowMessage,
  PickerRowTrigger,
  SheetConfirmButton,
  SheetDialog,
  SheetHeader,
  pickerRowMessageId,
} from "./picker-surface.ts";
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
  readonly value: DateTime.Utc | null;
}

const tallDayClass =
  "inline-grid h-11 min-h-11 w-11 max-w-full place-items-center rounded-full p-0 text-sm text-foreground tabular-nums " +
  "transition-colors duration-fast hover:bg-accent focus-visible:relative focus-visible:outline-offset-1 " +
  "not-data-[selected]:data-[today]:font-semibold not-data-[selected]:data-[today]:border not-data-[selected]:data-[today]:border-foreground " +
  "not-data-[selected]:data-[outside-month]:text-muted-foreground not-data-[selected]:data-[outside-month]:opacity-55 " +
  "data-[selected]:bg-brand data-[selected]:text-brand-foreground data-[selected]:hover:bg-brand " +
  "data-[unavailable]:cursor-not-allowed data-[unavailable]:text-muted-foreground data-[unavailable]:line-through " +
  "data-[unavailable]:hover:bg-transparent " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground data-[disabled]:opacity-35! " +
  "data-[disabled]:hover:bg-transparent";

const ignoreSettled = (): undefined => undefined;

const pickerRemoveRow = <Msg>(
  h: Html.H<Msg>,
  options: PickerDateTimeOptions<Msg>
) =>
  options.value === null
    ? null
    : Button(h, {
        class: "min-h-12",
        onPress: options.onCommit(null),
        size: "touch-option",
        variant: "option-destructive",
      })
        .attr("aria-label", `${options.label} Clear`)
        .children(`Remove ${Str.toLowerCase(options.label)}`);

const pickerFooter = <Msg>(
  h: Html.H<Msg>,
  options: PickerDateTimeOptions<Msg>
) =>
  h.div.class("mt-1 flex flex-row items-center justify-end gap-2").children(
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
        commitDueDraft(options.draftDate, options.draftTime, options.timeZone)
      ),
      size: "touch",
      variant: "default",
    })
      .attr("aria-label", `${options.label} Done`)
      .children("Done")
  );

export const PickerDateTime = <Msg>(
  h: Html.H<Msg>,
  options: PickerDateTimeOptions<Msg>
) => {
  const tall = options.surface === "sheet";

  const now = DateTime.nowUnsafe();

  const today = wallDateUtc(DateTime.setZoneNamedUnsafe(now, options.timeZone));

  const shortcutsRow = h.div.class("flex flex-row flex-wrap gap-2").children(
    Arr.map(dueShortcuts(now, options.timeZone), (shortcut) => {
      const selected =
        options.draftDate !== null &&
        options.draftDate.epochMilliseconds === shortcut.date.epochMilliseconds;

      return Button(h, {
        onPress: options.onDraftDate(shortcut.date),
        size: tall ? "pill" : "pill-sm",
        variant: "secondary",
      })
        .attr("aria-pressed", selected ? "true" : "false")
        .children(shortcut.label);
    })
  );

  const removeDateRow = pickerRemoveRow(h, options);

  const footer = pickerFooter(h, options);

  const calendarFor = (parts: CalendarParts) =>
    CalendarRoot(h, parts, {
      class: "w-full",
      variant: "ghost",
    }).children(
      h.div.class("flex min-h-9 flex-wrap items-center gap-1 ps-2").children(
        CalendarHeading(h, parts, { variant: "start" }),
        h.div.class("ms-auto flex flex-row items-center").children(
          CalendarPrevious(h, parts, {
            size: tall ? "touch" : "sm",
          }),
          CalendarNext(h, parts, { size: tall ? "touch" : "sm" })
        )
      ),
      CalendarGrid(h, parts, {
        class: "mx-auto",
        dayClass: tall ? tallDayClass : undefined,
      })
    );

  const timeRow = (timeParts: TimeFieldParts) =>
    tall
      ? h.div
          .class("grid w-full grid-cols-label-value items-center px-4")
          .children(
            h.label
              .attr("for", `${options.id ?? "due-date"}-time`)
              .class("col-start-1 row-start-1 text-base text-foreground")
              .children("Due time"),
            TimeFieldInput(h, timeParts, {
              class: "col-start-2 row-start-1",
              size: "pill",
            })
              .id(`${options.id ?? "due-date"}-time`)
              .on("input", ({ value }) => {
                const time = draftTimeFromText(value);

                return time === null ? undefined : options.onDraftTime(time);
              })
          )
      : h.div.class("flex flex-col gap-1.5").children(
          h.label
            .attr("for", `${options.id ?? "due-date"}-time`)
            .class("text-sm leading-snug font-semibold text-foreground")
            .children("Due time"),
          TimeFieldInput(h, timeParts, {
            size: "touch",
          })
            .id(`${options.id ?? "due-date"}-time`)
            .on("input", ({ value }) => {
              const time = draftTimeFromText(value);

              return time === null ? undefined : options.onDraftTime(time);
            })
        );

  const panel = (calendarParts: CalendarParts, timeParts: TimeFieldParts) => {
    if (tall) {
      return h.div
        .class("flex flex-col gap-4")
        .children(
          shortcutsRow,
          calendarFor(calendarParts),
          timeRow(timeParts),
          ...(removeDateRow === null ? [] : [removeDateRow])
        );
    }

    return h.div
      .class("flex flex-col gap-4")
      .children(
        shortcutsRow,
        calendarFor(calendarParts),
        timeRow(timeParts),
        footer
      );
  };

  const withTimeField = (calendarParts: CalendarParts) =>
    TimeField(h, {
      onEmit: {
        Committed: ({ time }) => options.onDraftTime(time),
      },
      props: {
        locale: options.locale,
        value: tall ? (options.draftTime ?? defaultDueTime) : options.draftTime,
      },
      view: (timeParts) => panel(calendarParts, timeParts),
    });

  const { anchorId } = options;

  const duePlaceholder = options.value === null ? "No due date" : undefined;

  const triggerText =
    options.value === null
      ? ""
      : formatDueAt(options.value, options.timeZone, options.locale);

  const labelledTrigger = PickerFieldTrigger(h, {
    id: options.id,
    label: options.label,
    onOpen: options.onOpenChange(true),
    placeholder: duePlaceholder,
    text: triggerText,
  });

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

  const sheet = SheetDialog(h, {
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    keyboardHeight: options.keyboardHeight,
    label: options.label,
    onCancel: options.onOpenChange(false),
    onSwipeClose: options.onOpenChange(false),
    open: options.open,
  }).children(
    h.div.class("mx-auto w-full max-w-160").children(
      SheetHeader(h, {
        label: options.label,
        onClose: options.onOpenChange(false),
        trailing: SheetConfirmButton(h, {
          label: `${options.label} Done`,
          onClick: options.onCommit(
            commitDueDraft(
              options.draftDate,
              options.draftTime,
              options.timeZone
            )
          ),
        }),
      }),
      nestedPanel
    )
  );

  const rendered = h.div.class("flex flex-col").children(
    row
      ? FormRowFrame(h, {
          label: PickerRowLabel(h, {
            htmlFor: options.id,
            label: options.label,
            optional: options.optional ?? false,
          }),
          control: PickerRowTrigger(h, {
            describedBy:
              options.error === undefined && options.help === undefined
                ? undefined
                : messageId,
            disabled: options.locked ?? false,
            id: options.id,
            invalid: options.error !== undefined,
            label: options.label,
            onOpen: options.onOpenChange(true),
            placeholder: duePlaceholder,
            text: triggerText,
          }),
          leading: options.leading,
          message: rowMessage ?? undefined,
          invalid: options.error !== undefined,
          locked: options.locked ?? false,
        })
      : h.label
          .class("mb-1.5 text-sm leading-snug font-semibold text-foreground")
          .children(options.label),
    row ? null : labelledTrigger,
    sheet
  );

  return anchorId === undefined ? rendered : sheet;
};
