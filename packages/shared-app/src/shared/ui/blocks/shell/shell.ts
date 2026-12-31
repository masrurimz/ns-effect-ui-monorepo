import * as Str from "effect/String";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Drawer } from "effect/ui/kit";

import { cn } from "#lib/cn";
import {
  DrawerBackdrop,
  DrawerPopup,
  DrawerTitle,
  DrawerViewport,
} from "#ui/drawer";

import type { ShellMode } from "../../../device/shell-mode.ts";
import type { HueClass } from "../../../lib/hue.ts";
import { MenuSheet } from "./menu-sheet.ts";
import type { MenuSheetOptions } from "./menu-sheet.ts";
import { PhoneBar } from "./phone-bar.ts";
import type { PhoneBarOptions } from "./phone-bar.ts";
import { SearchDialog } from "./search-dialog.ts";
import type { SearchDialogOptions } from "./search-dialog.ts";
import type { ShellMessages } from "./shell-types.ts";
import { SidebarOpen } from "./sidebar-open.ts";
import type { SidebarOpenOptions } from "./sidebar-open.ts";
import { SidebarRail } from "./sidebar-rail.ts";
import type { SidebarRailOptions } from "./sidebar-rail.ts";
import { WorkspaceSheet } from "./workspace-switcher.ts";
import type { WorkspaceSheetOptions } from "./workspace-switcher.ts";

const ignoreDrawerEvent = (): undefined => undefined;

export type { MenuSheetOptions } from "./menu-sheet.ts";

export type { PhoneBarOptions } from "./phone-bar.ts";

export type { SearchDialogOptions } from "./search-dialog.ts";

export interface ShellOptions<Msg, Page = string> {
  readonly body: Html.Element<Msg> | View.Child<Msg> | View.Text | View.Outlet;
  readonly escapeMessage: Msg | null;
  readonly className: HueClass;
  readonly keyboardOpen: boolean;
  readonly menuSheet: MenuSheetOptions<Msg, Page>;
  readonly messages: ShellMessages<Msg, Page>;
  readonly mode: ShellMode;
  readonly openSidebar: SidebarOpenOptions<Msg, Page> | null;
  readonly phoneBar: PhoneBarOptions<Msg, Page> | null;
  readonly railSidebar: SidebarRailOptions<Msg, Page> | null;
  readonly searchDialog: SearchDialogOptions<Msg, Page>;
  readonly workspaceSheet: WorkspaceSheetOptions<Msg>;
}

const panelLooks = {
  bare: "relative min-h-0 flex-1 overflow-y-auto bg-background",
  framed:
    "relative mt-2 me-2 mb-2 min-h-0 min-w-0 flex-1 overflow-y-auto rounded-panel bg-background",
  overBar: "relative min-h-0 flex-1 scroll-pb-29 overflow-y-auto bg-background",
  overPills:
    "relative min-h-0 flex-1 scroll-pb-37 overflow-y-auto bg-background",
} as const;

const barSpacers = {
  bare: "hidden",
  framed: "hidden",
  overBar: "mb-[env(safe-area-inset-bottom)] h-29 shrink-0",
  overPills: "mb-[env(safe-area-inset-bottom)] h-37 shrink-0",
} as const;

const panelLookFor = (
  mode: ShellMode,
  bar: { readonly formOnly: boolean; readonly tabs: readonly unknown[] } | null
): keyof typeof panelLooks => {
  if (mode !== "bar") {
    return "framed";
  }

  if (bar === null) {
    return "bare";
  }

  return bar.formOnly || bar.tabs.length === 0 ? "overBar" : "overPills";
};

