import type { DateTime } from "effect";
import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { DatePicker } from "effect/ui/kit";

import { CalendarGrid, CalendarHeader, CalendarRoot } from "./calendar.ts";
import { cn } from "./cn.ts";
import { DateFieldInput } from "./date-field.ts";
import type { DateFieldSize } from "./date-field.ts";

export type DatePickerParts = Component.Headless.Parts<typeof DatePicker>;

export const DatePickerControl = <Msg>(
  h: Html.H<Msg>,
  options: { readonly class?: string | undefined } = {}
) => h.div.class(cn("relative inline-flex w-44 items-center", options.class));

export const DatePickerInput = <Msg>(
  h: Html.H<Msg>,
  datePicker: DatePickerParts,
  options: {
    readonly size?: DateFieldSize | undefined;
    readonly class?: string | undefined;
    readonly element?: Html.H<Msg>["input"] | undefined;
  } = {}
) =>
  DateFieldInput(h, datePicker, {
    ...options,
    class: cn("w-full pe-9", options.class),
  });

export const DatePickerTrigger = <Msg>(
  h: Html.H<Msg>,
  datePicker: DatePickerParts,
  options: { readonly class?: string | undefined } = {}
) =>
  datePicker
    .trigger(
      h.button.class(
        cn(
          "text-muted-foreground absolute end-1 inline-grid size-6.5 place-items-center rounded-sm " +
            "hover:bg-accent hover:text-foreground transition-colors duration-150 " +
            "data-[popup-open]:bg-accent data-[popup-open]:text-foreground " +
            "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[disabled]:hover:bg-transparent " +
            "[&_svg]:size-4",
          options.class
        )
      )
    )
    .children(
      h
        .el("svg")
        .attrs({
          "aria-hidden": "true",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "2",
          viewBox: "0 0 24 24",
        })
        .children(
          h
            .el("path")
            .attr(
              "d",
              "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"
            )
        )
    );

export const DatePickerPopup = <Msg>(
  h: Html.H<Msg>,
  datePicker: DatePickerParts,
  options: { readonly class?: string | undefined } = {}
) =>
  datePicker
    .popup(
      h.div.class(
        cn(
          "bg-popover shadow-float flex origin-[var(--transform-origin)] gap-3 rounded-lg border p-3 outline-none " +
            "transition-[opacity,scale] duration-150 starting:scale-95 starting:opacity-0",
          options.class
        )
      )
    )
    .forward((popup) =>
      datePicker
        .positioner(
          h.div.class(
            "z-50 overflow-visible border-0 bg-transparent p-0 shadow-none"
          )
        )
        .children(popup)
    );

export const DatePickerCalendar = <Msg>(
  h: Html.H<Msg>,
  datePicker: DatePickerParts,
  options: {
    readonly unavailable?: ((date: DateTime.Utc) => boolean) | undefined;
    readonly class?: string | undefined;
  } = {}
) =>
  CalendarRoot(h, datePicker, {
    class: options.class,
    variant: "ghost",
  }).children(
    CalendarHeader(h, datePicker),
    CalendarGrid(h, datePicker, { unavailable: options.unavailable })
  );
