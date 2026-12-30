import * as Str from "effect/String";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import type { ShellMode } from "../../../device/shell-mode.ts";
import { MenuSheet } from "./menu-sheet.ts";
import type { MenuSheetOptions } from "./menu-sheet.ts";
import { PhoneBar } from "./phone-bar.ts";
import type { PhoneBarOptions } from "./phone-bar.ts";
import { SearchDialog } from "./search-dialog.ts";
import type { SearchDialogOptions } from "./search-dialog.ts";
import type { ShellMessages } from "./shell-types.ts";
import { SidebarOpen, SidebarRail } from "./sidebar.ts";
import type { SidebarOpenOptions, SidebarRailOptions } from "./sidebar.ts";
import { WorkspaceSheet } from "./workspace-switcher.ts";
import type { WorkspaceSheetOptions } from "./workspace-switcher.ts";

export type { MenuSheetOptions } from "./menu-sheet.ts";
export type { PhoneBarOptions } from "./phone-bar.ts";
export type { SearchDialogOptions } from "./search-dialog.ts";

export interface ShellOptions<Msg> {
  readonly body: Html.Element<Msg> | View.Child<Msg> | View.Text;
  readonly escapeMessage: Msg | null;
  readonly hueClass: string;
  readonly keyboardOpen: boolean;
  readonly menuSheet: MenuSheetOptions<Msg>;
  readonly messages: ShellMessages<Msg>;
  readonly mode: ShellMode;
  readonly openSidebar: SidebarOpenOptions<Msg> | null;
  readonly phoneBar: PhoneBarOptions<Msg> | null;
  readonly railSidebar: SidebarRailOptions<Msg> | null;
  readonly searchDialog: SearchDialogOptions<Msg>;
  readonly workspaceSheet: WorkspaceSheetOptions<Msg>;
}

export const Shell = <Msg>(h: Html.H<Msg>, options: ShellOptions<Msg>) => {
  const { messages, mode } = options;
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

  const panelClasses =
    mode === "bar"
      ? "relative min-h-0 flex-1 overflow-y-auto bg-background"
      : "relative m-2 min-h-0 min-w-0 flex-1 overflow-y-auto rounded-panel bg-background";

  const barVisible =
    mode === "bar" && options.phoneBar !== null && !options.keyboardOpen;

  const panel = h.div
    .id("shell-panel")
    .class(panelClasses)
    .children(
      options.body,
      barVisible
        ? h.div.attr("aria-hidden", "true").class("h-32 shrink-0")
        : null
    );

  let frame;

  if (mode === "open" && options.openSidebar !== null) {
    frame = h.div
      .class("flex h-full w-full min-w-0 flex-1")
      .children(
        h.div
          .class("w-66 shrink-0")
          .children(SidebarOpen(h, options.openSidebar)),
        panel
      );
  } else if (mode === "rail" && options.railSidebar !== null) {
    frame = h.div
      .class("flex h-full w-full min-w-0 flex-1")
      .children(
        h.div.class("shrink-0").children(SidebarRail(h, options.railSidebar)),
        panel
      );
  } else if (mode === "over" && options.openSidebar !== null) {
    frame = h.div.class("relative flex h-full w-full flex-col").children(
      panel,
      h.div.class("absolute inset-0 z-40").children(
        Button(h, {
          class: "h-full w-full",
          onPress: messages.onCloseOver,
          variant: "bare",
        }).attr("aria-label", "Close sidebar"),
        h.div
          .class(
            "absolute start-2 top-2 bottom-2 z-50 w-66 max-w-[calc(100vw-1rem)] overflow-hidden rounded-panel shadow-float"
          )
          .children(SidebarOpen(h, options.openSidebar))
      )
    );
  } else {
    frame = h.div.class("flex h-full w-full flex-col").children(panel);
  }

  return h.div
    .class(
      `relative flex h-full w-full flex-col overflow-hidden bg-frame text-foreground ${options.hueClass}`
    )
    .on("keydown", keydown, { preventDefault: true })
    .children(
      skipLink,
      frame,
      barVisible && options.phoneBar !== null
        ? h.div
            .class("absolute inset-x-0 bottom-0 z-30")
            .children(PhoneBar(h, options.phoneBar))
        : null,
      MenuSheet(h, options.menuSheet),
      SearchDialog(h, options.searchDialog),
      mode === "bar"
        ? WorkspaceSheet(h, options.workspaceSheet)
        : h.div.class("hidden")
    );
};
