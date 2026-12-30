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
import { ScrollEdge } from "../scroll-edge.ts";
import type { ShellMessages, ShellNode, ShellUser } from "./shell-types.ts";
import { isShellBranch } from "./shell-types.ts";
import { navLinkAttrs } from "./sidebar.ts";
import { UserTile, WorkspaceTile } from "./workspace-switcher.ts";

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
  readonly tile: "user" | "workspace" | null;
}

export interface PhoneBarUp {
  readonly href: string;
  readonly label: string;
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
          "relative flex h-12.5 min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-center no-underline",
          options.tabCount < 5 && "w-18.5 shrink grow-0",
          options.tabCount >= 5 && "w-16 shrink grow-0",
          current
            ? "text-tab-on text-brand-soft-foreground"
            : "text-caption text-foreground hover:bg-accent opacity-86"
        )
      )
      .attr("aria-current", current ? "page" : undefined),
    { href, messages: options.messages, page }
  );

  return link.children(
    current
      ? h.span
          .attr("aria-hidden", "true")
          .class(
            "absolute inset-0 rounded-full bg-brand-soft [view-transition-name:phonebar-selected]"
          )
      : null,
    LucideIcon(h, { class: "relative size-5 shrink-0", icon }),
    h.span.class("relative min-h-0 w-full min-w-0 truncate").children(label)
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
          .attr("data-phonebar-tabs", "")
          .class(
            "glass pointer-events-auto flex max-w-full min-w-0 items-center overflow-x-auto rounded-full p-1 [view-transition-name:phonebar]"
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
      ? h.span.class("pointer-events-auto flex").children(
          Button(h, {
            onPress: messages.onNewTask,
            size: "phone-action",
          })
            .id("new-task-btn")
            .attr("aria-label", "New task details")
            .children(
              LucideIcon(h, { class: "size-5.25 shrink-0", icon: Plus }),
              h.span.attr("aria-hidden", "true").children("New")
            )
        )
      : null;

  const barRow =
    pill === null
      ? null
      : h.div
          .class(
            "pointer-events-none absolute inset-x-0 bottom-full z-10 -mb-2 flex items-center justify-center gap-2.5 px-3"
          )
          .children(
            h.span.class("pointer-events-auto flex min-w-0").children(pill),
            newButton
          );

  const upButton =
    options.up === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              "flex min-h-11 min-w-11 shrink items-center gap-1.5 rounded-lg px-2 text-muted-foreground no-underline hover:bg-accent"
            )
            .attr("aria-label", `Up to ${options.up.label}`),
          {
            href: options.up.href,
            messages,
            page: options.up.page,
          }
        ).children(
          LucideIcon(h, { class: "size-4 shrink-0", icon: CornerLeftUp }),
          options.place.tile === null
            ? h.span
                .class("min-h-0 min-w-0 truncate text-up")
                .children(options.up.label)
            : null
        );

  const slash =
    options.up === null || options.place.tile !== null
      ? null
      : h.span
          .attr("aria-hidden", "true")
          .class(
            "self-center shrink-0 text-sm leading-none text-muted-foreground"
          )
          .children("/");

  const placeName = h.span
    .class("min-h-0 min-w-0 truncate text-place")
    .children(options.place.current);

  let placeTile = null;

  if (options.place.tile === "workspace") {
    placeTile = WorkspaceTile(h, { name: options.place.current, size: "xs" });
  } else if (options.place.tile === "user") {
    placeTile = UserTile(h, {
      size: "xs",
      user: { ...options.user, unverified: false },
    });
  }

  const place = options.formOnly
    ? h.span
        .class("flex min-h-11 min-w-0 items-center px-2")
        .children(placeName)
    : Button(h, {
        class: "min-w-0 shrink",
        onPress: messages.onToggleSheetMenu,
        size: "place",
        variant: "ghost",
      })
        .id("phone-menu-trigger")
        .attr("aria-haspopup", "dialog")
        .attr("aria-label", `${options.place.current} menu`)
        .children(
          placeTile,
          placeName,
          LucideIcon(h, { class: "size-4 shrink-0", icon: ChevronsUpDown })
        );

  const searchButton = Button(h, {
    class: "shrink-0",
    onPress: messages.onOpenSearch("phone-search-trigger"),
    size: "touch-icon",
    variant: "ghost",
  })
    .id("phone-search-trigger")
    .attr("aria-label", "Search")
    .children(LucideIcon(h, { class: "size-4.75 shrink-0", icon: Search }));

  const accountLink = navLinkAttrs(
    h.a
      .class(
        "flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full no-underline"
      )
      .attr("aria-label", "Account"),
    { href: options.accountHref, messages, page: "Account" }
  ).children(UserTile(h, { size: "xs", user: options.user }));

  const crumb = h.div
    .class(
      "relative flex min-h-13 w-full items-center bg-frame px-2 pt-2 pb-[env(safe-area-inset-bottom)] text-foreground"
    )
    .children(
      upButton,
      slash,
      place,
      options.formOnly
        ? null
        : h.div
            .class("ms-auto flex shrink-0")
            .children(searchButton, accountLink)
    );

  return h.div
    .attr("data-phonebar", "")
    .class("relative flex w-full flex-col")
    .children(
      barRow,
      ScrollEdge(h, {
        className: "bottom-full overflow-hidden rounded-b-dock",
        variant: "dock",
      }),
      crumb
    );
};
