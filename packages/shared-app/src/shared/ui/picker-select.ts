import type { Html } from "effect/ui/html";
import { Select } from "effect/ui/kit";
import { Check, ChevronDown, X } from "lucide";

import {
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectList,
  SelectPositioner,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "./effectcn/index.ts";
import { LucideIcon } from "./lucide-icon.ts";
import { sheetDialogClass } from "./picker-surface.ts";
import type { PickerSurfaceKind } from "./picker-surface.ts";

export interface PickerSelectItem {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
}

export interface PickerSelectOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly items: readonly PickerSelectItem[];
  readonly keyboardHeight?: number | undefined;
  readonly label: string;
  readonly name?: string | undefined;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onSettled?: (() => Msg) | undefined;
  readonly open: boolean;
  readonly placeholder?: string | undefined;
  readonly surface: PickerSurfaceKind;
  readonly value: string;
}

export const PickerSelect = <Msg>(
  h: Html.H<Msg>,
  options: PickerSelectOptions<Msg>
) => {
  if (options.surface === "sheet") {
    const current = options.items.find((item) => item.value === options.value);

    const trigger = h.button
      .attr("type", "button")
      .attr("aria-label", options.label)
      .class(
        "border-input bg-background inline-flex h-11 w-full items-center justify-between gap-2 rounded-md border px-3 text-start text-sm text-foreground shadow-sm"
      )
      .on("click", options.onOpenChange(true))
      .children(
        h.span.children(current?.label ?? options.placeholder ?? ""),
        LucideIcon(h, ChevronDown, "text-muted-foreground size-4 shrink-0")
      );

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
          h.div
            .class("flex h-12 flex-row items-center justify-between")
            .children(
              h.h2.class("text-base font-semibold").children(options.label),
              h.button
                .attr("type", "button")
                .attr("aria-label", "Close")
                .class(
                  "flex size-11 items-center justify-center text-muted-foreground"
                )
                .on("click", options.onOpenChange(false))
                .children(
                  LucideIcon(h, X, "text-muted-foreground size-4 shrink-0")
                )
            ),
          h.div.class("flex flex-col gap-1").children(
            options.items.map((item) => {
              let rowClass =
                "flex h-12 w-full flex-row items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-accent";

              if (item.disabled === true) {
                rowClass =
                  "flex h-12 w-full flex-row items-center justify-between rounded-lg px-3 text-left text-sm opacity-50";
              } else if (item.value === options.value) {
                rowClass =
                  "flex h-12 w-full flex-row items-center justify-between rounded-lg bg-accent px-3 text-left text-sm font-semibold hover:bg-accent";
              }

              const row = h.button
                .attr("type", "button")
                .attr("aria-label", `${options.label} ${item.label}`)
                .class(rowClass);

              const picked =
                item.disabled === true
                  ? row
                  : row.on("click", options.onPicked(item.value));

              return (
                options.id === undefined
                  ? picked
                  : picked.id(`${options.id}-option-${item.value}`)
              ).children(
                h.span.children(item.label),
                item.value === options.value
                  ? LucideIcon(h, Check, "text-foreground size-4 shrink-0")
                  : h.span.class("size-4 shrink-0")
              );
            })
          )
        )
      );

    return h.div
      .class("flex flex-col")
      .children(
        h.label
          .class("mb-1.5 cursor-default text-[13px] leading-snug font-medium")
          .children(options.label),
        options.id === undefined ? trigger : trigger.id(options.id),
        sheet
      );
  }

  return Select(h, {
    onEmit: {
      Picked: ({ value }) => options.onPicked(String(value)),
      RequestedClose: () => options.onOpenChange(false),
      RequestedOpen: () => options.onOpenChange(true),
      Settled: () => options.onSettled?.(),
    },
    props: {
      id: options.id,
      items: options.items,
      name: options.name,
      open: options.open,
      placeholder: options.placeholder,
      topLayer: true,
      value: options.value,
    },
    view: (select) => {
      const popup = SelectPopup(h, select).children(
        SelectList(h, select).children(
          options.items.map((item) =>
            SelectItem(h, select, { value: item.value })
              .attr("aria-label", `${options.label} ${item.label}`)
              .children(
                SelectItemText(h, select).children(item.label),
                SelectItemIndicator(h, select, { value: item.value })
              )
          )
        )
      );

      const positioned = SelectPositioner(h, select).children(popup);

      return h.div
        .class("flex flex-col")
        .children(
          SelectLabel(h, select).children(options.label),
          SelectTrigger(h, select, { class: "h-11" }).children(
            SelectValue(h, select),
            SelectIcon(h, select)
          ),
          positioned
        );
    },
  });
};
