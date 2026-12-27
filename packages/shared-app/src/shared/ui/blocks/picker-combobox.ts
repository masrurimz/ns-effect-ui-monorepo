import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Combobox } from "effect/ui/kit";
import { Check, Plus } from "lucide";

import { Button } from "#ui/button";
import {
  ComboboxClear,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxPopup,
  ComboboxPositioner,
  ComboboxTrigger,
} from "#ui/combobox";

import { SheetOptionRow } from "./grouped-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerFieldTrigger,
  SheetDialog,
  SheetHeader,
} from "./picker-surface.ts";
import type { PickerSurfaceKind } from "./picker-surface.ts";
import { SearchField } from "./search-field.ts";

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
  readonly onCleared: () => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onSettled?: (() => Msg) | undefined;
  readonly onQuery: (value: string) => Msg;
  readonly open: boolean;
  readonly placeholder?: string | undefined;
  readonly query: string;
  readonly surface: PickerSurfaceKind;
  readonly value: string | null;
}

const ignoreHighlight = (): undefined => undefined;

const editsQuery = (open: boolean, reason: string): boolean =>
  open || reason === "input-change";

const PickerComboboxSheet = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) => {
  const sheetText = Str.trim(options.query);

  const query = Str.toLowerCase(sheetText);

  const visible =
    query === ""
      ? options.items
      : Arr.filter(options.items, (item) =>
          Str.includes(Str.toLowerCase(item.label), query)
        );

  const trigger = PickerFieldTrigger(h, {
    id: options.id,
    label: options.label,
    onOpen: options.onOpenChange(true),
    placeholder: options.placeholder,
    text: options.value ?? "",
  });

  const search = h.div.class("mb-2 h-12 w-full").children(
    options.open
      ? SearchField(h, {
          id: options.id === undefined ? undefined : `${options.id}-search`,
          label: "Search tags",
          onInput: options.onQuery,
          value: options.query,
        })
      : null
  );

  const showUseRow =
    query !== "" &&
    !Arr.some(options.items, (item) => Str.toLowerCase(item.label) === query);

  const useRow = SheetOptionRow(h, {
    ariaLabel: `Add “${sheetText}” as a new tag`,
    onPicked: options.onPicked(sheetText),
    selected: false,
  }).children(
    LucideIcon(h, {
      class: "text-muted-foreground size-4 shrink-0",
      icon: Plus,
    }),
    h.span
      .class("min-w-0 flex-1 truncate")
      .children(`Add “${sheetText}” as a new tag`),
    h.span.class("size-4 shrink-0")
  );

  const optionRows = Arr.map(visible, (item) => {
    const selected = item.value === options.value;

    const at = Option.getOrElse(
      Str.indexOf(Str.toLowerCase(item.label), query),
      () => 0
    );

    return SheetOptionRow(h, {
      ariaLabel: `${options.label} ${item.label}`,
      disabled: item.disabled,
      id:
        options.id === undefined
          ? undefined
          : `${options.id}-option-${item.value}`,
      onPicked:
        item.disabled === true ? undefined : options.onPicked(item.value),
      selected,
    }).children(
      h.span
        .class("min-w-0 flex-1 truncate")
        .children(
          Str.slice(item.label, 0, at),
          h.span
            .class("font-bold")
            .children(Str.slice(item.label, at, at + query.length)),
          Str.slice(item.label, at + query.length)
        ),
      selected
        ? LucideIcon(h, {
            class: "text-foreground size-4 shrink-0",
            icon: Check,
          })
        : h.span.class("size-4 shrink-0")
    );
  });

  const entries = showUseRow ? [...optionRows, useRow] : optionRows;

  const emptyRow =
    visible.length === 0 && !showUseRow
      ? [
          h.p
            .class("px-4 py-3 text-base text-muted-foreground")
            .children("No matching tag"),
        ]
      : [];

  const sheet = SheetDialog(h, {
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    keyboardHeight: options.keyboardHeight,
    label: options.label,
    onCancel: options.onOpenChange(false),
    onSwipeClose: options.onOpenChange(false),
    open: options.open,
  })
    .attr("data-dismissable", "false")
    .attr("data-detents", "large")
    .children(
      h.div.class("mx-auto w-full max-w-160").children(
        SheetHeader(h, {
          label: options.label,
          onClose: options.onOpenChange(false),
          trailing:
            options.value === null
              ? undefined
              : Button(h, {
                  onPress: options.onCleared(),
                  size: "touch",
                  variant: "ghost",
                })
                  .attr("aria-label", `${options.label} Clear`)
                  .children("Clear"),
        }),
        search,
        h.div
          .attr("role", "listbox")
          .attr("aria-label", `${options.label} options`)
          .attr("data-swipe-ignore", "y")
          .class("flex max-h-68 flex-col gap-1 overflow-y-auto")
          .children(...entries, ...emptyRow)
      )
    );

  return h.div
    .class("flex flex-col")
    .children(
      h.label
        .class("mb-1.5 text-sm leading-snug font-semibold text-foreground")
        .children(options.label),
      trigger,
      sheet
    );
};

