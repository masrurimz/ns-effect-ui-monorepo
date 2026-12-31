import * as Arr from "effect/Array";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Combobox } from "effect/ui/kit";
import { Plus, Search } from "lucide";

import {
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxList,
} from "#ui/combobox";

import { LucideIcon } from "./lucide-icon.ts";
import {
  PickerOption,
  pickerOptionDescriptionId,
  pickerOptionKitItem,
  pickerOptionRuns,
} from "./picker-option.ts";
import type { PickerOptionFields } from "./picker-option.ts";

export type SheetComboboxItem<Msg = never> = {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
} & PickerOptionFields<Msg>;

export interface SheetComboboxOptions<Msg> {
  readonly id?: string | undefined;
  readonly items: readonly SheetComboboxItem<Msg>[];
  readonly label: string;
  readonly onInputValue: (value: string) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onQuery: (value: string) => Msg;
  readonly open: boolean;
  /** The icon and second line of a picked value that is not in `items`. */
  readonly newItemFields?:
    | ((value: string) => PickerOptionFields<Msg>)
    | undefined;
  readonly placeholder?: string | undefined;
  readonly query: string;
  /** The search placeholder when it reads differently from the accessible name. */
  readonly searchPlaceholder?: string | undefined;
  readonly searchLabel: string;
  readonly useRowLabel?: ((query: string) => string) | undefined;
  readonly value: string | null;
}

export const SheetCombobox = <Msg>(
  h: Html.H<Msg>,
  options: SheetComboboxOptions<Msg>
) => {
  const comboboxId = options.id ?? "sheet-combobox";
  const trimmed = Str.trim(options.query);

  const inputValue = options.open
    ? options.query
    : (options.value ?? options.placeholder ?? "");

  const folded = Str.toLowerCase(trimmed);

  const matches =
    folded === ""
      ? options.items
      : Arr.filter(options.items, (item) =>
          Str.includes(Str.toLowerCase(item.label), folded)
        );

  const freeEntry: SheetComboboxItem<Msg> | null =
    options.useRowLabel !== undefined &&
    folded !== "" &&
    !Arr.some(options.items, (item) => Str.toLowerCase(item.label) === folded)
      ? {
          label: options.useRowLabel(trimmed),
          value: trimmed,
        }
      : null;

  const pickedMissing: SheetComboboxItem<Msg> | null =
    folded === "" &&
    options.value !== null &&
    !Arr.some(options.items, (item) => item.value === options.value)
      ? {
          ...options.newItemFields?.(options.value),
          label: options.value,
          value: options.value,
        }
      : null;

  let filtered = matches;

  if (pickedMissing !== null) {
    filtered = [pickedMissing, ...matches];
  } else if (freeEntry !== null) {
    filtered = [...matches, freeEntry];
  }

  const baseId = comboboxId;

  return Combobox(h, {
    key: comboboxId,
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: ({ value }) => {
        if (value === null) {
          return options.open && options.value === null
            ? undefined
            : options.onOpenChange(false);
        }

        return options.onPicked(String(value));
      },
      RequestedClose: () => options.onOpenChange(false),
      RequestedInputValue: ({ inputValue: next, reason }) => {
        if (
          reason === "input-change" ||
          reason === "input-clear" ||
          reason === "escape-key"
        ) {
          return options.onQuery(next);
        }

        return reason === "item-press" ? undefined : options.onInputValue(next);
      },
      RequestedOpen: () => options.onOpenChange(true),
      Settled: (): undefined => undefined,
    },
    props: {
      filter: "none",
      inline: true,
      inputValue,
      items: Arr.map(filtered, (item) => pickerOptionKitItem(item, true)),
      open: false,
      placeholder: options.placeholder,
      value: options.value,
    },
    view: (combobox) => {
      const list = ComboboxList(h, combobox, {
        class: "max-h-68 flex-col gap-1",
        size: "sheet",
      }).children(
        Arr.flatMap(pickerOptionRuns(filtered), (run) => {
          const entries = Arr.map(run.items, (item) => {
            const isFreeEntry =
              freeEntry !== null &&
              item.value === freeEntry.value &&
              !Arr.some(
                options.items,
                (original) => original.value === item.value
              );

            const selected = !isFreeEntry && item.value === options.value;

            return ComboboxItem(h, combobox, {
              size: "sheet",
              value: item.value,
            })
              .key(item.value)
              .attr(
                "aria-describedby",
                item.description === undefined
                  ? undefined
                  : pickerOptionDescriptionId(baseId, item.value)
              )
              .attr(
                "aria-label",
                isFreeEntry
                  ? (options.useRowLabel?.(trimmed) ?? item.label)
                  : `${options.label} ${item.label}`
              )
              .children(
                PickerOption(
                  h,
                  isFreeEntry
                    ? {
                        leading: LucideIcon(h, {
                          class: "text-muted-foreground size-4 shrink-0",
                          icon: Plus,
                        }),
                        sheet: true,
                        title: item.label,
                      }
                    : {
                        description: item.description,
                        descriptionId:
                          item.description === undefined
                            ? undefined
                            : pickerOptionDescriptionId(baseId, item.value),
                        eyebrow: item.eyebrow,
                        icon: item.icon,
                        leading: item.leading,
                        selected,
                        sheet: true,
                        title: item.label,
                        trailing: item.trailing,
                      }
                )
              );
          });

          return run.group === null
            ? entries
            : [
                ComboboxGroup(h, combobox, { group: run.group }).children(
                  ComboboxGroupLabel(h, combobox, {
                    group: run.group,
                    size: "sheet",
                  }).children(run.group),
                  ...entries
                ),
              ];
        })
      );

      const control = ComboboxInputGroup(h, combobox, {
        size: "sheet-search",
      }).children(
        h.span
          .class("ms-3.5 me-2.5 inline-flex shrink-0 text-muted-foreground")
          .attr("aria-hidden", "true")
          .children(
            LucideIcon(h, { class: "size-[18px] shrink-0", icon: Search })
          ),
        ComboboxInput(h, combobox, {
          size: "sheet-search",
        })
          .attr("aria-label", options.searchLabel)
          .attr("placeholder", options.searchPlaceholder ?? options.searchLabel)
          .on("focus", options.onOpenChange(true))
      );

      return h.div.class("flex flex-col gap-1.5").children(control, list);
    },
  });
};
