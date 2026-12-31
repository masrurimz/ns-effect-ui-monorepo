import { Predicate } from "effect";
import { Component, Mount } from "effect/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Swipe } from "effect/ui/kit";
import { Check, ChevronDown, X } from "lucide";

import { Button } from "#ui/button";

import { FormRowLabel, FormRowMessage } from "./form/form-row.ts";
import { LucideIcon } from "./lucide-icon.ts";

export type PickerSurfaceKind = "popover" | "sheet";

/**
 * The form-row look shared by the pickers: the trigger sits in a form row
 * frame with its label, message, leading node and locked state. `field` is
 * the standalone field trigger and stays the default until every page has
 * moved.
 */
export interface PickerRowOptions<Msg> {
  readonly error?: string | undefined;
  readonly help?: string | undefined;
  readonly leading?: View.Content<Msg> | undefined;
  readonly locked?: boolean | undefined;
  readonly look?: "field" | "row" | undefined;
  readonly optional?: boolean | undefined;
}

/** The visible label over a row trigger, pointing at the trigger when it has an id. */
export const PickerRowLabel = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly label: string;
    readonly optional?: boolean | undefined;
    readonly htmlFor?: string | undefined;
  }
) =>
  h.label
    .attr("for", options.htmlFor)
    .class(
      "text-rowlabel text-muted-foreground group-has-[:focus-visible]/row:text-brand"
    )
    .children(
      FormRowLabel(h, {
        label: options.label,
        optional: options.optional ?? false,
      })
    );

export const pickerRowMessageId = (id: string | undefined): string =>
  `${id ?? "picker"}-message`;

/**
 * The message node for a row trigger, wrapped so the trigger's
 * `aria-describedby` lands on it: the error while invalid, else the help.
 * Nothing while the row has neither.
 */
export const PickerRowMessage = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly error?: string | undefined;
    readonly help?: string | undefined;
    readonly id?: string | undefined;
  }
) =>
  options.error === undefined && options.help === undefined
    ? null
    : h.span
        .id(pickerRowMessageId(options.id))
        .children(
          FormRowMessage(h, { error: options.error, help: options.help })
        );

export interface PickerCompactInput {
  readonly host: "device" | "web";
  readonly pointer: "coarse" | "fine";
  readonly width: number;
}

export const isCompact = (input: PickerCompactInput): boolean =>
  input.host === "device" || input.width < 768 || input.pointer === "coarse";

export const compactInputFor = (device: {
  readonly viewportCoarse: boolean;
  readonly viewportNative: boolean;
  readonly viewportWidth: number;
}): PickerCompactInput => ({
  host: device.viewportNative ? "device" : "web",
  pointer: device.viewportCoarse ? "coarse" : "fine",
  width: device.viewportWidth,
});

export const pickerSurface = (input: PickerCompactInput): PickerSurfaceKind =>
  isCompact(input) ? "sheet" : "popover";

const looks = {
  edge: "ep-sheet -mx-4 rounded-t-sheet bg-popover px-4 pt-2 text-popover-foreground shadow-float",
  inset:
    "ep-sheet mx-auto w-[min(640px,calc(100%-1rem))] max-w-[640px] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-sheet border border-border bg-popover px-3 pt-2 pb-5 text-popover-foreground shadow-float",
} as const;

