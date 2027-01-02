import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Combobox } from "effect/ui/kit";
import { Plus } from "lucide";

import { Button } from "#ui/button";
import {
  ComboboxClear,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxPopup,
  ComboboxPositioner,
  ComboboxTrigger,
} from "#ui/combobox";

import { FormRowFrame } from "./form/form-row.ts";
import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerOption,
  pickerOptionDescriptionId,
  pickerOptionKitItem,
  pickerOptionRuns,
} from "./picker-option.ts";
import type { PickerOptionFields } from "./picker-option.ts";
import {
  PickerFieldTrigger,
  PickerRowLabel,
  PickerRowMessage,
  PickerRowTrigger,
  SheetDialog,
  SheetHeader,
  pickerRowMessageId,
} from "./picker-surface.ts";
import type { PickerRowOptions, PickerSurfaceKind } from "./picker-surface.ts";
import { SheetCombobox } from "./sheet-combobox.ts";

export type PickerComboboxItem<Msg = never> = {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
} & PickerOptionFields<Msg>;

export interface PickerComboboxOptions<Msg> extends PickerRowOptions<Msg> {
  /** Whether the sheet offers Clear for the picked value. Defaults to true. */
  readonly clearable?: boolean | undefined;
  readonly edgeToEdge?: boolean | undefined;
  readonly id?: string | undefined;
  readonly insetBottom?: number | undefined;
  readonly items: readonly PickerComboboxItem<Msg>[];
  readonly keyboardHeight?: number | undefined;
  /** The search placeholder, when "Search {label}s" reads wrong. */
  readonly searchLabel?: string | undefined;
  /** The words the search box itself shows, when they differ from its name. */
  readonly searchPlaceholder?: string | undefined;
  /** The icon and second line of a picked value that is not in `items` yet. */
  readonly newItemFields?:
    | ((value: string) => PickerOptionFields<Msg>)
    | undefined;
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

const searchLabelFor = (label: string): string =>
  `Search ${Str.toLowerCase(label)}s`;

const newLabelFor = (label: string, query: string): string =>
  `Add “${query}” as a new ${Str.toLowerCase(label)}`;

const ignoreHighlight = (): undefined => undefined;

const editsQuery = (open: boolean, reason: string): boolean =>
  open || reason === "input-change";

const PickerComboboxSheet = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) => {
  const row = options.look === "row";

  const current = Option.getOrUndefined(
    Arr.findFirst(options.items, (item) => item.value === options.value)
  );

  const messageId = pickerRowMessageId(options.id);

  const rowMessage = PickerRowMessage(h, {
    error: options.error,
    help: options.help,
    id: options.id,
  });

  const trigger = FormRowFrame(h, {
    label: PickerRowLabel(h, {
      htmlFor: options.id,
      label: options.label,
      optional: options.optional ?? false,
    }),
    control: PickerRowTrigger(h, {
      describedBy:
        options.error === undefined && options.help === undefined
          ? undefined
          : messageId,
      disabled: options.locked ?? false,
      id: options.id,
      invalid: options.error !== undefined,
      label: options.label,
      onOpen: options.onOpenChange(true),
      placeholder: options.placeholder,
      text: current?.label ?? options.value ?? "",
    }),
    leading: options.leading,
    message: rowMessage ?? undefined,
    invalid: options.error !== undefined,
    locked: options.locked ?? false,
  });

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
            options.value === null || options.clearable === false
              ? undefined
              : Button(h, {
                  class: "-my-2.5",
                  onPress: options.onCleared(),
                  size: "touch",
                  variant: "ghost",
                })
                  .attr("aria-label", `${options.label} Clear`)
                  .children("Clear"),
        }),
        SheetCombobox(h, {
          id: options.id,
          items: options.items,
          label: options.label,
          onInputValue: (value) => options.onInputValue(value),
          onOpenChange: (open) => options.onOpenChange(open),
          onPicked: (value) => options.onPicked(value),
          onQuery: (value) => options.onQuery(value),
          open: options.open,
          placeholder: options.placeholder,
          query: options.query,
          searchLabel: options.searchLabel ?? searchLabelFor(options.label),
          searchPlaceholder: options.searchPlaceholder,
          newItemFields: options.newItemFields,
          useRowLabel: (query) => newLabelFor(options.label, query),
          value: options.value,
        })
      )
    );

  return h.div.class("flex flex-col").children(
    row
      ? trigger
      : h.label
          .class("mb-1.5 text-sm leading-snug font-semibold text-foreground")
          .children(options.label),
    row
      ? null
      : PickerFieldTrigger(h, {
          id: options.id,
          label: options.label,
          onOpen: options.onOpenChange(true),
          placeholder: options.placeholder,
          text: current?.label ?? options.value ?? "",
        }),
    sheet
  );
};

const rowPopupOffset = 17;

