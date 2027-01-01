import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { ChevronsUpDown, Search } from "lucide";

import type { HueClass } from "#lib/hue";
import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import { SheetDialog } from "../picker-surface.ts";
import { WorkspaceTile } from "../workspace-tile.ts";
import { isShellBranch } from "./shell-types.ts";
import type {
  ShellGroup,
  ShellMessages,
  ShellNode,
  ShellUser,
} from "./shell-types.ts";
import { ShellTree } from "./sidebar-rows.ts";
import { UserTile } from "./workspace-switcher.ts";

export interface MenuSheetOptions<Msg, Page = string> {
  readonly edgeToEdge?: boolean | undefined;
  readonly groups: readonly ShellGroup<Page>[];
  readonly insetBottom?: number | undefined;
  readonly kind: string;
  readonly messages: ShellMessages<Msg, Page>;
  readonly name: string;
  readonly open: boolean;
  readonly hue: HueClass;
  readonly tile: "user" | "workspace";
  readonly user: ShellUser | null;
}

const nodeWithoutCurrent = <Page>(node: ShellNode<Page>): ShellNode<Page> =>
  isShellBranch(node)
    ? {
        ...node,
        children: Arr.map(node.children, nodeWithoutCurrent),
        current: false,
      }
    : { ...node, current: false };

export const MenuSheet = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: MenuSheetOptions<Msg, Page>
) =>
  SheetDialog(h, {
    edgeToEdge: options.edgeToEdge,
    insetBottom: options.insetBottom,
    label: "Menu",
    onCancel: options.messages.onCloseSheetMenu,
    onSwipeClose: options.messages.onCloseSheetMenu,
    open: options.open,
  })
    .attr("data-dismissable", "false")
    .children(
      h.div.class("mx-auto flex w-full max-w-160 flex-col gap-2").children(
        options.user === null
          ? h.div
              .class("flex min-h-14 w-full shrink-0 items-center gap-3 px-3")
              .children(
                WorkspaceTile(h, { name: options.name, hue: options.hue }),
                h.span
                  .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
                  .children(
                    h.span
                      .class(
                        "min-h-0 truncate text-xs leading-4 font-medium text-muted-foreground"
                      )
                      .children(options.kind),
                    h.span
                      .class("min-h-0 truncate text-name")
                      .children(options.name)
                  )
              )
          : Button(h, {
              class: "min-h-14 w-full shrink-0",
              onPress: options.messages.onOpenWorkspaceSwitcher,
              size: "header",
              variant: "ghost",
            })
              .attr("aria-label", options.name)
              .children(
                options.tile === "user"
                  ? UserTile(h, { user: options.user })
                  : WorkspaceTile(h, {
                      name: options.name,
                      hue: options.hue,
                    }),
                h.span
                  .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
                  .children(
                    h.span
                      .class(
                        "min-h-0 truncate text-xs leading-4 font-medium text-muted-foreground"
                      )
                      .children(options.kind),
                    h.span
                      .class("min-h-0 truncate text-name")
                      .children(options.name)
                  ),
                LucideIcon(h, {
                  class: "size-4 shrink-0 text-muted-foreground",
                  icon: ChevronsUpDown,
                })
              ),
        Button(h, {
          class: "shrink-0",
          onPress: options.messages.onOpenSearch("phone-menu-trigger"),
          size: "search-row-sheet",
          variant: "field-soft",
        }).children(
          LucideIcon(h, {
            class: "shrink-0 text-muted-foreground",
            icon: Search,
          }),
          h.span
            .class(
              "min-h-0 flex-1 truncate text-start leading-5 font-normal text-muted-foreground"
            )
            .children("Go to page or action")
        ),
        ShellTree(h, {
          groups: options.open
            ? options.groups
            : Arr.map(options.groups, (group) => ({
                ...group,
                items: Arr.map(group.items, nodeWithoutCurrent),
              })),
          messages: options.messages,
          sheet: true,
          touchTargets: true,
        })
      )
    );
