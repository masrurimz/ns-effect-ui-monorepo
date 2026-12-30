import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ChevronsUpDown, CornerLeftUp, Plus, Search } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import type { ShellMessages, ShellNode, ShellUser } from "./shell-types.ts";
import { isShellBranch } from "./shell-types.ts";
import { navLinkAttrs } from "./sidebar.ts";
import { UserTile } from "./workspace-switcher.ts";

interface TabScrollRect {
  readonly left: number;
  readonly right: number;
}

interface TabScrollNode {
  readonly getBoundingClientRect?: (() => TabScrollRect) | undefined;
  readonly querySelector?: (
    selector: string
  ) =>
    | { readonly getBoundingClientRect: () => TabScrollRect }
    | null
    | undefined;
  scrollLeft?: number | undefined;
}

const scrollTabIntoView = (node: TabScrollNode): void => {
  const current = node.querySelector?.('[aria-current="page"]');
  const box = node.getBoundingClientRect?.();

  if (
    current === undefined ||
    current === null ||
    box === undefined ||
    node.scrollLeft === undefined
  ) {
    return;
  }

  const rect = current.getBoundingClientRect();

  if (rect.left < box.left) {
    node.scrollLeft -= box.left - rect.left;
  } else if (rect.right > box.right) {
    node.scrollLeft += rect.right - box.right;
  }
};

const ScrollTabIntoView = Mount.make(
  "ScrollTabIntoView",
  { args: { current: Schema.NullOr(Schema.String) } },
  (node: TabScrollNode & Element, _args, changes) =>
    Stream.runForEach(changes, () =>
      Effect.sync(() => {
        scrollTabIntoView(node);
      })
    ).pipe(Effect.as(Component.noop))
);

export interface PhoneBarPlace {
  readonly current: string;
  readonly parent: string | null;
}

export interface PhoneBarUp {
  readonly href: string;
  readonly label: string | null;
  readonly page: string;
}

export interface PhoneBarOptions<Msg> {
  readonly accountHref: string;
  readonly formOnly: boolean;
  readonly messages: ShellMessages<Msg>;
  readonly place: PhoneBarPlace;
  readonly showNewTask: boolean;
  readonly tabs: readonly ShellNode[];
  readonly tabsLabel: string;
  readonly up: PhoneBarUp | null;
  readonly user: ShellUser;
}

const TabLink = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly messages: ShellMessages<Msg>;
    readonly node: ShellNode;
    readonly tabCount: number;
  }
) => {
  const { node } = options;
  const { current, href, icon, id, label } = node;
  const page = isShellBranch(node) ? node.openPage : node.page;

  const link = navLinkAttrs(
    h.a
      .key(id)
      .class(
        cn(
          "flex min-h-12.5 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 text-center text-xs leading-3.5 no-underline",
          options.tabCount < 5 && "w-18.5 min-w-16",
          options.tabCount >= 5 && "w-16 min-w-16 shrink-0",
          current
            ? "bg-brand-soft text-brand-soft-foreground font-semibold [view-transition-name:phonebar-selected]"
            : "text-foreground hover:bg-accent"
        )
      )
      .attr("aria-current", current ? "page" : undefined),
    { href, messages: options.messages, page }
  );

  return link.children(
    LucideIcon(h, { class: "size-5 shrink-0", icon }),
    h.span.class("min-h-0 w-full min-w-0 truncate").children(label)
  );
};

export const PhoneBar = <Msg>(
  h: Html.H<Msg>,
  options: PhoneBarOptions<Msg>
) => {
  const { messages } = options;

  const currentTab = Arr.findFirst(options.tabs, (node) => node.current);

  const pill =
    options.formOnly || options.tabs.length === 0
      ? null
      : h.nav
          .attr("aria-label", options.tabsLabel)
          .class(
            "bg-card shadow-float flex max-w-full min-w-0 items-center overflow-x-auto rounded-full p-1"
          )
          .onMount(
            ScrollTabIntoView({
              current: Option.getOrNull(
                Option.map(currentTab, (node) => node.id)
              ),
            })
          )
          .children(
            ...Arr.map(options.tabs, (node) =>
              TabLink(h, {
                messages,
                node,
                tabCount: options.tabs.length,
              })
            )
          );

  const newButton =
    options.showNewTask && !options.formOnly
      ? Button(h, {
          onPress: messages.onNewTask,
          size: "phone-action",
        })
          .id("new-task-btn")
          .attr("aria-label", "New task details")
          .children(
            LucideIcon(h, { class: "size-5 shrink-0", icon: Plus }),
            h.span.attr("aria-hidden", "true").children("New")
          )
      : null;

  const barRow =
    pill === null
      ? null
      : h.div
          .class(
            "relative z-10 -mb-2 flex w-full items-center justify-center gap-2.5 px-3"
          )
          .children(pill, newButton);

  const upButton =
    options.up === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              "flex min-h-11 min-w-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm text-foreground no-underline hover:bg-accent"
            )
            .attr(
              "aria-label",
              options.up.label === null ? "Up" : `Up to ${options.up.label}`
            ),
          {
            href: options.up.href,
            messages,
            page: options.up.page,
          }
        ).children(
          LucideIcon(h, { class: "size-4 shrink-0", icon: CornerLeftUp }),
          options.up.label === null
            ? null
            : h.span
                .class("min-h-0 min-w-0 max-w-28 truncate")
                .children(options.up.label)
        );

  const placeLabel =
    options.place.parent === null
      ? `${options.place.current} menu`
      : `${options.place.parent} / ${options.place.current} menu`;

  const pathButton = Button(h, {
    class: "min-h-11 min-w-0 flex-1 justify-start",
    onPress: messages.onToggleSheetMenu,
    size: "touch",
    variant: "ghost",
  })
    .id("phone-menu-trigger")
    .attr("aria-haspopup", "dialog")
    .attr("aria-label", placeLabel)
    .children(
      options.place.parent === null
        ? null
        : h.span
            .class("min-h-0 min-w-0 truncate text-sm text-muted-foreground")
            .children(options.place.parent),
      options.place.parent === null
        ? null
        : h.span
            .attr("aria-hidden", "true")
            .class("shrink-0 text-sm text-muted-foreground")
            .children("/"),
      h.span
        .class("min-h-0 shrink-0 truncate text-sm font-semibold")
        .children(options.place.current),
      LucideIcon(h, {
        class: "size-4 shrink-0 text-muted-foreground",
        icon: ChevronsUpDown,
      })
    );

  const searchButton = Button(h, {
    class: "shrink-0",
    onPress: messages.onOpenSearch("phone-search-trigger"),
    size: "touch-icon-sm",
    variant: "ghost",
  })
    .id("phone-search-trigger")
    .attr("aria-label", "Search")
    .children(LucideIcon(h, { class: "size-5 shrink-0", icon: Search }));

  const accountLink = navLinkAttrs(
    h.a
      .class(
        "flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full no-underline"
      )
      .attr("aria-label", "Account"),
    { href: options.accountHref, messages, page: "Account" }
  ).children(UserTile(h, { small: true, user: options.user }));

  const crumb = h.div
    .class(
      "relative flex min-h-13 w-full items-start gap-0.5 bg-frame px-2 pt-2 pb-[env(safe-area-inset-bottom)] text-foreground"
    )
    .children(upButton, pathButton, searchButton, accountLink);

  return h.div.class("flex w-full flex-col").children(barRow, crumb);
};