const PickerComboboxPopover = <Msg>(
  h: Html.H<Msg>,
  options: PickerComboboxOptions<Msg>
) => {
  const row = options.look === "row";

  const baseId = options.id ?? "picker-combobox";

  const searchPlaceholderText =
    options.searchPlaceholder ??
    options.searchLabel ??
    searchLabelFor(options.label);

  const queryText = options.open ? options.query : (options.value ?? "");

  const trimmedQuery = Str.trim(queryText);

  const query = Str.toLowerCase(trimmedQuery);

  const useItem: PickerComboboxItem<Msg> | null =
    query !== "" &&
    !Arr.some(options.items, (item) => Str.toLowerCase(item.label) === query)
      ? { label: trimmedQuery, value: trimmedQuery }
      : null;

  const allItems: readonly PickerComboboxItem<Msg>[] =
    useItem === null ? options.items : [...options.items, useItem];

  const richByValue = new Map(
    Arr.map(options.items, (item) => [item.value, item] as const)
  );

  const messageId = pickerRowMessageId(options.id);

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
      items: Arr.map(allItems, (item) => pickerOptionKitItem(item, true)),
      open: options.open,
      placeholder: options.placeholder,
      sideOffset: row ? rowPopupOffset : undefined,
      topLayer: true,
      value: options.value,
      disabled: row && options.locked === true ? true : undefined,
    },
    view: (combobox) => {
      const list = ComboboxList(h, combobox).children(
        Arr.flatMap(pickerOptionRuns(combobox.items), (run) => {
          const entries = Arr.map(run.items, (item) => {
            const { value } = item;

            const rich = richByValue.get(value);

            const isUseItem =
              useItem !== null && value === trimmedQuery && rich === undefined;

            const selected = !isUseItem && value === options.value;

            const comboboxItem = ComboboxItem(h, combobox, {
              size: "touch",
              value: item.value,
            });

            const labelledItem = isUseItem
              ? comboboxItem.attr(
                  "aria-label",
                  newLabelFor(options.label, trimmedQuery)
                )
              : comboboxItem
                  .attr(
                    "aria-describedby",
                    rich?.description === undefined
                      ? undefined
                      : pickerOptionDescriptionId(baseId, value)
                  )
                  .attr("aria-label", `${options.label} ${item.label}`);

            if (isUseItem) {
              return labelledItem.children(
                PickerOption(h, {
                  leading: LucideIcon(h, {
                    class: "text-muted-foreground size-4 shrink-0",
                    icon: Plus,
                  }),
                  title: newLabelFor(options.label, trimmedQuery),
                })
              );
            }

            if (rich === undefined) {
              return labelledItem.children(
                PickerOption(h, { selected, title: item.label })
              );
            }

            return labelledItem.children(
              PickerOption(h, {
                description: rich.description,
                descriptionId:
                  rich.description === undefined
                    ? undefined
                    : pickerOptionDescriptionId(baseId, value),
                eyebrow: rich.eyebrow,
                icon: rich.icon,
                leading: rich.leading,
                selected,
                title: item.label,
                trailing: rich.trailing,
              })
            );
          });

          return run.group === null
            ? entries
            : [
                ComboboxGroup(h, combobox, { group: run.group }).children(
                  ComboboxGroupLabel(h, combobox, {
                    group: run.group,
                  }).children(run.group),
                  ...entries
                ),
              ];
        })
      );

      const popup = ComboboxPopup(h, combobox).children(
        ComboboxEmpty(h, combobox).children(
          options.items.length === 0 ? "Nothing here yet" : "No matches"
        ),
        list
      );

      const positioned = ComboboxPositioner(h, combobox).children(popup);

      const label = ComboboxLabel(h, combobox, {
        size: row ? "row" : undefined,
      }).children(options.label);

      const control = ComboboxInputGroup(h, combobox, {
        size: row ? "bare" : "touch",
      }).children(
        ComboboxInput(h, combobox, { size: row ? "bare" : "touch" })
          .attr(
            "aria-describedby",
            row && (options.error !== undefined || options.help !== undefined)
              ? messageId
              : undefined
          )
          .attr(
            "aria-invalid",
            row && options.error !== undefined ? "true" : undefined
          )
          .attr(
            "placeholder",
            options.open && trimmedQuery === ""
              ? searchPlaceholderText
              : (options.placeholder ?? "")
          )
          .on("focus", options.onOpenChange(true)),
        options.open
          ? ComboboxClear(h, combobox)?.attr(
              "aria-label",
              `${options.label} Clear`
            )
          : null,
        ComboboxTrigger(h, combobox).attr(
          "aria-label",
          `Show ${Str.toLowerCase(options.label)} options`
        )
      );

      const rowMessage = PickerRowMessage(h, {
        error: options.error,
        help: options.help,
        id: options.id,
      });

      return h.div.class("flex flex-col").children(
        row
          ? FormRowFrame(h, {
              label,
              control,
              leading: options.leading,
              message: rowMessage ?? undefined,
              invalid: options.error !== undefined,
              locked: options.locked ?? false,
            })
          : label,
        row ? null : control,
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
