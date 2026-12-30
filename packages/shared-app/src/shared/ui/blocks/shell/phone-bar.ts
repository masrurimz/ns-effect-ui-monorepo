import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { ChevronsUpDown, CornerLeftUp, Plus, Search } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import type { ShellMessages, ShellNode, ShellUser } from "./shell-types.ts";
import { isShellBranch } from "./shell-types.ts";
import { UserTile } from "./workspace-switcher.ts";

const primaryClick =
  <Msg>(toMessage: (page: string) => Msg, page: string) =>
  (payload: Html.ClickPayload): Msg | undefined =>
    payload.button === 0 &&
    !payload.ctrl &&
    !payload.meta &&
    !payload.shift &&
    !payload.alt
      ? toMessage(page)
      : undefined;

const navLinkAttrs = <Msg>(
  element: Html.Element<Msg, never, Html.Events, HTMLAnchorElement, "a">,
  options: {
    readonly href: string;
    readonly messages: ShellMessages<Msg>;
    readonly page: string;
  }
) =>
  element
    .attr("href", options.href)
    .on("click", primaryClick(options.messages.onNavigate, options.page), {
      preventDefault: true,
    });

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
          "flex min-h-12.5 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-center text-xs leading-3.5 no-underline",
          options.tabCount > 5 && "w-16 shrink-0",
          options.tabCount === 5 && "w-16 min-w-0",
          options.tabCount < 5 && "w-18.5 min-w-0",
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

  const pill =
    options.formOnly || options.tabs.length === 0
      ? null
      : h.nav
          .attr("aria-label", options.tabsLabel)
          .class(
            cn(
              "bg-card shadow-float flex min-w-0 items-center rounded-full p-1",
              options.tabs.length > 5
                ? "max-w-full overflow-x-auto"
                : "overflow-hidden"
            )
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
          class: "h-14.5 w-15 shrink-0 flex-col gap-0.5",
          onPress: messages.onNewTask,
          size: "touch",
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
