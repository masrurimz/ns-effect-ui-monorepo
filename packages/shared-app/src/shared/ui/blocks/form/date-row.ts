import { DateTime } from "effect";
import * as Str from "effect/String";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Calendar, Field, Popover } from "effect/ui/kit";
import { Calendar as CalendarIcon, X } from "lucide";

import { Button } from "#ui/button";
import {
  CalendarGrid,
  CalendarMonthYear,
  CalendarNext,
  CalendarPrevious,
  CalendarRoot,
} from "#ui/calendar";
import { FieldDescription, FieldError, FieldLabel } from "#ui/field";
import { PopoverPopup, PopoverPositioner } from "#ui/popover";

import { clampDate } from "../date-wheels-model.ts";
import type { IsoDate, QuickPick } from "../date-wheels-model.ts";
import { DateWheelsSheet, QuickPicks } from "../date-wheels.ts";
import { LucideIcon } from "../lucide-icon.ts";
import { draftDateFromText, dueDraftForValue } from "../picker-due.ts";
import type { PickerSurfaceKind } from "../picker-surface.ts";
import { FormRowFrame, FormRowLabel, FormRowMessage } from "./form-row.ts";
import type { FormRowSize } from "./form-row.ts";

export interface DateRowOptions<Msg> {
  readonly id: string;
  readonly label: string;
  /** The chosen day as `YYYY-MM-DD`, or `""` when none is chosen. */
  readonly value: string;
  readonly onChange: (value: string) => Msg;
  readonly surface: PickerSurfaceKind;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => Msg;
  /** The calendar month to show, as `YYYY-MM-01`. */
  readonly month: string;
  readonly onMonthChange: (month: string) => Msg;
  /** The sheet's uncommitted pick, as `YYYY-MM-DD`. */
  readonly draft: string | null;
  readonly onDraftChange: (value: string | null) => Msg;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
  /** The quick picks offered with the wheels and above the calendar. */
  readonly picks: readonly QuickPick[];
  readonly optional?: boolean | undefined;
  readonly error?: string | undefined;
  readonly help?: string | undefined;
  readonly locked?: boolean | undefined;
  readonly placeholder?: string | undefined;
  readonly locale?: string | undefined;
  readonly size?: FormRowSize | undefined;
}

const ignoreSettled = (): undefined => undefined;

const isoDate = (date: DateTime.Utc): string =>
  Str.slice(DateTime.toDateUtc(date).toISOString(), 0, 10);

const formatCalendarDate = (value: string, today: DateTime.Utc): string => {
  const date = draftDateFromText(value);

  if (date === null) {
    return value;
  }

  if (isoDate(date) === isoDate(today)) {
    const day = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(DateTime.toDateUtc(date));

    return `Today, ${day}`;
  }

  return Str.replace(
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
      weekday: "short",
      year: "numeric",
    }).format(DateTime.toDateUtc(date)),
    ",",
    ""
  );
};

