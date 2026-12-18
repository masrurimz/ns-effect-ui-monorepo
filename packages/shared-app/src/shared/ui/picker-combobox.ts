import type { Html } from "effect/ui/html";
import { Combobox } from "effect/ui/kit";
import { Check, ChevronDown, Search } from "lucide";

import {
  ComboboxClear,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxList,
  ComboboxPopup,
  ComboboxPositioner,
  ComboboxTrigger,
} from "./effectcn/index.ts";
import { LucideIcon } from "./lucide-icon.ts";
import { sheetDialogClass } from "./picker-surface.ts";
import type { PickerSurfaceKind } from "./picker-surface.ts";

export interface PickerComboboxItem {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
}

export interface PickerComboboxOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly items: readonly PickerComboboxItem[];
  readonly keyboardHeight?: number | undefined;
  readonly label: string;
  readonly onInputValue: (value: string) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onSettled?: (() => Msg) | undefined;
  readonly onSheetQuery: (value: string) => Msg;
  readonly open: boolean;
  readonly placeholder?: string | undefined;
  readonly sheetQuery: string;
  readonly surface: PickerSurfaceKind;
  readonly text: string;
  readonly value: string | null;
}

const ignoreHighlight = (): undefined => undefined;

export const PickerCombobox = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) => {
  if (options.surface === "sheet") {
    const sheetText = options.sheetQuery.trim();

    const query = sheetText.toLowerCase();

    const visible =
      query === ""
        ? options.items
        : options.items.filter((item) =>
            item.label.toLowerCase().includes(query)
          );

    const trigger = h.button
      .attr("type", "button")
      .attr("aria-label", options.label)
      .class(
        "border-input bg-background inline-flex h-11 w-full items-center justify-between gap-2 rounded-md border px-3 text-start text-sm text-foreground shadow-sm"
      )
      .on("click", options.onOpenChange(true))
      .children(
        h.span.children(
          options.text === "" ? (options.placeholder ?? "") : options.text
        ),
        LucideIcon(h, ChevronDown, "text-muted-foreground size-4 shrink-0")
      );

    const searchInput = h.input
      .attr("placeholder", options.placeholder ?? "")
      .attr("aria-label", "Search tags")
      .class(
        "min-w-0 flex-1 border-0 bg-transparent px-2 py-2.5 text-sm text-foreground shadow-none outline-none focus-visible:ring-0 min-h-11"
      )
      .value(options.sheetQuery)
      .on("input", ({ value }) => options.onSheetQuery(value));

    const searchField =
      options.id === undefined
        ? searchInput
        : searchInput.id(`${options.id}-search`);

    const search = h.div
      .class(
        "mb-1 flex w-full flex-row items-center rounded-xl border border-border bg-background px-3"
      )
      .children(
        LucideIcon(h, Search, "text-muted-foreground size-4 shrink-0"),
        options.open ? searchField : h.span.class("min-w-0 flex-1")
      );

    const done = h.button
      .attr("type", "button")
      .class("rounded-lg px-3 py-3 text-sm font-semibold text-foreground")
      .on("click", options.onOpenChange(false))
      .children("Done");

    const showUseRow =
      query !== "" &&
      !options.items.some((item) => item.label.toLowerCase() === query);

    const useRow = h.button
      .attr("type", "button")
      .attr("aria-label", `+ Use “${sheetText}”`)
      .class(
        "mt-1 flex h-12 items-center rounded-lg px-3 text-left text-sm text-muted-foreground"
      )
      .on("click", options.onPicked(sheetText))
      .children(`+ Use “${sheetText}”`);

    const sheet = h.dialog
      .attr("data-presentation", "sheet")
      .attr("data-dismissable", "false")
      .attr("data-detents", "large")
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
              options.id === undefined ? done : done.id(`${options.id}-done`)
            ),
          h.div.class("flex flex-col gap-1").children(
            search,
            h.div
              .class("flex max-h-64 flex-col gap-1 overflow-y-auto")
              .children(
                ...(visible.length === 0
                  ? [
                      h.p
                        .class("px-3 py-3 text-sm text-muted-foreground")
                        .children("No matching tag"),
                    ]
                  : visible.map((item) => {
                      const row = h.button
                        .attr("type", "button")
                        .attr("aria-label", `${options.label} ${item.label}`)
                        .class(
                          item.disabled === true
                            ? "flex h-12 w-full flex-row items-center justify-between rounded-lg px-3 text-left text-sm opacity-50"
                            : "flex h-12 w-full flex-row items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-accent"
                        );

                      const picked =
                        item.disabled === true
                          ? row
                          : row.on("click", options.onPicked(item.value));

                      const at = item.label.toLowerCase().indexOf(query);

                      return (
                        options.id === undefined
                          ? picked
                          : picked.id(`${options.id}-option-${item.value}`)
                      ).children(
                        h.span.children(
                          item.label.slice(0, at),
                          h.span
                            .class("font-bold")
                            .children(item.label.slice(at, at + query.length)),
                          item.label.slice(at + query.length)
                        ),
                        item.value === options.value
                          ? LucideIcon(
                              h,
                              Check,
                              "text-foreground size-4 shrink-0"
                            )
                          : h.span.class("size-4 shrink-0")
                      );
                    })),
                ...(showUseRow ? [useRow] : [])
              )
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

  const trimmedText = options.text.trim();

  const query = trimmedText.toLowerCase();

  const itemsWithUse =
    query !== "" &&
    !options.items.some((item) => item.label.toLowerCase() === query)
      ? [...options.items, { label: trimmedText, value: trimmedText }]
      : options.items;

  return Combobox(h, {
    onEmit: {
      Highlighted: ignoreHighlight,
      Picked: ({ value }) => options.onPicked(String(value)),
      RequestedClose: () => options.onOpenChange(false),
      RequestedInputValue: ({ inputValue }) => options.onInputValue(inputValue),
      RequestedOpen: () => options.onOpenChange(true),
      Settled: () => options.onSettled?.(),
    },
    props: {
      id: options.id,
      inputInPopup: false,
      inputValue: options.text,
      items: itemsWithUse,
      open: options.open,
      placeholder: options.placeholder,
      topLayer: options.surface === "popover",
      value: options.value,
    },
    view: (combobox) => {
      const inlinePanel = options.surface === "inline";

      const list = ComboboxList(
        h,
        combobox,
        inlinePanel ? { class: "p-0" } : {}
      ).children(
        combobox.items.map((item) => {
          const isUseItem =
            item.value === trimmedText &&
            !options.items.some((original) => original.value === item.value);

          const comboboxItem = ComboboxItem(
            h,
            combobox,
            inlinePanel
              ? { class: "px-0", value: item.value }
              : { value: item.value }
          );

          const labelledItem = isUseItem
            ? comboboxItem.attr("aria-label", `+ Use “${trimmedText}”`)
            : comboboxItem.attr("aria-label", `${options.label} ${item.label}`);

          return labelledItem.children(
            item.label,
            ComboboxItemIndicator(h, combobox, { value: item.value })
          );
        })
      );

      const titleRow = h.div
        .class("flex flex-row items-center justify-between gap-2")
        .children(
          h.span
            .class("min-w-0 flex-1 text-sm font-semibold text-foreground")
            .children(options.label)
        );

      const popup = ComboboxPopup(
        h,
        combobox,
        inlinePanel
          ? { class: "w-full gap-3 border-border bg-popover p-3 shadow-none" }
          : {}
      ).children(
        ...(inlinePanel ? [titleRow] : []),
        ComboboxEmpty(h, combobox).children("No matching tag"),
        list
      );

      const positioned = ComboboxPositioner(h, combobox, {
        class: inlinePanel ? "static! mt-2" : "",
      }).children(popup);

      const control = ComboboxInputGroup(h, combobox, {
        class: "w-full min-h-11 rounded-xl",
      }).children(
        ComboboxInput(h, combobox, { class: "h-10 px-3 text-sm" })
          .attr("aria-label", "Search tags")
          .on("focus", options.onOpenChange(true)),
        ComboboxClear(h, combobox),
        ComboboxTrigger(h, combobox).attr("aria-label", options.label)
      );

      return h.div
        .class("flex flex-col")
        .children(
          ComboboxLabel(h, combobox).children(options.label),
          control,
          positioned
        );
    },
  });
};
