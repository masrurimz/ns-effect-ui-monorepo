import type { Html } from "effect/ui/html";
import { ChevronDown, X } from "lucide";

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
    ? "ep-sheet rounded-t-[28px] bg-background p-4 text-foreground shadow-sm"
    : "ep-sheet mx-auto w-full max-w-[640px] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-t-[28px] bg-background p-4 text-foreground shadow-sm";

export interface SheetDialogOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly insetBottom?: number | undefined;
  readonly keyboardHeight?: number | undefined;
  readonly onCancel: Msg;
  readonly open: boolean;
}

export const SheetDialog = <Msg>(
  h: Html.H<Msg>,
  options: SheetDialogOptions<Msg>
) =>
  h.dialog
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
    .on("cancel", options.onCancel);

export const SheetCloseButton = <Msg>(h: Html.H<Msg>, onClose: Msg) =>
  h.button
    .attr("type", "button")
    .attr("aria-label", "Close")
    .class(
      "flex size-11 shrink-0 items-center justify-center text-muted-foreground -mr-3.5"
    )
    .on("click", onClose)
    .children(LucideIcon(h, X, "text-muted-foreground size-4 shrink-0"));

export interface SheetHeaderOptions<Msg> {
  readonly label: string;
  readonly trailing: Html.Element<
    Msg,
    never,
    Html.Events,
    HTMLButtonElement,
    "button"
  >;
}

export const SheetHeader = <Msg>(
  h: Html.H<Msg>,
  options: SheetHeaderOptions<Msg>
) =>
  h.div.children(
    h.div
      .class("flex justify-center")
      .children(
        h.span
          .class("bg-border h-1 w-8 shrink-0 rounded-full")
          .attr("aria-hidden", "true")
      ),
    h.div
      .class("flex h-12 flex-row items-center justify-between pl-5 pr-5")
      .children(
        h.h2.class("text-base font-semibold").children(options.label),
        options.trailing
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
