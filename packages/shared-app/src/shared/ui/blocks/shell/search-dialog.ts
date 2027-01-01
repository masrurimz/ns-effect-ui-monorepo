import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Autocomplete, Dialog } from "effect/ui/kit";
import { Search, X } from "lucide";

import { cn } from "#lib/cn";
import type { AutocompleteParts } from "#ui/autocomplete";
import { Button } from "#ui/button";
import { DialogBackdrop, DialogPopup, DialogViewport } from "#ui/dialog";
import { Input, InputGroup, InputIcon } from "#ui/input";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog } from "../picker-surface.ts";
import { WorkspaceTile } from "../workspace-tile.ts";
import { NavBadgeView } from "./nav-badge.ts";
import type {
  ShellMessages,
  ShellSearchGroup,
  ShellSearchItem,
} from "./shell-types.ts";
import { badgeName } from "./shell-types.ts";

export interface SearchDialogOptions<Msg, Page = string> {
  readonly edgeToEdge?: boolean | undefined;
  readonly groups: readonly ShellSearchGroup<Page>[];
  readonly insetBottom?: number | undefined;
  readonly messages: ShellMessages<Msg, Page>;
  readonly open: boolean;
  readonly phone: boolean;
  readonly query: string;
  readonly triggerId?: string | undefined;
}

const ignorePointerEvent = (_payload: Html.PointerPayload): undefined =>
  undefined;

const ignoreDialogEvent = (): undefined => undefined;

const ignoreAutocompleteEvent = (): undefined => undefined;

const flatItems = <Page>(
  groups: readonly ShellSearchGroup<Page>[]
): readonly ShellSearchItem<Page>[] =>
  Arr.flatMap(groups, (group) => group.items);

const rowClasses = {
  desktop:
    "shrink-0 data-[highlighted]:bg-brand-soft data-[highlighted]:text-brand-soft-foreground",
  phone:
    "min-h-11.5 shrink-0 data-[highlighted]:bg-brand-soft data-[highlighted]:text-brand-soft-foreground",
} as const;

const rowBase =
  "inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-4 " +
  "text-sm leading-none font-medium whitespace-nowrap no-underline select-none " +
  "transition-[background-color,border-color,color,opacity,scale] duration-press ease-press " +
  "active:scale-(--press-scale) data-[disabled]:active:scale-100 " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&[data-loading][data-disabled]]:opacity-100 [&_svg]:size-3.75 [&_svg]:shrink-0";

const rowOption =
  "w-full justify-start gap-3 rounded-sm text-start font-normal whitespace-normal hover:bg-accent active:scale-100 focus-visible:-outline-offset-2 aria-[current]:bg-brand-soft aria-[current]:text-brand-soft-foreground aria-selected:bg-brand-soft aria-selected:text-brand-soft-foreground data-[selected]:bg-brand-soft data-[selected]:text-brand-soft-foreground";

const rowSize = "h-auto min-h-11 justify-start gap-3.25 px-3 py-1.5";

const ResultRow = <Msg, Page>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: {
    readonly item: ShellSearchItem<Page>;
    readonly phone: boolean;
  }
) => {
  const { item } = options;

  return autocomplete
    .item({
      element: h.div.class(
        cn(
          rowBase,
          rowOption,
          rowSize,
          rowClasses[options.phone ? "phone" : "desktop"]
        )
      ),
      value: item.id,
    })
    .attr(
      "aria-label",
      item.badge === undefined ? item.label : badgeName(item.label, item.badge)
    )
    .children(
      item.kind === "workspace"
        ? WorkspaceTile(h, {
            name: item.label,
            size: "sm",
            hue: item.hue,
          })
        : LucideIcon(h, { class: "size-4.5 shrink-0", icon: item.icon }),
      h.span
        .class("min-h-0 min-w-0 flex-1 break-words text-start font-semibold")
        .children(item.label),
      item.badge === undefined
        ? null
        : NavBadgeView(h, { badge: item.badge, place: "row" }),
      item.kind === "workspace"
        ? h.span
            .class("shrink-0 text-sm text-muted-foreground")
            .children("Workspace")
        : null
    );
};