export const Shell = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: ShellOptions<Msg, Page>
) => {
  const {
    className,
    menuSheet,
    messages,
    mode,
    openSidebar,
    phoneBar,
    railSidebar,
    searchDialog,
    workspaceSheet,
  } = options;

  const searchTrigger =
    mode === "bar" ? "phone-search-trigger" : "shell-search-trigger";

  const keydown = (payload: Html.KeyPayload): Msg | undefined => {
    if (payload.composing || payload.repeat) {
      return undefined;
    }

    if (payload.key === "Escape") {
      return options.escapeMessage ?? undefined;
    }

    if (!payload.ctrl && !payload.meta) {
      return undefined;
    }

    const key = Str.toLowerCase(payload.key);

    if (key === "k") {
      return messages.onOpenSearch(searchTrigger);
    }

    if (key === "b") {
      return messages.onToggleSidebar;
    }

    return undefined;
  };

  const skipLink = h.a
    .attr("href", "#main-content")
    .class(
      "sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
    )
    .children("Skip to content");

  const barVisible =
    mode === "bar" && phoneBar !== null && !options.keyboardOpen;

  const look = panelLookFor(mode, barVisible ? phoneBar : null);

  const panel = h.div
    .key("shell-panel")
    .id("shell-panel")
    .class(cn(panelLooks[look], "[view-transition-name:shell-panel]"))
    .children(
      options.body,
      barVisible
        ? h.div.attr("aria-hidden", "true").class(barSpacers[look])
        : null
    );

  const openSidebarNode =
    openSidebar === null
      ? null
      : SidebarOpen(h, {
          accountHref: openSidebar.accountHref,
          accountPage: openSidebar.accountPage,
          back: openSidebar.back,
          groups: openSidebar.groups,
          hue: openSidebar.hue,
          kind: openSidebar.kind,
          messages: openSidebar.messages,
          name: openSidebar.name,
          switcher: openSidebar.switcher,
          tile: openSidebar.tile,
          touchTargets: openSidebar.touchTargets,
          user: openSidebar.user,
          workspaceOpen: openSidebar.workspaceOpen,
        });

  let frame;

  if (mode === "open" && openSidebar !== null) {
    frame = h.div
      .class("flex h-full w-full min-w-0 flex-1")
      .children(
        h.div
          .class("w-66 shrink-0 [view-transition-name:shell-sidebar]")
          .children(openSidebarNode),
        panel
      );
  } else if (mode === "rail" && railSidebar !== null) {
    frame = h.div.class("flex h-full w-full min-w-0 flex-1").children(
      h.div.class("shrink-0 [view-transition-name:shell-sidebar]").children(
        SidebarRail(h, {
          accountHref: railSidebar.accountHref,
          accountPage: railSidebar.accountPage,
          back: railSidebar.back,
          compact: railSidebar.compact,
          groups: railSidebar.groups,
          hue: railSidebar.hue,
          kind: railSidebar.kind,
          messages: railSidebar.messages,
          name: railSidebar.name,
          railStackOpenId: railSidebar.railStackOpenId,
          switcher: railSidebar.switcher,
          tile: railSidebar.tile,
          touchTargets: railSidebar.touchTargets,
          user: railSidebar.user,
          workspaceOpen: railSidebar.workspaceOpen,
        })
      ),
      panel
    );
  } else if (mode === "over" && openSidebar !== null) {
    frame = h.div.class("flex h-full w-full flex-col").children(
      panel,
      Drawer(h, {
        onEmit: {
          RequestedClose: () => messages.onCloseOver,
          RequestedOpen: ignoreDrawerEvent,
          Settled: ignoreDrawerEvent,
          Snapped: ignoreDrawerEvent,
        },
        props: {
          id: "shell-sidebar-drawer",
          open: true,
          swipeDirection: "left",
          triggerId: "shell-sidebar-toggle",
        },
        view: (drawer) => {
          const portal = drawer.portal(h.div);

          if (portal === undefined) {
            return h.div;
          }

          return portal.children(
            DrawerBackdrop(h, drawer),
            DrawerViewport(h, drawer).children(
              DrawerPopup(h, drawer, { variant: "floating" }).children(
                DrawerTitle(h, drawer, { variant: "hidden" }).children(
                  openSidebar.kind
                ),
                openSidebarNode
              )
            )
          );
        },
      })
    );
  } else {
    frame = h.div.class("relative flex h-full w-full flex-col").children(
      panel,
      barVisible && phoneBar !== null
        ? PhoneBar(h, {
            accountHref: phoneBar.accountHref,
            accountPage: phoneBar.accountPage,
            formOnly: phoneBar.formOnly,
            messages: phoneBar.messages,
            place: phoneBar.place,
            showNewTask: phoneBar.showNewTask,
            tabs: phoneBar.tabs,
            tabsLabel: phoneBar.tabsLabel,
            up: phoneBar.up,
            user: phoneBar.user,
          })
        : null
    );
  }

  return h.div
    .class(
      "relative flex h-full w-full flex-col overflow-hidden bg-frame text-foreground"
    )
    .class(className)
    .on("keydown", keydown, { preventDefault: true })
    .children(
      skipLink,
      frame,
      MenuSheet(h, {
        edgeToEdge: menuSheet.edgeToEdge,
        groups: menuSheet.groups,
        insetBottom: menuSheet.insetBottom,
        kind: menuSheet.kind,
        messages: menuSheet.messages,
        name: menuSheet.name,
        open: menuSheet.open,
        hue: menuSheet.hue,
        tile: menuSheet.tile,
        user: menuSheet.user,
      }),
      SearchDialog(h, {
        edgeToEdge: searchDialog.edgeToEdge,
        insetBottom: searchDialog.insetBottom,
        groups: searchDialog.groups,
        messages: searchDialog.messages,
        open: searchDialog.open,
        phone: searchDialog.phone,
        query: searchDialog.query,
        triggerId: searchDialog.triggerId,
      }),
      mode === "bar"
        ? WorkspaceSheet(h, {
            edgeToEdge: workspaceSheet.edgeToEdge,
            failed: workspaceSheet.failed,
            insetBottom: workspaceSheet.insetBottom,
            onCancel: workspaceSheet.onCancel,
            onOpenAccount: workspaceSheet.onOpenAccount,
            onSwitch: workspaceSheet.onSwitch,
            open: workspaceSheet.open,
            user: workspaceSheet.user,
            workspaces: workspaceSheet.workspaces,
          })
        : h.div.class("hidden")
    );
};
