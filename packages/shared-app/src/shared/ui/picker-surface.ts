import { Predicate } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Swipe } from "effect/ui/kit";
import { Check, ChevronDown, X } from "lucide";

import { FIELD_CLASS } from "./form-field.ts";
import { LucideIcon } from "./lucide-icon.ts";

export type PickerSurfaceKind = "popover" | "sheet";

export interface PickerCompactInput {
  readonly host: "device" | "web";
  readonly pointer: "coarse" | "fine";
  readonly width: number;
}

export const isCompact = (input: PickerCompactInput): boolean =>
  input.host === "device" || input.width < 768 || input.pointer === "coarse";

export const pickerSurface = (input: PickerCompactInput): PickerSurfaceKind =>
  isCompact(input) ? "sheet" : "popover";

export const sheetDialogClass = (edgeToEdge: boolean): string =>
  edgeToEdge
    ? "ep-sheet rounded-t-[28px] bg-card px-4 pt-2 text-card-foreground shadow-sm"
    : "ep-sheet mx-auto w-[min(640px,calc(100%-1rem))] max-w-[640px] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-[32px] bg-card px-3 pt-2 pb-5 text-card-foreground shadow-sm";

export interface SheetDialogOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly insetBottom?: number | undefined;
  readonly keyboardHeight?: number | undefined;
  readonly onCancel: Msg;
  readonly onSwipeClose?: Msg | undefined;
  readonly open: boolean;
}

export const sheetSwipeCloseMessage = <Msg>(
  event: Swipe.Event,
  onClose: Msg
): Msg | typeof Component.noop =>
  Predicate.isTagged(event, "Dismissed") && event.direction === "down"
    ? onClose
    : Component.noop;

export const SheetDialog = <Msg>(
  h: Html.H<Msg>,
  options: SheetDialogOptions<Msg>
) => {
  const dialog = h.dialog
    .attr("data-presentation", "sheet")
    .attr("data-corner-radius", options.edgeToEdge === true ? "28" : "32")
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
            paddingBottom: `${20 + (options.keyboardHeight ?? 0)}px`,
          }
    )
    .on("cancel", options.onCancel);

  const { onSwipeClose } = options;

  return onSwipeClose === undefined || options.edgeToEdge === true
    ? dialog
    : dialog.onMount(
        Swipe.TrackSwipe({ directions: ["down"] }).pipe(
          Mount.map((event) => sheetSwipeCloseMessage(event, onSwipeClose))
        )
      );
};

export const SheetCloseButton = <Msg>(h: Html.H<Msg>, onClose: Msg) =>
  h.button
    .attr("type", "button")
    .attr("aria-label", "Close")
    .class(
      "flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition-colors duration-150 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    )
    .on("click", onClose)
    .children(LucideIcon(h, X, "size-5 shrink-0"));

export interface SheetConfirmButtonOptions<Msg> {
  readonly label: string;
  readonly onClick: Msg;
}

export const SheetConfirmButton = <Msg>(
  h: Html.H<Msg>,
  options: SheetConfirmButtonOptions<Msg>
) =>
  h.button
    .attr("type", "button")
    .attr("aria-label", options.label)
    .class(
      "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity duration-150 hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    )
    .on("click", options.onClick)
    .children(LucideIcon(h, Check, "size-5 shrink-0"));

export interface SheetHeaderOptions<Msg> {
  readonly label: string;
  readonly onClose?: Msg | undefined;
  readonly trailing?:
    | Html.Element<Msg, never, Html.Events, HTMLButtonElement, "button">
    | undefined;
}

export const SheetHeader = <Msg>(
  h: Html.H<Msg>,
  options: SheetHeaderOptions<Msg>
) =>
  h.div
    .class("mb-3")
    .children(
      h.div
        .class("flex justify-center py-1")
        .children(
          h.span
            .class("bg-border block h-1 w-9 shrink-0 rounded-full")
            .attr("aria-hidden", "true")
        ),
      h.div
        .class("relative flex h-12 flex-row items-center justify-between")
        .children(
          options.onClose === undefined
            ? h.span.class("size-11 shrink-0")
            : SheetCloseButton(h, options.onClose),
          h.h2
            .class(
              "absolute inset-x-12 truncate text-center text-[17px] leading-6 font-semibold"
            )
            .children(options.label),
          options.trailing ?? h.span.class("size-11 shrink-0")
        )
    );

export interface PickerFieldTriggerOptions<Msg> {
  readonly id?: string | undefined;
  readonly label: string;
  readonly onOpen: Msg;
  readonly placeholder?: string | undefined;
  readonly text: string;
}

export const PickerFieldTrigger = <Msg>(
  h: Html.H<Msg>,
  options: PickerFieldTriggerOptions<Msg>
) => {
  const trigger = h.button
    .attr("type", "button")
    .attr("aria-label", options.label)
    .class(
      `${FIELD_CLASS} inline-flex items-center justify-between gap-2 text-start`
    )
    .on("click", options.onOpen)
    .children(
      h.span
        .class(
          options.text === ""
            ? "min-w-0 flex-1 truncate text-muted-foreground"
            : "min-w-0 flex-1 truncate"
        )
        .children(
          options.text === "" ? (options.placeholder ?? "") : options.text
        ),
      LucideIcon(h, ChevronDown, "text-muted-foreground size-4 shrink-0")
    );

  return options.id === undefined ? trigger : trigger.id(options.id);
};
