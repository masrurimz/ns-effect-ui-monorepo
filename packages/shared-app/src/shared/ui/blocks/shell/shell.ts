import * as Effect from "effect/Effect";
import * as Str from "effect/String";
import { Component, Mount } from "effect/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { cn } from "#lib/cn";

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

const firstControlIn = (node: Element): HTMLElement | null => {
  for (let index = 0; index < node.children.length; index += 1) {
    const child = node.children.item(index);

    if (child === null) {
      continue;
    }

    if (
      child instanceof HTMLElement &&
      (child.tagName === "BUTTON" || child.tagName === "A")
    ) {
      return child;
    }

    const nested = firstControlIn(child);

    if (nested !== null) {
      return nested;
    }
  }

  return null;
};

const FocusFirstControlMountFactory = Mount.make(
  "ShellFocusFirstControl",
  { args: {} },
  (node: Element) =>
    Effect.sync(() => {
      const control = firstControlIn(node);

      if (control !== null) {
        control.focus();
      }
    })
);

const FocusFirstControlMount = FocusFirstControlMountFactory({}).pipe(
  Mount.map(() => Component.noop)
);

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

  const panelKinds = {
    bar: "relative min-h-0 flex-1 overflow-y-auto bg-background",
    barWithPlace:
      "relative min-h-0 flex-1 overflow-y-auto rounded-b-dock bg-background",
    framed:
      "relative mt-2 me-2 mb-2 min-h-0 min-w-0 flex-1 overflow-y-auto rounded-panel bg-background",
  } as const;

  let panelKind: keyof typeof panelKinds = "framed";

  if (mode === "bar") {
    panelKind = barVisible ? "barWithPlace" : "bar";
  }

  const panel = h.div
    .key("shell-panel")
    .id("shell-panel")
    .attr("inert", mode === "over" ? "" : undefined)
    .class(cn(panelKinds[panelKind], "[view-transition-name:shell-panel]"))
    .children(
      options.body,
      barVisible
        ? h.div.attr("aria-hidden", "true").class("h-29 shrink-0")
        : null
    );

  let frame;

  if (mode === "open" && openSidebar !== null) {
    frame = h.div.class("flex h-full w-full min-w-0 flex-1").children(
      h.div
        .class("w-66 shrink-0 [view-transition-name:shell-sidebar]")
        .children(
          SidebarOpen(h, {
            accountHref: openSidebar.accountHref,
            accountPage: openSidebar.accountPage,
            back: openSidebar.back,
            groups: openSidebar.groups,
            kind: openSidebar.kind,
            messages: openSidebar.messages,
            name: openSidebar.name,
            switcher: openSidebar.switcher,
            tile: openSidebar.tile,
            touchTargets: openSidebar.touchTargets,
            user: openSidebar.user,
            workspaceOpen: openSidebar.workspaceOpen,
          })
        ),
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
    frame = h.div.class("relative flex h-full w-full flex-col").children(
      panel,
      h.div
        .attr("data-shell-float", "true")
        .class("absolute inset-0 z-40")
        .children(
          h.div
            .attr("aria-hidden", "true")
            .class("absolute inset-0 bg-scrim scrim-in")
            .on("click", () => messages.onCloseOver),
          h.div
            .class(
              "absolute start-2 top-2 bottom-2 z-50 w-66 overflow-hidden rounded-panel shadow-float [view-transition-name:shell-sidebar]"
            )
            .onMount(FocusFirstControlMount)
            .children(
              SidebarOpen(h, {
                accountHref: openSidebar.accountHref,
                accountPage: openSidebar.accountPage,
                back: openSidebar.back,
                groups: openSidebar.groups,
                kind: openSidebar.kind,
                messages: openSidebar.messages,
                name: openSidebar.name,
                switcher: openSidebar.switcher,
                tile: openSidebar.tile,
                touchTargets: openSidebar.touchTargets,
                user: openSidebar.user,
                workspaceOpen: openSidebar.workspaceOpen,
              })
            )
        )
    );
  } else {
    frame = h.div.class("flex h-full w-full flex-col").children(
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
        activeIndex: searchDialog.activeIndex,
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
