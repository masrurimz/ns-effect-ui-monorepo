import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Search, X } from "lucide";

import { Button } from "#ui/button";
import { DialogBackdrop, DialogPopup, DialogViewport } from "#ui/dialog";
import { Input, InputGroup, InputIcon } from "#ui/input";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog } from "../picker-surface.ts";
import type {
  ShellMessages,
  ShellSearchGroup,
  ShellSearchItem,
} from "./shell-types.ts";
import { searchGroupsMatching } from "./shell-types.ts";
import { WorkspaceTile } from "./workspace-switcher.ts";

export interface SearchDialogOptions<Msg, Page = string> {
  readonly activeIndex: number;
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

const optionId = <Page>(item: ShellSearchItem<Page>): string =>
  `search-option-${item.id}`;

const flatItems = <Page>(
  groups: readonly ShellSearchGroup<Page>[]
): readonly ShellSearchItem<Page>[] =>
  Arr.flatMap(groups, (group) => group.items);

const searchKeydown =
  <Msg, Page>(
    messages: ShellMessages<Msg, Page>,
    flat: readonly ShellSearchItem<Page>[],
    activeIndex: number
  ) =>
  (payload: Html.KeyPayload): Msg | undefined => {
    if (payload.key === "ArrowDown") {
      return messages.onSearchMove(1);
    }

    if (payload.key === "ArrowUp") {
      return messages.onSearchMove(-1);
    }

    if (payload.key === "Escape") {
      return messages.onCloseSearch;
    }

    if (payload.key === "Enter" && !payload.composing) {
      const item = Option.getOrUndefined(Arr.get(flat, activeIndex));

      return item === undefined
        ? undefined
        : messages.onActivateSearchItem(item);
    }

    return undefined;
  };

const ResultRow = <Msg, Page>(
  h: Html.H<Msg>,
  options: {
    readonly item: ShellSearchItem<Page>;
    readonly messages: ShellMessages<Msg, Page>;
    readonly phone: boolean;
    readonly selected: boolean;
  }
) => {
  const { item } = options;

  return Button(h, {
    class: options.phone ? "min-h-11.5 shrink-0" : "shrink-0",
    onPress: options.messages.onActivateSearchItem(item),
    size: "row",
    variant: "option",
  })
    .id(optionId(item))
    .attr("role", "option")
    .attr("aria-selected", options.selected ? "true" : "false")
    .attr("aria-label", item.label)
    .attr("tabindex", "-1")
    .children(
      item.kind === "workspace"
        ? WorkspaceTile(h, {
            name: item.label,
            size: "sm",
            hue: item.hue,
          })
        : LucideIcon(h, { class: "size-4.5 shrink-0", icon: item.icon }),
      h.span
        .class("min-h-0 min-w-0 flex-1 truncate text-start font-semibold")
        .children(item.label),
      item.kind === "workspace"
        ? h.span
            .class("shrink-0 text-sm text-muted-foreground")
            .children("Workspace")
        : null
    );
};

const ResultsList = <Msg, Page>(
  h: Html.H<Msg>,
  options: {
    readonly activeId: string | undefined;
    readonly groups: readonly ShellSearchGroup<Page>[];
    readonly messages: ShellMessages<Msg, Page>;
    readonly phone: boolean;
    readonly query: string;
  }
) => {
  const flat = flatItems(options.groups);

  const sections = Arr.map(options.groups, (group) =>
    h.div
      .key(group.label)
      .attr("role", "group")
      .attr("aria-label", group.label)
      .class("flex flex-col")
      .children(
        h.p
          .attr("aria-hidden", "true")
          .class("m-0 px-2.5 pt-2.5 pb-1.5 text-label text-muted-foreground")
          .children(group.label),
        ...Arr.map(group.items, (item) =>
          ResultRow(h, {
            item,
            messages: options.messages,
            phone: options.phone,
            selected:
              options.activeId !== undefined && item.id === options.activeId,
          })
        )
      )
  );

  const pieces =
    flat.length === 0
      ? [
          h.p
            .attr("role", "status")
            .class("px-4 py-6 text-center text-base text-muted-foreground")
            .children(
              Str.trim(options.query) === ""
                ? "No results."
                : `Nothing matches "${Str.trim(options.query)}".`
            ),
        ]
      : sections;

  return h.div
    .id("shell-search-results")
    .attr("role", "listbox")
    .attr("aria-label", "Results")
    .class("flex min-h-0 flex-col gap-1 overflow-y-auto")
    .children(...pieces);
};

const SearchInputRow = <Msg, Page>(
  h: Html.H<Msg>,
  options: {
    readonly activeId: string | undefined;
    readonly flat: readonly ShellSearchItem<Page>[];
    readonly activeIndex: number;
    readonly messages: ShellMessages<Msg, Page>;
    readonly phone: boolean;
    readonly query: string;
  }
) => {
  const input = Input(h, {
    onUpdate: ({ value }) => options.messages.onSearchQuery(value),
    props: { value: options.query },
    size: "grouped",
  })
    .id("shell-search-input")
    .attrs({
      "aria-activedescendant": options.activeId,
      "aria-controls": "shell-search-results",
      "aria-expanded": "true",
      "aria-label": "Search or jump to",
      placeholder: "Search or jump to",
      role: "combobox",
    })
    .on(
      "keydown",
      searchKeydown(options.messages, options.flat, options.activeIndex),
      { preventDefault: true }
    );

  let clear = null;

  if (options.phone) {
    clear = Button(h, {
      onPress: options.messages.onCloseSearch,
      size: "touch-icon",
      variant: "ghost",
    })
      .attr("aria-label", "Close")
      .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));
  } else if (options.query !== "") {
    clear = Button(h, {
      onPress: options.messages.onSearchQuery(""),
      size: "touch-icon",
      variant: "ghost",
    })
      .attr("aria-label", "Clear search")
      .on("mousedown", ignorePointerEvent, { preventDefault: "always" })
      .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));
  }

  return InputGroup(h, { size: "search" }).children(
    InputIcon(h).children(
      LucideIcon(h, { class: "size-4 shrink-0", icon: Search })
    ),
    input,
    clear
  );
};

const SearchBody = <Msg, Page>(
  h: Html.H<Msg>,
  options: SearchDialogOptions<Msg, Page>
) => {
  const groups = searchGroupsMatching(options.groups, options.query);
  const flat = flatItems(groups);

  const activeItem =
    options.activeIndex >= 0
      ? Option.getOrUndefined(Arr.get(flat, options.activeIndex))
      : undefined;

  return h.div.class("flex min-h-0 flex-col gap-2").children(
    SearchInputRow(h, {
      activeId: activeItem === undefined ? undefined : optionId(activeItem),
      activeIndex: options.activeIndex,
      flat,
      messages: options.messages,
      phone: options.phone,
      query: options.query,
    }),
    ResultsList(h, {
      activeId: activeItem === undefined ? undefined : activeItem.id,
      groups,
      messages: options.messages,
      phone: options.phone,
      query: options.query,
    })
  );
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
