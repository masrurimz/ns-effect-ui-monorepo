import { DateTime } from "effect";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";
import type { TimeOfDay as TimeOfDayType } from "effect/ui/kit";

import { Button } from "#ui/button";
import { PopoverPopup, PopoverPositioner } from "#ui/popover";

import { DatePanel } from "./date-panel.ts";
import { dueQuickPicks } from "./date-wheels-model.ts";
import type { IsoDate } from "./date-wheels-model.ts";
import { DateWheelsSheet } from "./date-wheels.ts";
import { FormRowFrame } from "./form/form-row.ts";
import {
  commitDueDraft,
  defaultDue,
  draftDateFromText,
  draftTimeFromText,
  todayInZone,
  wallDateUtc,
} from "./picker-due.ts";
import { PickerRowMessage } from "./picker-surface.ts";
import type { PickerRowOptions, PickerSurfaceKind } from "./picker-surface.ts";

export interface PickerDateTimeOptions<Msg> extends PickerRowOptions<Msg> {
  readonly draftDate: DateTime.Utc | null;
  readonly draftTime: TimeOfDayType | null;
  readonly edgeToEdge?: boolean | undefined;
  /** Opens the panel beside this element instead of drawing a field of its own. */
  readonly anchorId?: string | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly label: string;
  readonly locale?: string | undefined;
  readonly minuteStep?: number | undefined;
  readonly onCommit: (value: DateTime.Utc | null) => Msg;
  readonly onDayPicked?: (() => Msg) | undefined;
  readonly onDraftDate: (date: DateTime.Utc | null) => Msg;
  readonly onDraftDateTime: (date: DateTime.Utc, time: TimeOfDayType) => Msg;
  readonly onDraftTime: (time: TimeOfDayType | null) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly open: boolean;
  readonly surface: PickerSurfaceKind;
  readonly timeZone: string;
  readonly value: DateTime.Utc | null;
}

const ignoreSettled = (): undefined => undefined;

const wallTimeText = (value: DateTime.Utc, timeZone: string): string => {
  const zoned = DateTime.setZoneNamedUnsafe(value, timeZone);

  return `${Str.padStart(String(DateTime.getPart(zoned, "hour")), 2, "0")}:${Str.padStart(String(DateTime.getPart(zoned, "minute")), 2, "0")}`;
};

export const PickerDateTime = <Msg>(
  h: Html.H<Msg>,
  options: PickerDateTimeOptions<Msg>
) => {
  const now = DateTime.nowUnsafe();

  const today = todayInZone(options.timeZone, now);

  const todayIso: IsoDate = DateTime.formatIsoDateUtc(today);

  const picks = dueQuickPicks(todayIso);

  const fallback = defaultDue(options.timeZone, now);

  const effectiveDate = options.draftDate ?? fallback.date;

  const effectiveTime = options.draftTime ?? fallback.time;

  const { anchorId } = options;

  const rowMessage = PickerRowMessage(h, {
    error: options.error,
    help: options.help,
    id: options.id,
  });

  const row = options.look === "row";

  const panel = () =>
    DatePanel(h, {
      key: `${options.id ?? "due-date"}-date-panel`,
      onEmit: {
        Cleared: () => options.onCommit(null),
        Committed: ({ day, hour, minute }) => {
          const date = draftDateFromText(day);

          if (date === null) {
            return options.onOpenChange(false);
          }

          const time =
            hour === null || minute === null
              ? effectiveTime
              : draftTimeFromText(
                  `${Str.padStart(String(hour), 2, "0")}:${Str.padStart(String(minute), 2, "0")}`
                );

          return options.onCommit(
            commitDueDraft(date, time ?? effectiveTime, options.timeZone)
          );
        },
      },
      props: {
        kind: "date-time",
        locale: options.locale,
        picks,
        today: todayIso,
        seedDay: DateTime.formatIsoDateUtc(effectiveDate),
        seedTime: String(effectiveTime),
        value:
          options.value === null
            ? null
            : DateTime.formatIsoDateUtc(
                wallDateUtc(
                  DateTime.setZoneNamedUnsafe(options.value, options.timeZone)
                )
              ),
        minuteStep: options.minuteStep,
        clearLabel: "No due date",
      },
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
        collisionAvoidance: { fallbackAxisSide: "end", side: "flip" },
        collisionPadding: 16,
        open: options.open,
        side: "bottom",
        sideOffset: 8,
      },
      view: (popover) =>
        h.div.class("contents").children(
          popover.portal(h.div)?.children(
            PopoverPositioner(h, popover).children(
              PopoverPopup(h, popover, {
                size: "date",
              })
                .attr("aria-label", "Choose due date")
                .children(panel())
            )
          )
        ),
    });
  }

  if (options.surface === "popover") {
    const fieldId = `${options.id ?? "due-date"}-field`;

    const displayText =
      options.value === null
        ? "No due date"
        : `${DateTime.formatIsoDateUtc(
            wallDateUtc(
              DateTime.setZoneNamedUnsafe(options.value, options.timeZone)
            )
          )} ${wallTimeText(options.value, options.timeZone)}`;

    const triggerButton = () =>
      Button(h, {
        onPress: options.onOpenChange(true),
        props: { disabled: row && options.locked === true },
        size: "touch-field",
        variant: "outline",
      })
        .attr("aria-haspopup", "dialog")
        .attr("aria-expanded", options.open ? "true" : "false")
        .attr("aria-label", `${options.label} ${displayText}`)
        .children(displayText);

    return Popover(h, {
      key: `${fieldId}-popover`,
      onEmit: {
        RequestedClose: () => options.onOpenChange(false),
        RequestedOpen: () => options.onOpenChange(true),
        Settled: ignoreSettled,
      },
      props: {
        align: "end",
        anchor: fieldId,
        collisionAvoidance: { fallbackAxisSide: "end", side: "flip" },
        collisionPadding: 16,
        open: options.open,
        side: "bottom",
        sideOffset: 8,
      },
      view: (popover) =>
        h.div
          .id(fieldId)
          .class("flex flex-col")
          .children(
            FormRowFrame(h, {
              label: h.span
                .class("text-sm font-semibold")
                .children(options.label),
              control: popover.trigger({ element: triggerButton() }),
              leading: options.leading,
              message: rowMessage ?? undefined,
              invalid: options.error !== undefined,
              locked: options.locked ?? false,
            }),
            popover.portal(h.div)?.children(
              PopoverPositioner(h, popover).children(
                PopoverPopup(h, popover, {
                  size: "date",
                })
                  .attr("aria-label", "Choose due date")
                  .children(panel())
              )
            )
          ),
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
