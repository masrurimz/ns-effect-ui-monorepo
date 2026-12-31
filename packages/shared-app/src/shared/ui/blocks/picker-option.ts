import * as Str from "effect/String";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";
import { Check } from "lucide";

import { IconTile } from "./icon-tile.ts";
import { LucideIcon } from "./lucide-icon.ts";

/**
 * The second line of an option: `description` explains the choice below the
 * title, while `eyebrow` says above the title where the choice belongs. A
 * choice gets one or the other, never both.
 */
export type PickerOptionSecondLine =
  | {
      readonly description: string;
      readonly eyebrow?: undefined;
    }
  | {
      readonly description?: undefined;
      readonly eyebrow: string;
    }
  | {
      readonly description?: undefined;
      readonly eyebrow?: undefined;
    };

export type PickerOptionFields<Msg> = PickerOptionSecondLine & {
  /** The options under this heading, in render order. */
  readonly group?: string | undefined;
  /** A lucide icon in a tile at the start of the row. */
  readonly icon?: IconNode | undefined;
  /** A node at the start of the row, ahead of `icon` when both are given. */
  readonly leading?: View.Content<Msg> | undefined;
  /** Count or short text at the end of the row, ahead of the tick. */
  readonly trailing?: string | undefined;
};

export interface PickerOptionOptions<Msg> {
  readonly description?: string | undefined;
  /** The id the item's `aria-describedby` points at, for `description`. */
  readonly descriptionId?: string | undefined;
  readonly eyebrow?: string | undefined;
  /** A lucide icon in a tile at the start of the row. */
  readonly icon?: IconNode | undefined;
  /** A node at the start of the row, ahead of `icon` when both are given. */
  readonly leading?: View.Content<Msg> | undefined;
  readonly selected?: boolean | undefined;
  /** The bottom-sheet row metrics: 34px tile, option title and detail text. */
  readonly sheet?: boolean | undefined;
  readonly title: string;
  /** Count or short text at the end of the row, ahead of the tick. */
  readonly trailing?: string | undefined;
}

/**
 * One choice row: a leading tile or node, the title with its eyebrow or
 * second line, trailing text, and a tick when the choice is selected. The
 * caller owns the option semantics (role, selected state, description) and
 * puts this inside its item element.
 */
export const PickerOption = <Msg>(
  h: Html.H<Msg>,
  options: PickerOptionOptions<Msg>
) => {
  const sheet = options.sheet === true;
  const selected = options.selected === true;

  const description =
    options.description === undefined
      ? null
      : h.span
          .id(options.descriptionId ?? "")
          .class(
            sheet
              ? `truncate text-option-detail ${selected ? "text-brand-soft-foreground/85" : "text-muted-foreground"}`
              : "truncate text-detail leading-4.5 text-muted-foreground"
          )
          .children(options.description);

  let tile = options.leading ?? null;

  if (tile === null && options.icon !== undefined) {
    tile = sheet
      ? h.span
          .class(
            `grid size-8.5 shrink-0 place-items-center rounded-option-tile ${selected ? "bg-card text-brand-soft-foreground" : "bg-track text-muted-foreground"}`
          )
          .children(
            LucideIcon(h, { class: "size-4.5 shrink-0", icon: options.icon })
          )
      : IconTile(h, { icon: options.icon });
  }

  return h.div.class("flex min-w-0 flex-1 items-center gap-3").children(
    tile,
    h.span
      .class("flex min-w-0 flex-1 flex-col text-start")
      .children(
        options.eyebrow === undefined
          ? null
          : h.span
              .class("min-h-0 truncate text-xs leading-4 text-muted-foreground")
              .children(options.eyebrow),
        h.span
          .class(
            sheet
              ? "min-h-0 truncate text-option-title"
              : "min-h-0 truncate text-row-title leading-5 font-medium"
          )
          .children(options.title),
        description
      ),
    options.trailing === undefined
      ? null
      : h.span
          .class("shrink-0 text-detail leading-4.5 text-muted-foreground")
          .children(options.trailing),
    selected
      ? LucideIcon(h, {
          class: sheet ? "size-[18px] shrink-0" : "size-4 shrink-0",
          icon: Check,
        })
      : null
  );
};

export interface PickerOptionRun<Item> {
  readonly group: string | null;
  readonly items: readonly Item[];
}

/** The items in render order, run together where their group does not change. */
export const pickerOptionRuns = <
  Item extends { readonly group?: string | undefined },
>(
  items: readonly Item[]
): readonly PickerOptionRun<Item>[] => {
  const runs: { group: string | null; items: Item[] }[] = [];

  for (const item of items) {
    const group = item.group ?? null;
    const last = runs.at(-1);

    if (last !== undefined && last.group === group) {
      last.items.push(item);
    } else {
      runs.push({ group, items: [item] });
    }
  }

  return runs;
};

/** The id of an option's description node, for the item's `aria-describedby`. */
export const pickerOptionDescriptionId = (id: string, value: string): string =>
  `${id}-${Str.replace(value, /[^A-Za-z0-9_-]/gu, "-")}-description`;

interface PickerKitItemDraft {
  disabled?: boolean | undefined;
  group?: string | undefined;
  label: string;
  value: string;
}

export interface PickerKitItem {
  readonly disabled?: boolean | undefined;
  readonly group?: string | undefined;
  readonly label: string;
  readonly value: string;
}

/**
 * The plain item the kit takes (`value`, `label`, `disabled`, and `group`
 * for a combobox). Rich option fields stay with the caller and are looked
 * up by value when the row is drawn.
 */
export const pickerOptionKitItem = (
  item: PickerKitItem,
  withGroup: boolean
): PickerKitItem => {
  const kitItem: PickerKitItemDraft = {
    label: item.label,
    value: item.value,
  };

  if (item.disabled !== undefined) {
    kitItem.disabled = item.disabled;
  }

  if (withGroup && item.group !== undefined) {
    kitItem.group = item.group;
  }

  return kitItem;
};
