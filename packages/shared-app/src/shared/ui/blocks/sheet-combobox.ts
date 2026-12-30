import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Combobox } from "effect/ui/kit";
import { Check, Plus } from "lucide";

import {
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
} from "#ui/combobox";

import { LucideIcon } from "./lucide-icon.ts";

export interface SheetComboboxItem {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
}

export interface SheetComboboxOptions<Msg> {
  readonly id?: string | undefined;
  readonly items: readonly SheetComboboxItem[];
  readonly label: string;
  readonly onInputValue: (value: string) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onQuery: (value: string) => Msg;
  readonly open: boolean;
  readonly placeholder?: string | undefined;
  readonly query: string;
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

  const freeEntry =
    options.useRowLabel !== undefined &&
    folded !== "" &&
    !Arr.some(options.items, (item) => Str.toLowerCase(item.label) === folded)
      ? [
          {
            label: options.useRowLabel(trimmed),
            value: trimmed,
          },
        ]
      : [];

  const filtered = [...matches, ...freeEntry];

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
      items: filtered,
      open: false,
      placeholder: options.placeholder,
      value: options.value,
    },
    view: (combobox) => {
      const list = ComboboxList(h, combobox, {
        class: "max-h-68 flex-col gap-1",
      }).children(
        Arr.map(filtered, (item) => {
          const isFreeEntry =
            options.useRowLabel !== undefined &&
            item.value === trimmed &&
            !Arr.some(
              options.items,
              (original) => original.value === item.value
            );

          const at =
            folded === ""
              ? 0
              : Option.getOrElse(
                  Str.indexOf(Str.toLowerCase(item.label), folded),
                  () => 0
                );

          const selected = !isFreeEntry && item.value === options.value;

          return ComboboxItem(h, combobox, {
            size: "touch",
            value: item.value,
          })
            .attr(
              "aria-label",
              isFreeEntry
                ? (options.useRowLabel?.(trimmed) ?? item.label)
                : `${options.label} ${item.label}`
            )
            .children(
              ...(isFreeEntry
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
                  isFreeEntry
                    ? item.label
                    : [
                        Str.slice(item.label, 0, at),
                        h.span
                          .class("font-bold")
                          .children(
                            Str.slice(item.label, at, at + folded.length)
                          ),
                        Str.slice(item.label, at + folded.length),
                      ]
                ),
              selected
                ? LucideIcon(h, {
                    class: "text-foreground size-4 shrink-0",
                    icon: Check,
                  })
                : h.span.class("size-4 shrink-0"),
              ComboboxItemIndicator(h, combobox, { value: item.value })
            );
        })
      );

      const control = ComboboxInputGroup(h, combobox, {
        size: "touch",
      }).children(
        ComboboxInput(h, combobox, {
          size: "touch",
        })
          .attr("aria-label", options.searchLabel)
          .attr("placeholder", options.searchLabel)
          .on("focus", options.onOpenChange(true))
      );

      return h.div.class("flex flex-col gap-2").children(control, list);
    },
  });
};