export const DateRow = <Msg>(h: Html.H<Msg>, options: DateRowOptions<Msg>) => {
  const size = options.size ?? "row";
  const locked = options.locked === true;
  const hasError = options.error !== undefined && options.error !== "";
  const valueDate = draftDateFromText(options.value);

  const draftDate =
    options.draft === null ? null : draftDateFromText(options.draft);

  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  const today = dueDraftForValue(null, timeZone, DateTime.nowUnsafe()).month;
  const todayText = isoDate(today);

  const clampedToday: IsoDate = clampDate(todayText, {
    max: options.max,
    min: options.min,
  });

  const monthDate =
    draftDateFromText(options.month) ??
    valueDate ??
    draftDateFromText(clampedToday) ??
    today;

  const sheetDate: IsoDate =
    (draftDate === null ? undefined : isoDate(draftDate)) ??
    (valueDate === null ? undefined : isoDate(valueDate)) ??
    clampedToday;

  const minDate =
    options.min === undefined ? undefined : draftDateFromText(options.min);

  const maxDate =
    options.max === undefined ? undefined : draftDateFromText(options.max);

  const display =
    options.value === ""
      ? (options.placeholder ?? "Pick a date")
      : formatCalendarDate(options.value, today);

  return Field(h, {
    key: options.id,
    props: {
      id: options.id,
      invalid: hasError,
      described: !hasError && options.help !== undefined && options.help !== "",
    },

    view: (field) => {
      let message: View.Content<Msg> | undefined;

      if (hasError) {
        message =
          FieldError(h, field, { size })?.children(
            FormRowMessage(h, { error: options.error })
          ) ?? undefined;
      } else if (options.help !== undefined && options.help !== "") {
        message = FieldDescription(h, field, { size }).children(
          FormRowMessage(h, { help: options.help })
        );
      }

      const clear =
        options.optional === true && options.value !== "" && !locked
          ? Button(h, {
              onPress: options.onChange(""),
              size: "icon",
              variant: "ghost",
            })
              .attr("aria-label", `Clear ${options.label}`)
              .children(LucideIcon(h, { class: "size-4", icon: X }))
          : undefined;

      const frameFor = (control: View.Content<Msg>) =>
        field.root(
          FormRowFrame(h, {
            control,
            invalid: hasError,
            label: FieldLabel(h, field, { size }).children(
              FormRowLabel(h, {
                label: options.label,
                optional: options.optional,
              })
            ),
            locked,
            message,
            size,
            trailing: clear,
          })
        );

      const triggerContent = () =>
        h.span
          .class("flex min-w-0 flex-1 items-center justify-between gap-2.5")
          .children(
            h.span
              .class(
                options.value === ""
                  ? "min-w-0 truncate font-normal text-muted-foreground"
                  : "min-w-0 truncate"
              )
              .children(display),
            LucideIcon(h, {
              class: "size-4.5 shrink-0 text-muted-foreground",
              icon: CalendarIcon,
            })
          );

      const calendarFor = (picked: {
        readonly onPicked: (value: string) => Msg;
        readonly value: DateTime.Utc | null;
      }) =>
        Calendar(h, {
          key: `${options.id}-calendar`,
          onEmit: {
            Picked: ({ date }) => picked.onPicked(isoDate(date)),
            RequestedMonth: ({ month }) =>
              options.onMonthChange(isoDate(month)),
          },
          props: {
            locale: options.locale,
            max: maxDate ?? undefined,
            min: minDate ?? undefined,
            month: monthDate,
            today,
            value: picked.value,
          },
          view: (calendar) =>
            CalendarRoot(h, calendar, {
              class: "w-74",
              variant: "ghost",
            }).children(
              h.div
                .class("flex min-h-9 flex-wrap items-center gap-1 ps-2")
                .children(
                  CalendarMonthYear(h, calendar, {
                    locale: options.locale,
                    month: monthDate,
                    onMonth: (month) => options.onMonthChange(isoDate(month)),
                  }),
                  h.div
                    .class("ms-auto flex flex-row items-center")
                    .children(
                      CalendarPrevious(h, calendar, { size: "touch" }),
                      CalendarNext(h, calendar, { size: "touch" })
                    )
                ),
              CalendarGrid(h, calendar, { class: "mx-auto" })
            ),
        });

      const triggerButton = (onPress?: Msg) =>
        field
          .control(
            Button(h, {
              onPress,
              props: { disabled: locked },
              size: size === "hero" ? "date-trigger-hero" : "date-trigger",
              variant: "bare",
            }).attr("aria-label", `${options.label} ${display}`)
          )
          .children(triggerContent());

      if (options.surface === "sheet") {
        return frameFor(
          h.div.class("min-w-0").children(
            triggerButton(options.onOpenChange(true))
              .attr("aria-haspopup", "dialog")
              .attr("aria-expanded", options.open ? "true" : "false"),
            DateWheelsSheet(h, {
              clear:
                options.optional === true && !locked
                  ? {
                      label: "Clear",
                      onPress: options.onChange(""),
                    }
                  : undefined,
              draft: {
                date: sheetDate,
                kind: "date",
                onChange: (date) => options.onDraftChange(date),
              },
              id: options.id,
              label: options.label,
              locale: options.locale,
              max: options.max,
              min: options.min,
              onClose: options.onOpenChange(false),
              onDone: options.onChange(sheetDate),
              open: options.open,
              picks: options.picks,
              today: todayText,
            })
          )
        );
      }

      return Popover(h, {
        key: `${options.id}-popover`,
        onEmit: {
          RequestedClose: () => options.onOpenChange(false),
          RequestedOpen: () => options.onOpenChange(true),
          Settled: ignoreSettled,
        },
        props: { align: "start", open: options.open, sideOffset: 8 },
        view: (popover) =>
          frameFor(
            h.div.class("min-w-0").children(
              popover.trigger({ element: triggerButton() }),
              popover.portal(h.div)?.children(
                PopoverPositioner(h, popover).children(
                  PopoverPopup(h, popover, { size: "auto" })
                    .attr("aria-label", `Choose ${options.label}`)
                    .children(
                      h.div.class("flex flex-col gap-2").children(
                        QuickPicks(h, {
                          max: options.max,
                          min: options.min,
                          onPicked: (date) => options.onChange(date),
                          picks: options.picks,
                          size: "sm",
                          value: valueDate === null ? null : isoDate(valueDate),
                        }),
                        calendarFor({
                          onPicked: options.onChange,
                          value: valueDate,
                        })
                      )
                    )
                )
              )
            )
          ),
      });
    },
  });
};