const PickerComboboxPopover = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) => {
  const queryText = options.open ? options.query : (options.value ?? "");

  const trimmedQuery = Str.trim(queryText);

  const query = Str.toLowerCase(trimmedQuery);

  const itemsWithUse =
    query !== "" &&
    !Arr.some(options.items, (item) => Str.toLowerCase(item.label) === query)
      ? [...options.items, { label: trimmedQuery, value: trimmedQuery }]
      : options.items;

  return Combobox(h, {
    onEmit: {
      Highlighted: ignoreHighlight,
      Picked: ({ reason, value }) => {
        if (value !== null) {
          return options.onPicked(String(value));
        }

        return options.open && reason === "input-clear"
          ? undefined
          : options.onCleared();
      },
      RequestedClose: () => options.onOpenChange(false),
      RequestedInputValue: ({ inputValue, reason }) =>
        editsQuery(options.open, reason)
          ? options.onQuery(inputValue)
          : options.onInputValue(inputValue),
      RequestedOpen: () => options.onOpenChange(true),
      Settled: () => options.onSettled?.(),
    },
    props: {
      id: options.id,
      inputInPopup: false,
      inputValue: queryText,
      items: itemsWithUse,
      open: options.open,
      placeholder: options.placeholder,
      topLayer: true,
      value: options.value,
    },
    view: (combobox) => {
      const list = ComboboxList(h, combobox).children(
        Arr.map(combobox.items, (item) => {
          const isUseItem =
            item.value === trimmedQuery &&
            !Arr.some(
              options.items,
              (original) => original.value === item.value
            );

          const selected = !isUseItem && item.value === options.value;

          const comboboxItem = ComboboxItem(h, combobox, {
            size: "touch",
            value: item.value,
          });

          const labelledItem = isUseItem
            ? comboboxItem.attr(
                "aria-label",
                `Add “${trimmedQuery}” as a new tag`
              )
            : comboboxItem.attr("aria-label", `${options.label} ${item.label}`);

          return labelledItem.children(
            ...(isUseItem
              ? [
                  LucideIcon(h, {
                    class: "text-muted-foreground size-4 shrink-0",
                    icon: Plus,
                  }),
                ]
              : []),
            h.span
              .class("min-w-0 flex-1 truncate")
              .children(
                isUseItem ? `Add “${trimmedQuery}” as a new tag` : item.label
              ),
            selected
              ? LucideIcon(h, {
                  class: "text-foreground size-4 shrink-0",
                  icon: Check,
                })
              : h.span.class("size-4 shrink-0")
          );
        })
      );

      const popup = ComboboxPopup(h, combobox).children(
        ComboboxEmpty(h, combobox).children("No matching tag"),
        list
      );

      const positioned = ComboboxPositioner(h, combobox).children(popup);

      const control = ComboboxInputGroup(h, combobox, {
        size: "touch",
      }).children(
        ComboboxInput(h, combobox, { size: "touch" })
          .attr("aria-label", "Search tags")
          .attr(
            "placeholder",
            options.open && trimmedQuery === ""
              ? "Search tags"
              : (options.placeholder ?? "")
          )
          .on("focus", options.onOpenChange(true)),
        ComboboxClear(h, combobox)?.attr(
          "aria-label",
          `${options.label} Clear`
        ),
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

export const PickerCombobox = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) =>
  options.surface === "sheet"
    ? PickerComboboxSheet(h, options)
    : PickerComboboxPopover(h, options);
