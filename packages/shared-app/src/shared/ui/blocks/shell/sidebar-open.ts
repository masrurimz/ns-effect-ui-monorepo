import type { Html } from "effect/ui/html";
import { ArrowUp, ChevronsUpDown, PanelLeftClose, Search } from "lucide";

import type { HueClass } from "#lib/hue";
import { Button } from "#ui/button";
import { Kbd } from "#ui/kbd";

import { LucideIcon } from "../lucide-icon.ts";
import { WorkspaceTile } from "../workspace-tile.ts";
import type { ShellGroup, ShellMessages, ShellUser } from "./shell-types.ts";
import {
  currentLeafIdOf,
  scrollArea,
  WorkspaceSwitcher,
} from "./sidebar-chrome.ts";
import { navLinkAttrs, pressLook } from "./sidebar-link.ts";
import { ShellTree } from "./sidebar-rows.ts";
import { UserTile } from "./workspace-switcher.ts";
import type { SwitcherContentOptions } from "./workspace-switcher.ts";

export interface SidebarOpenOptions<Msg, Page = string> {
  readonly accountHref: string;
  readonly accountPage: Page;
  readonly back: {
    readonly href: string;
    readonly label: string;
    readonly page: Page;
  } | null;
  readonly groups: readonly ShellGroup<Page>[];
  readonly hue: HueClass;
  readonly kind: string;
  readonly messages: ShellMessages<Msg, Page>;
  readonly name: string;
  readonly switcher: SwitcherContentOptions<Msg>;
  readonly tile: "user" | "workspace";
  readonly touchTargets: boolean;
  readonly user: ShellUser | null;
  readonly workspaceOpen: boolean;
}

export const SidebarOpen = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: SidebarOpenOptions<Msg, Page>
) => {
  const { messages } = options;

  const workspaceText = h.span
    .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
    .children(
      h.span
        .class(
          "min-h-0 truncate text-xs leading-4 font-medium text-muted-foreground"
        )
        .children(options.kind),
      h.span.class("min-h-0 truncate text-name").children(options.name)
    );

  const workspaceControl =
    options.user === null
      ? h.div
          .class("flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5")
          .children(
            WorkspaceTile(h, { hue: options.hue, name: options.name }),
            workspaceText
          )
      : WorkspaceSwitcher(h, {
          buttonClassName: "w-full flex-1",
          buttonSize: "header-toggle",
          buttonVariant: "ghost",
          hue: options.hue,
          messages,
          name: options.name,
          open: options.workspaceOpen,
          popupKind: "switcher-open",
          side: "bottom",
          sideOffset: 10,
          switcher: options.switcher,
          text: workspaceText,
          tile: options.tile,
          user: options.user,
          wrapperClassName: "flex min-w-0 flex-1",
        });

  const searchRow = Button(h, {
    class: options.touchTargets ? "min-h-11 shrink-0" : "shrink-0",
    onPress: messages.onOpenSearch("shell-search-trigger"),
    size: "search-row",
    variant: "field",
  })
    .id("shell-search-trigger")
    .children(
      LucideIcon(h, {
        class: "size-4.5 shrink-0 text-muted-foreground",
        icon: Search,
      }),
      h.span
        .class(
          "min-h-0 flex-1 truncate text-start leading-5 font-normal text-muted-foreground"
        )
        .children("Go to page or action"),
      Kbd(h, { variant: "soft" }).attr("aria-hidden", "true").children("Ctrl K")
    );

  const backRow =
    options.back === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              `flex shrink-0 items-center gap-2.75 rounded-md px-3 text-sm text-muted-foreground no-underline hover:bg-accent hover:text-foreground ${pressLook} ${options.touchTargets ? "min-h-11" : "min-h-9.5"}`
            )
            .attr("aria-label", options.back.label),
          {
            href: options.back.href,
            messages,
            page: options.back.page,
          }
        ).children(
          LucideIcon(h, { class: "size-4.5 shrink-0", icon: ArrowUp }),
          h.span
            .class("min-h-0 min-w-0 flex-1 truncate")
            .children(options.back.label)
        );

  const footerLink =
    options.user === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              `flex min-h-13.5 shrink-0 items-center gap-2.75 rounded-md px-2.5 no-underline hover:bg-accent ${pressLook}`
            )
            .attr("aria-label", "Account"),
          { href: options.accountHref, messages, page: options.accountPage }
        ).children(
          UserTile(h, { user: options.user }),
          h.span
            .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
            .children(
              h.span
                .class("min-h-0 truncate text-name text-foreground")
                .children(options.user.name),
              h.span
                .class(
                  "min-h-0 truncate text-xs leading-4 text-muted-foreground"
                )
                .children(
                  options.user.unverified
                    ? "Confirm your email"
                    : options.user.email
                )
            ),
          LucideIcon(h, {
            class: "size-4 shrink-0 text-muted-foreground",
            icon: ChevronsUpDown,
          })
        );

  return h.nav
    .attr("aria-label", options.kind)
    .class(
      "flex h-full w-full flex-col gap-2 overflow-hidden bg-frame pe-2 ps-2.5 py-2 text-foreground"
    )
    .children(
      h.div.class("relative flex shrink-0 items-center").children(
        workspaceControl,
        h.div.class("absolute end-0 top-1.5 flex").children(
          Button(h, {
            onPress: messages.onToggleSidebar,
            size: "touch-icon",
            variant: "muted",
          })
            .id("shell-sidebar-toggle")
            .attr("aria-label", "Close sidebar")
            .children(
              LucideIcon(h, {
                class: "size-4.5 shrink-0",
                icon: PanelLeftClose,
              })
            )
        )
      ),
      searchRow,
      backRow,
      scrollArea(h, {
        children: [
          ShellTree(h, {
            groups: options.groups,
            messages,
            touchTargets: options.touchTargets,
          }),
        ],
        current: currentLeafIdOf(options.groups),
        innerClassName:
          "edge-timeline flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto",
        outerClassName:
          "edge-scroll-scope relative flex min-h-0 flex-1 flex-col",
      }),
      footerLink
    );
};