const SearchBody = <Msg, Page>(
  h: Html.H<Msg>,
  options: SearchDialogOptions<Msg, Page>
) => {
  const flat = flatItems(options.groups);

  const itemById = (id: string) =>
    Option.getOrUndefined(Arr.findFirst(flat, (item) => item.id === id));

  const itemByLabel = (label: string) =>
    Option.getOrUndefined(Arr.findFirst(flat, (item) => item.label === label));

  let clear = null;

  if (options.phone) {
    clear = Button(h, {
      class: "-me-2.5",
      onPress: options.messages.onCloseSearch,
      size: "touch-icon",
      variant: "ghost",
    })
      .attr("aria-label", "Close")
      .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));
  } else if (options.query !== "") {
    clear = Button(h, {
      class: "-me-2.5",
      onPress: options.messages.onSearchQuery(""),
      size: "touch-icon",
      variant: "ghost",
    })
      .attr("aria-label", "Clear search")
      .on("mousedown", ignorePointerEvent, { preventDefault: "always" })
      .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));
  }

  const closeOnEscape = (payload: Html.KeyPayload) =>
    payload.key === "Escape" && !payload.composing
      ? options.messages.onCloseSearch
      : undefined;

  return Autocomplete(h, {
    onEmit: {
      Highlighted: ignoreAutocompleteEvent,
      RequestedClose: ignoreAutocompleteEvent,
      RequestedOpen: ignoreAutocompleteEvent,
      Settled: ignoreAutocompleteEvent,
      Updated: ({ reason, value }) => {
        if (reason === "item-press") {
          const item = itemByLabel(value);

          return item === undefined
            ? undefined
            : options.messages.onActivateSearchItem(item);
        }

        return reason === "input-change" ||
          reason === "input-clear" ||
          reason === "clear-press"
          ? options.messages.onSearchQuery(value)
          : undefined;
      },
    },
    props: {
      autoHighlight: "always",
      id: "shell-search-input",
      inline: true,
      items: Arr.flatMap(options.groups, (group) =>
        Arr.map(group.items, (item) => ({
          group: group.label,
          label: item.label,
          value: item.id,
        }))
      ),
      loopFocus: false,
      open: false,
      value: options.query,
    },
    view: (autocomplete) =>
      h.div.class("flex min-h-0 flex-col gap-2").children(
        autocomplete.inputGroup(
          InputGroup(h, { size: "sheet-search" }).children(
            InputIcon(h, { size: "sheet" }).children(
              LucideIcon(h, { class: "shrink-0", icon: Search })
            ),
            autocomplete
              .input(
                Input(h, {
                  props: { value: options.query },
                  size: "grouped",
                })
              )
              .attrs({
                "aria-label": "Go to page or action",
                placeholder: "Go to page or action",
              })
              .on("keydown", closeOnEscape),
            clear
          )
        ),
        autocomplete
          .empty(
            h.div.class(
              "empty:hidden px-4 py-6 text-center text-base text-muted-foreground"
            )
          )
          .children(
            Str.trim(options.query) === ""
              ? "No results."
              : `Nothing matches "${Str.trim(options.query)}".`
          ),
        autocomplete
          .list(
            h.div.class(
              cn(
                "flex min-h-0 flex-col gap-1 overflow-y-auto",
                options.phone ? null : "max-h-96"
              )
            )
          )
          .children(
            ...Arr.map(autocomplete.groups, (group) => {
              const key = group.key ?? "";

              return autocomplete
                .group({
                  element: h.div.key(key).class("flex flex-col"),
                  group: key,
                })
                .children(
                  autocomplete
                    .groupLabel({
                      element: h.div.class(
                        "px-2.5 pt-2.5 pb-1.5 text-label text-muted-foreground"
                      ),
                      group: key,
                    })
                    .children(key),
                  ...Arr.map(group.items, (entry) => {
                    const item = itemById(entry.value);

                    return item === undefined
                      ? h.div
                      : ResultRow(h, autocomplete, {
                          item,
                          phone: options.phone,
                        });
                  })
                );
            })
          )
      ),
  });
};

export const SearchDialog = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: SearchDialogOptions<Msg, Page>
) => {
  if (options.phone) {
    return SheetDialog(h, {
      edgeToEdge: options.edgeToEdge,
      insetBottom: options.insetBottom,
      label: "Search",
      onCancel: options.messages.onCloseSearch,
      onSwipeClose: options.messages.onCloseSearch,
      open: options.open,
    })
      .attr("data-dismissable", "false")
      .children(
        h.div
          .class("mx-auto flex w-full max-w-160 flex-col")
          .children(
            h.div
              .attr("aria-hidden", "true")
              .class("mx-auto mb-2 h-1 w-9 rounded-full bg-border"),
            SearchBody(h, options)
          )
      );
  }

  return Dialog(h, {
    onEmit: {
      RequestedClose: () => options.messages.onCloseSearch,
      RequestedOpen: ignoreDialogEvent,
      Settled: ignoreDialogEvent,
    },
    props: {
      id: "shell-search",
      open: options.open,
      triggerId: options.triggerId ?? null,
    },
    view: (dialog) => {
      const portal = dialog.portal(h.div);

      if (portal === undefined) {
        return h.div;
      }

      const popup = DialogPopup(h, dialog, {
        class: "max-w-145 gap-2",
      })
        .attr("aria-label", "Search")
        .children(SearchBody(h, options));

      return portal.children(
        DialogBackdrop(h, dialog),
        DialogViewport(h, dialog).children(popup)
      );
    },
  });
};