export interface SheetDialogOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly insetBottom?: number | undefined;
  readonly keyboardHeight?: number | undefined;
  readonly label: string;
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
    .attr("aria-label", options.label)
    .attr("closedby", "any")
    .attr("data-presentation", "sheet")
    .attr("data-corner-radius", options.edgeToEdge === true ? "28" : "32")
    .modal(options.open)
    .class(looks[options.edgeToEdge === true ? "edge" : "inset"])
    .style(
      options.edgeToEdge === true
        ? {
            marginBottom: `-${16 + (options.insetBottom ?? 0)}px`,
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
  Button(h, { onPress: onClose, size: "touch-icon", variant: "ghost" })
    .attr("aria-label", "Close")
    .children(LucideIcon(h, { class: "size-5 shrink-0", icon: X }));

export interface SheetConfirmButtonOptions<Msg> {
  readonly label: string;
  readonly onClick: Msg;
}

export const SheetConfirmButton = <Msg>(
  h: Html.H<Msg>,
  options: SheetConfirmButtonOptions<Msg>
) =>
  Button(h, {
    onPress: options.onClick,
    size: "touch-icon",
    variant: "default",
  })
    .attr("aria-label", options.label)
    .children(LucideIcon(h, { class: "size-5 shrink-0", icon: Check }));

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
        .class("flex min-h-12 flex-row items-center justify-between gap-1")
        .children(
          h.h2
            .class("min-w-0 flex-1 text-lg leading-6 font-semibold")
            .children(options.label),
          h.div
            .class("flex shrink-0 items-center gap-1")
            .children(
              options.trailing ?? null,
              options.onClose === undefined
                ? null
                : SheetCloseButton(h, options.onClose)
            )
        )
    );

export interface PickerFieldTriggerOptions<Msg> {
  readonly compact?: boolean | undefined;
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
  const labelId = options.id === undefined ? undefined : `${options.id}-label`;

  const valueId = options.id === undefined ? undefined : `${options.id}-value`;

  const trigger = Button(h, {
    class:
      options.compact === true
        ? "min-w-28 justify-between"
        : "w-full justify-between",
    onPress: options.onOpen,
    size: options.compact === true ? "touch" : "touch-field",
    variant: "outline",
  })
    .attr(
      "aria-labelledby",
      labelId === undefined || valueId === undefined
        ? undefined
        : `${labelId} ${valueId}`
    )
    .children(
      labelId === undefined
        ? h.span.class("sr-only").children(options.label)
        : h.span.id(labelId).class("sr-only").children(options.label),
      valueId === undefined
        ? h.span
            .class(
              options.text === ""
                ? "min-w-0 flex-1 truncate text-start leading-5.5 text-muted-foreground"
                : "min-w-0 flex-1 truncate text-start leading-5.5 font-semibold"
            )
            .children(
              options.text === "" ? (options.placeholder ?? "") : options.text
            )
        : h.span
            .id(valueId)
            .class(
              options.text === ""
                ? "min-w-0 flex-1 truncate text-start leading-5.5 text-muted-foreground"
                : "min-w-0 flex-1 truncate text-start leading-5.5 font-semibold"
            )
            .children(
              options.text === "" ? (options.placeholder ?? "") : options.text
            ),
      LucideIcon(h, {
        class: "text-muted-foreground size-[18px] shrink-0",
        icon: ChevronDown,
      })
    );

  return options.id === undefined ? trigger : trigger.id(options.id);
};

/**
 * The trigger inside a form row: the chosen value (or the placeholder) with
 * a chevron, and no box of its own. The row around it owns the label, the
 * message and the focus ring. The button is named by its label and value,
 * like `PickerFieldTrigger`.
 */
export interface PickerRowTriggerOptions<Msg> {
  readonly describedBy?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly invalid?: boolean | undefined;
  readonly label: string;
  readonly onOpen: Msg;
  readonly placeholder?: string | undefined;
  readonly text: string;
}

export const PickerRowTrigger = <Msg>(
  h: Html.H<Msg>,
  options: PickerRowTriggerOptions<Msg>
) => {
  const labelId = options.id === undefined ? undefined : `${options.id}-label`;

  const valueId = options.id === undefined ? undefined : `${options.id}-value`;

  const trigger = Button(h, {
    onPress: options.onOpen,
    props: { disabled: options.disabled ?? false },
    size: "row-trigger",
    variant: "bare",
  })
    .attr("aria-describedby", options.describedBy)
    .attr("aria-invalid", options.invalid === true ? "true" : undefined)
    .attr(
      "aria-labelledby",
      labelId === undefined || valueId === undefined
        ? undefined
        : `${labelId} ${valueId}`
    )
    .children(
      labelId === undefined
        ? h.span.class("sr-only").children(options.label)
        : h.span.id(labelId).class("sr-only").children(options.label),
      valueId === undefined
        ? h.span
            .class(
              options.text === ""
                ? "min-w-0 flex-1 truncate text-base leading-5.5 text-muted-foreground"
                : "min-w-0 flex-1 truncate text-base leading-5.5 font-semibold"
            )
            .children(
              options.text === "" ? (options.placeholder ?? "") : options.text
            )
        : h.span
            .id(valueId)
            .class(
              options.text === ""
                ? "min-w-0 flex-1 truncate text-base leading-5.5 text-muted-foreground"
                : "min-w-0 flex-1 truncate text-base leading-5.5 font-semibold"
            )
            .children(
              options.text === "" ? (options.placeholder ?? "") : options.text
            ),
      LucideIcon(h, {
        class: "text-muted-foreground size-[18px] shrink-0",
        icon: ChevronDown,
      })
    );

  return options.id === undefined ? trigger : trigger.id(options.id);
};
