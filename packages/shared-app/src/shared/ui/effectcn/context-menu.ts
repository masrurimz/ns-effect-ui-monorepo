import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { ContextMenuParts, Menu } from "effect/ui/kit";

import { cn } from "./cn.ts";
import { MenuSubTrigger } from "./menu.ts";

type MenuParts = Component.Headless.Parts<typeof Menu>;

export const ContextMenuTrigger = <Msg>(
  h: Html.H<Msg>,
  contextMenu: Pick<ContextMenuParts, "trigger">,
  options: {
    readonly class?: string | undefined;
    readonly id?: string | undefined;
  } = {}
) =>
  contextMenu.trigger(
    (options.id === undefined ? h.div : h.div.key(options.id))
      .class(
        cn(
          "focus-visible:ring-ring outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2",
          options.class
        )
      )
      .attr("id", options.id)
  );

export const ContextMenuSubTrigger = <Msg>(
  h: Html.H<Msg>,
  contextMenu: Pick<ContextMenuParts, "item">,
  submenu: Pick<MenuParts, "submenuTrigger">,
  options: {
    readonly value: string;
    readonly inset?: boolean | undefined;
    readonly class?: string | undefined;
  }
) => MenuSubTrigger(h, contextMenu, submenu, options);

export { MenuPositioner as ContextMenuPositioner } from "./menu.ts";

export { MenuPopup as ContextMenuPopup } from "./menu.ts";

export { MenuItem as ContextMenuItem } from "./menu.ts";

export { MenuLinkItem as ContextMenuLinkItem } from "./menu.ts";

export { MenuCheckboxItem as ContextMenuCheckboxItem } from "./menu.ts";

export { MenuRadioGroup as ContextMenuRadioGroup } from "./menu.ts";

export { MenuRadioItem as ContextMenuRadioItem } from "./menu.ts";

export { MenuGroup as ContextMenuGroup } from "./menu.ts";

export { MenuLabel as ContextMenuLabel } from "./menu.ts";

export { MenuSeparator as ContextMenuSeparator } from "./menu.ts";

export { MenuShortcut as ContextMenuShortcut } from "./menu.ts";
