import type { Html } from "effect/ui/html";
import { Combobox } from "effect/ui/kit";
import { Check, Plus, Search } from "lucide";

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
} from "./effectcn/index.ts";
import { FIELD_CLASS, FIELD_LABEL_CLASS } from "./form-field.ts";
import {
  GroupedSeparator,
  popoverOptionRowClass,
  SheetOptionRow,
  sheetCardClass,
} from "./grouped-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerFieldTrigger,
  SheetDialog,
  SheetHeader,
} from "./picker-surface.ts";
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
  const sheetText = options.query.trim();

  const query = sheetText.toLowerCase();

  const visible =
    query === ""
      ? options.items
      : options.items.filter((item) =>
          item.label.toLowerCase().includes(query)
        );

  const trigger = PickerFieldTrigger(h, {
    id: options.id,
    label: options.label,
    onOpen: options.onOpenChange(true),
    placeholder: options.placeholder,
    text: options.value ?? "",
  });

  const searchInput = h.input
    .attr("placeholder", "Search tags")
    .attr("aria-label", "Search tags")
    .class(
      "h-full min-w-0 flex-1 border-0 bg-transparent px-2 text-sm text-foreground outline-none"
    )
    .value(options.query)
    .on("input", ({ value }) => options.onQuery(value));

  const searchField =
    options.id === undefined
      ? searchInput
      : searchInput.id(`${options.id}-search`);

  const search = h.div
    .class(
      "mb-3 flex h-11 w-full flex-row items-center rounded-xl bg-card px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/40"
    )
    .children(
      LucideIcon(h, Search, "text-muted-foreground size-4 shrink-0"),
      options.open ? searchField : h.span.class("min-w-0 flex-1")
    );

  const doneButton = h.button
    .attr("type", "button")
    .class("rounded-lg px-3 py-3 -mr-3 text-sm font-semibold text-foreground")
    .on("click", options.onOpenChange(false))
    .children("Done");

  const done =
    options.id === undefined ? doneButton : doneButton.id(`${options.id}-done`);

  const clear =
    options.value === null
      ? null
      : h.button
          .attr("type", "button")
          .attr("aria-label", `${options.label} Clear`)
          .class(
            "mt-1 flex h-11 w-full items-center justify-center rounded-xl px-4 text-xs font-semibold text-destructive"
          )
          .on("click", options.onCleared())
          .children("Clear tag");

  const showUseRow =
    query !== "" &&
    !options.items.some((item) => item.label.toLowerCase() === query);

  const useRow = SheetOptionRow(h, {
    ariaLabel: `+ Use “${sheetText}”`,
    onPicked: options.onPicked(sheetText),
    selected: false,
  }).children(
    LucideIcon(h, Plus, "text-muted-foreground size-4 shrink-0"),
    h.span.class("min-w-0 flex-1 truncate").children(`Use “${sheetText}”`),
    h.span.class("size-4 shrink-0")
  );

  const optionRows = visible.map((item) => {
    const selected = item.value === options.value;
    const at = item.label.toLowerCase().indexOf(query);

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
          item.label.slice(0, at),
          h.span
            .class("font-bold")
            .children(item.label.slice(at, at + query.length)),
          item.label.slice(at + query.length)
        ),
      selected
        ? LucideIcon(h, Check, "text-foreground size-4 shrink-0")
        : h.span.class("size-4 shrink-0")
    );
  });

  const entries = showUseRow ? [...optionRows, useRow] : optionRows;

  const cardEntries = entries.flatMap((row, index) =>
    index === 0 ? [row] : [GroupedSeparator(h), row]
  );

  const emptyRow =
    visible.length === 0 && !showUseRow
      ? [
          h.p
            .class("px-5 py-3 text-sm text-muted-foreground")
            .children("No matching tag"),
        ]
      : [];

  const sheet = SheetDialog(h, {
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    keyboardHeight: options.keyboardHeight,
    onCancel: options.onOpenChange(false),
    open: options.open,
  })
    .attr("data-dismissable", "false")
    .attr("data-detents", "large")
    .children(
      h.div.class("mx-auto w-full max-w-[640px]").children(
        SheetHeader(h, {
          label: options.label,
          trailing: done,
        }),
        search,
        h.div
          .attr("data-sheet-card", "")
          .attr("role", "listbox")
          .attr("aria-label", `${options.label} options`)
          .class(sheetCardClass)
          .children(
            h.div
              .class("flex max-h-[272px] flex-col overflow-y-auto")
              .children(...cardEntries, ...emptyRow)
          ),
        clear
      )
    );

  return h.div
    .class("flex flex-col")
    .children(
      h.label.class(`${FIELD_LABEL_CLASS} mb-1.5`).children(options.label),
      trigger,
      sheet
    );
};

const PickerComboboxPopover = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) => {
  const queryText = options.open ? options.query : (options.value ?? "");

  const trimmedQuery = queryText.trim();

  const query = trimmedQuery.toLowerCase();

  const itemsWithUse =
    query !== "" &&
    !options.items.some((item) => item.label.toLowerCase() === query)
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
        combobox.items.map((item) => {
          const isUseItem =
            item.value === trimmedQuery &&
            !options.items.some((original) => original.value === item.value);

          const selected = !isUseItem && item.value === options.value;

          const comboboxItem = ComboboxItem(h, combobox, {
            class: popoverOptionRowClass,
            value: item.value,
          });

          const labelledItem = isUseItem
            ? comboboxItem.attr("aria-label", `+ Use “${trimmedQuery}”`)
            : comboboxItem.attr("aria-label", `${options.label} ${item.label}`);

          return labelledItem.children(
            ...(isUseItem
              ? [LucideIcon(h, Plus, "text-muted-foreground size-4 shrink-0")]
              : []),
            h.span
              .class("min-w-0 flex-1 truncate")
              .children(isUseItem ? `Use “${trimmedQuery}”` : item.label),
            selected
              ? LucideIcon(h, Check, "text-foreground size-4 shrink-0")
              : h.span.class("size-4 shrink-0")
          );
        })
      );

      const popup = ComboboxPopup(h, combobox, {
        class: "bg-card",
      }).children(ComboboxEmpty(h, combobox).children("No matching tag"), list);

      const positioned = ComboboxPositioner(h, combobox).children(popup);

      const control = ComboboxInputGroup(h, combobox, {
        class: `${FIELD_CLASS} px-0 pr-2`,
      }).children(
        ComboboxInput(h, combobox, { class: "h-full px-3 text-sm" })
          .attr("aria-label", "Search tags")
          .attr(
            "placeholder",
            options.open && trimmedQuery === ""
              ? "Search tags"
              : (options.placeholder ?? "")
          )
          .on("focus", options.onOpenChange(true)),
        ComboboxClear(h, combobox, { class: "[&_svg]:size-4" })?.attr(
          "aria-label",
          `${options.label} Clear`
        ),
        ComboboxTrigger(h, combobox, {
          class:
            "bg-transparent hover:bg-transparent data-[popup-open]:bg-transparent [&_svg]:size-4",
        }).attr("aria-label", options.label)
      );

      return h.div.class("flex flex-col").children(
        ComboboxLabel(h, combobox, {
          class: `${FIELD_LABEL_CLASS} mb-1.5`,
        }).children(options.label),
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
