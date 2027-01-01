import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ChevronsUpDown, CornerLeftUp, Search } from "lucide";
import type { IconNode } from "lucide";

import { cn } from "#lib/cn";
import type { HueClass } from "#lib/hue";
import { Button, ButtonLink } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import { WorkspaceTile } from "../workspace-tile.ts";
import { NavBadgeView } from "./nav-badge.ts";
import type { ShellMessages, ShellNode, ShellUser } from "./shell-types.ts";
import { isShellBranch } from "./shell-types.ts";
import { navLinkAttrs } from "./sidebar-link.ts";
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
  readonly hue: HueClass;
  readonly tile: "user" | "workspace" | null;
}

export interface PhoneBarUp<Page = string> {
  readonly href: string;
  readonly label: string;
  readonly page: Page;
  readonly projectId?: string | undefined;
}

export type PhoneBarMainAction<Msg> =
  | {
      readonly ariaLabel?: string | undefined;
      readonly href: string;
      readonly icon: IconNode;
      readonly id: string;
      readonly label: string;
    }
  | {
      readonly ariaLabel?: string | undefined;
      readonly icon: IconNode;
      readonly id: string;
      readonly label: string;
      readonly onPress: Msg;
    };

export interface PhoneBarOptions<Msg, Page = string> {
  readonly accountHref: string;
  readonly accountPage: Page;
  readonly formOnly: boolean;
  readonly mainAction: PhoneBarMainAction<Msg> | null;
  readonly messages: ShellMessages<Msg, Page>;
  readonly place: PhoneBarPlace;
  readonly tabs: readonly ShellNode<Page>[];
  readonly tabsLabel: string;
  readonly up: PhoneBarUp<Page> | null;
  readonly user: ShellUser | null;
}

const TabLink = <Msg, Page>(
  h: Html.H<Msg>,
  options: {
    readonly messages: ShellMessages<Msg, Page>;
    readonly node: ShellNode<Page>;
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
          "relative flex min-h-12 max-w-18 min-w-16 shrink-0 flex-col items-center gap-0.5 rounded-full pt-1.5 pb-1 text-center no-underline",
          current
            ? "text-tab-on text-brand-soft-foreground"
            : "text-caption text-muted-foreground hover:bg-accent"
        )
      )
      .attr("aria-current", current ? "page" : undefined)
      .attr(
        "aria-label",
        node.badge === undefined
          ? undefined
          : `${label}, ${node.badge.kind === "dot" ? "needs attention" : `${node.badge.count} ${node.badge.word}`}`
      ),
    {
      href,
      messages: options.messages,
      page,
      projectId: node.projectId,
    }
  );

  return link.children(
    h.span
      .attr("aria-hidden", "true")
      .class(
        current
          ? "absolute inset-0 rounded-full bg-brand-soft [view-transition-name:phonebar-selected]"
          : "absolute inset-0"
      ),
    h.span
      .class("relative flex shrink-0")
      .children(
        LucideIcon(h, { class: "size-5 shrink-0", icon }),
        node.badge === undefined
          ? null
          : NavBadgeView(h, { badge: node.badge, place: "corner" })
      ),
    h.span
      .class(
        "relative line-clamp-2 min-h-0 w-full min-w-0 px-1.5 leading-[13px] text-balance break-words"
      )
      .children(label)
  );
};

export const PhoneBar = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: PhoneBarOptions<Msg, Page>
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
            "tab-scroll-fade flex min-h-12 min-w-0 items-stretch overflow-x-auto rounded-full"
          )
          .onMount(
            ScrollTabIntoView({
              current: Option.getOrNull(
                Option.map(currentTab, (node) => node.id)
              ),
            })
          )
          .children(
            ...Arr.map(options.tabs, (node) => TabLink(h, { messages, node }))
          );

  const { mainAction } = options;

  const actionButton =
    mainAction !== null && !options.formOnly
      ? h.span.class("pointer-events-auto flex").children(
          "href" in mainAction
            ? ButtonLink(h, {
                href: mainAction.href,
                size: "phone-action",
              })
                .id(mainAction.id)
                .attr("aria-label", mainAction.ariaLabel ?? mainAction.label)
                .children(
                  LucideIcon(h, {
                    class: "size-5.25 shrink-0",
                    icon: mainAction.icon,
                  }),
                  h.span.attr("aria-hidden", "true").children(mainAction.label)
                )
            : Button(h, {
                onPress: mainAction.onPress,
                size: "phone-action",
              })
                .id(mainAction.id)
                .attr("aria-label", mainAction.ariaLabel ?? mainAction.label)
                .children(
                  LucideIcon(h, {
                    class: "size-5.25 shrink-0",
                    icon: mainAction.icon,
                  }),
                  h.span.attr("aria-hidden", "true").children(mainAction.label)
                )
        )
      : null;

  const barRow =
    pill === null
      ? null
      : h.div
          .class(
            "pointer-events-none absolute inset-x-0 bottom-full z-10 -mb-3 flex items-center justify-center gap-2 px-2"
          )
          .children(
            h.div
              .class(
                "glass pointer-events-auto flex min-w-0 rounded-full p-1 [view-transition-name:phonebar]"
              )
              .children(pill),
            actionButton
          );

  const upButton =
    options.up === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              "flex min-h-11 min-w-11 shrink items-center gap-1.5 rounded-lg pe-2 ps-3 text-muted-foreground no-underline hover:bg-accent"
            )
            .attr("aria-label", `Up to ${options.up.label}`),
          {
            href: options.up.href,
            messages,
            page: options.up.page,
            projectId: options.up.projectId,
          }
        ).children(
          LucideIcon(h, { class: "size-[18px] shrink-0", icon: CornerLeftUp }),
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
    placeTile = WorkspaceTile(h, {
      hue: options.place.hue,
      name: options.place.current,
      size: "xs",
    });
  } else if (options.place.tile === "user" && options.user !== null) {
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

  const accountLink =
    options.user === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              "flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full no-underline"
            )
            .attr("aria-label", "Account"),
          { href: options.accountHref, messages, page: options.accountPage }
        ).children(UserTile(h, { size: "xs", user: options.user }));

  const crumb = h.div
    .class(
      "relative flex min-h-14 w-full items-center px-2 pb-[calc(env(safe-area-inset-bottom)+4px)] text-foreground [view-transition-name:phonebar-place]"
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
    .class("absolute inset-x-0 bottom-0 z-10 flex flex-col")
    .children(
      h.div
        .attr("aria-hidden", "true")
        .class(
          cn(
            "bar-glass pointer-events-none absolute inset-x-0 bottom-0 [view-transition-name:phonebar-glass]",
            pill === null ? "-top-6" : "-top-2"
          )
        ),
      barRow,
      crumb
    );
};
