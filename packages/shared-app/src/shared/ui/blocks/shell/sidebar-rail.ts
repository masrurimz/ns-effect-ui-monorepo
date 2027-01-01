import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";
import { PanelLeftOpen, Search } from "lucide";

import { cn } from "#lib/cn";
import type { HueClass } from "#lib/hue";
import { Button } from "#ui/button";
import { PopoverPositioner } from "#ui/popover";

import { LucideIcon } from "../lucide-icon.ts";
import { WorkspaceTile } from "../workspace-tile.ts";
import { NavBadgeView } from "./nav-badge.ts";
import { badgeName, isShellBranch } from "./shell-types.ts";
import type {
  ShellBranch,
  ShellGroup,
  ShellLeaf,
  ShellMessages,
  ShellNode,
  ShellTone,
  ShellUser,
} from "./shell-types.ts";
import {
  currentLeafIdOf,
  scrollArea,
  WorkspaceSwitcher,
} from "./sidebar-chrome.ts";
import { navLinkAttrs, pressLook, selectedMark } from "./sidebar-link.ts";
import { UserTile } from "./workspace-switcher.ts";
import type { SwitcherContentOptions } from "./workspace-switcher.ts";

const toneLooks = {
  "nav-1": "bg-nav-1 text-nav-foreground",
  "nav-2": "bg-nav-2 text-nav-foreground",
  "nav-3": "bg-nav-3 text-nav-foreground",
} as const;

const ignoreSettled = (): undefined => undefined;

const bandNameClasses = [
  "[view-transition-name:rail-stack-0]",
  "[view-transition-name:rail-stack-1]",
  "[view-transition-name:rail-stack-2]",
  "[view-transition-name:rail-stack-3]",
] as const;

const collectLeaves = <Page>(
  node: ShellNode<Page>
): readonly ShellLeaf<Page>[] =>
  isShellBranch(node)
    ? Arr.flatMap(node.children, (child) => collectLeaves(child))
    : [node];

const currentLeafOf = <Page>(node: ShellNode<Page>): ShellLeaf<Page> | null => {
  if (!isShellBranch(node)) {
    return node.current ? node : null;
  }

  const found = Arr.findFirst(node.children, (child) => child.current);

  if (Option.isNone(found)) {
    return null;
  }

  return currentLeafOf(found.value);
};

interface RailNodeOptions<Msg, Page = string> {
  readonly compact: boolean;
  readonly messages: ShellMessages<Msg, Page>;
  readonly railStackOpenId: string | null;
  readonly touchTargets: boolean;
}

const railCurrentLooks = {
  compactCurrent: "font-semibold text-nav-foreground",
  compactIdle: "text-foreground hover:bg-accent",
  wideCurrent: "font-bold text-nav-foreground",
  wideIdle: "text-foreground hover:bg-accent",
} as const;

const RailLeafLink = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: RailNodeOptions<Msg, Page> & { readonly leaf: ShellLeaf<Page> }
) => {
  const { leaf } = options;
  const { compact } = options;

  let badgeText: string | undefined;

  if (leaf.badge?.kind === "dot") {
    badgeText = "needs attention";
  } else if (leaf.badge !== undefined) {
    badgeText = `${leaf.badge.count} ${leaf.badge.word}`;
  }

  let ariaLabel: string | undefined;

  if (badgeText !== undefined) {
    ariaLabel = `${leaf.label}, ${badgeText}`;
  } else if (compact) {
    ariaLabel = leaf.label;
  }

  let lookKey: keyof typeof railCurrentLooks = "wideIdle";

  if (compact) {
    lookKey = leaf.current ? "compactCurrent" : "compactIdle";
  } else if (leaf.current) {
    lookKey = "wideCurrent";
  }

  const currentLook = railCurrentLooks[lookKey];

  const link = navLinkAttrs(
    h.a
      .class(
        compact
          ? `relative grid h-11 w-13 shrink-0 place-items-center rounded-md no-underline ${pressLook} ${currentLook}`
          : `relative flex h-13.5 w-18 shrink-0 flex-col items-center justify-center gap-0.75 rounded-md text-caption no-underline ${pressLook} ${currentLook}`
      )
      .attr("aria-current", leaf.current ? "page" : undefined)
      .attr("aria-label", ariaLabel),
    {
      href: leaf.href,
      messages: options.messages,
      page: leaf.page,
      projectId: leaf.projectId,
    }
  );

  return link.children(
    leaf.current ? selectedMark(h) : null,
    h.span.class("relative flex shrink-0").children(
      leaf.tileHue === undefined
        ? LucideIcon(h, { class: "size-5 shrink-0", icon: leaf.icon })
        : WorkspaceTile(h, {
            hue: leaf.tileHue,
            name: leaf.label,
            size: "xs",
          }),
      leaf.badge === undefined
        ? null
        : NavBadgeView(h, { badge: leaf.badge, place: "corner" })
    ),
    h.span
      .class(
        compact
          ? "sr-only"
          : "relative min-h-0 max-w-full truncate tracking-tighter"
      )
      .children(leaf.label)
  );
};

const RailStack = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: RailNodeOptions<Msg, Page> & { readonly branch: ShellBranch<Page> }
) => {
  const { branch } = options;
  const current = currentLeafOf(branch);
  const open = options.railStackOpenId === branch.id;

  if (current === null) {
    return RailLeafLink(h, {
      ...options,
      leaf: {
        current: false,
        href: branch.href,
        icon: branch.icon,
        id: branch.id,
        label: branch.label,
        page: branch.openPage,
        badge: branch.badge,
        projectId: branch.projectId,
        tone: null,
      },
    });
  }

  const bands: {
    readonly label: string;
    readonly tone: Exclude<ShellTone, null>;
  }[] = [];

  let pathNode: ShellNode<Page> = branch;

  while (isShellBranch(pathNode)) {
    bands.push({
      label: pathNode.label,
      tone: pathNode.tone ?? (bands.length === 0 ? "nav-1" : "nav-2"),
    });

    const next: Option.Option<ShellNode<Page>> = Arr.findFirst(
      pathNode.children,
      (child) => child.current
    );

    if (Option.isNone(next)) {
      break;
    }

    pathNode = next.value;
  }

  const tile = options.compact
    ? h.span
        .class(
          "relative grid h-11 w-13 shrink-0 place-items-center rounded-md text-nav-foreground"
        )
        .children(
          selectedMark(h),
          LucideIcon(h, {
            class: "relative size-5 shrink-0",
            icon: current.icon,
          })
        )
    : h.span
        .class("relative block w-18 shrink-0")
        .style({ height: `${54 + bands.length * 25}px` })
        .children(
          ...Arr.map(bands, (band, index) =>
            h.span
              .attr("aria-hidden", "true")
              .class(
                cn(
                  "absolute inset-x-0 top-[var(--band-top)] bottom-0 flex justify-center rounded-md pt-1.5",
                  toneLooks[band.tone],
                  bandNameClasses[index] ?? ""
                )
              )
              .style({ "--band-top": `${index * 25}px` })
              .children(
                h.span
                  .class("min-h-0 max-w-full truncate px-1 text-caption")
                  .children(band.label)
              )
          ),
          h.span
            .class(
              "absolute inset-x-0 bottom-0 flex h-13.5 flex-col items-center justify-center gap-0.75 rounded-md bg-nav-3 text-nav-foreground [view-transition-name:rail-stack-top]"
            )
            .children(
              LucideIcon(h, { class: "size-5 shrink-0", icon: current.icon }),
              h.span
                .class(
                  "min-h-0 max-w-full truncate text-caption font-bold tracking-tighter"
                )
                .children(current.label)
            )
        );

  const rows = Arr.map(collectLeaves(branch), (leaf) =>
    navLinkAttrs(
      h.a
        .class(
          `flex min-w-0 items-center gap-2 rounded-sm px-3 text-sm no-underline ${pressLook} ${options.touchTargets ? "min-h-11" : "min-h-9"} ${leaf.current ? "bg-nav-3 font-semibold text-nav-foreground" : "text-foreground hover:bg-accent"}`
        )
        .attr("aria-current", leaf.current ? "page" : undefined)
        .attr(
          "aria-label",
          leaf.badge === undefined
            ? undefined
            : badgeName(leaf.label, leaf.badge)
        ),
      {
        href: leaf.href,
        messages: options.messages,
        page: leaf.page,
        projectId: leaf.projectId,
      }
    ).children(
      LucideIcon(h, {
        class: `size-4 shrink-0 ${leaf.current ? "" : "text-muted-foreground"}`,
        icon: leaf.icon,
      }),
      h.span.class("min-h-0 min-w-0 flex-1 truncate").children(leaf.label),
      leaf.badge === undefined
        ? null
        : NavBadgeView(h, { badge: leaf.badge, place: "row" })
    )
  );

  return Popover(h, {
    key: `rail-stack-${branch.id}`,
    onEmit: {
      RequestedClose: () => options.messages.onCloseRailStack,
      RequestedOpen: () => options.messages.onOpenRailStack(branch.id),
      Settled: ignoreSettled,
    },
    props: {
      align: "start",
      open,
      side: "inline-end",
      sideOffset: 8,
      topLayer: true,
    },
    view: (popover) =>
      h.div.class("relative flex flex-col items-center").children(
        popover
          .trigger({
            element: Button(h, {
              class: "shrink-0",
              size: "bare-tile",
              variant: "bare",
            })
              .id(`shell-rail-stack-${branch.id}`)
              .attr("aria-current", open ? undefined : "page")
              .attr("aria-label", `${branch.label} pages`),
            openOnHover: true,
          })
          .children(tile),
        popover
          .portal(h.div)
          ?.children(
            PopoverPositioner(h, popover).children(
              popover
                .popup(
                  h.div.class(
                    "relative flex w-54 origin-[var(--transform-origin)] flex-col gap-0.5 rounded-xl bg-popover p-1.5 text-popover-foreground shadow-float transition-[opacity,scale] duration-fast ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[instant]:duration-0"
                  )
                )
                .children(
                  popover
                    .title(
                      h.h2.class(
                        "m-0 px-2 pt-1 pb-1.5 text-xs leading-4 font-semibold text-muted-foreground"
                      )
                    )
                    .children(branch.label),
                  ...rows
                )
            )
          )
      ),
  });
};

const RailNode = <Msg, Page = string>(
  h: Html.H<Msg>,
  node: ShellNode<Page>,
  options: RailNodeOptions<Msg, Page>
) =>
  isShellBranch(node)
    ? RailStack(h, { ...options, branch: node })
    : RailLeafLink(h, { ...options, leaf: node });

export interface SidebarRailOptions<Msg, Page = string> {
  readonly accountHref: string;
  readonly accountPage: Page;
  readonly back: boolean;
  readonly compact: boolean;
  readonly groups: readonly ShellGroup<Page>[];
  readonly hue: HueClass;
  readonly kind: string;
  readonly messages: ShellMessages<Msg, Page>;
  readonly name: string;
  readonly railStackOpenId: string | null;
  readonly switcher: SwitcherContentOptions<Msg>;
  readonly tile?: "user" | "workspace" | undefined;
  readonly touchTargets: boolean;
  readonly user: ShellUser | null;
  readonly workspaceOpen: boolean;
}

export const SidebarRail = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: SidebarRailOptions<Msg, Page>
) => {
  const { compact, messages } = options;

  const workspaceControl =
    options.user === null
      ? h.div
          .class("flex shrink-0 flex-col items-center")
          .children(WorkspaceTile(h, { hue: options.hue, name: options.name }))
      : WorkspaceSwitcher(h, {
          buttonClassName: `shrink-0 justify-center ${compact ? "min-h-11 w-11" : "min-h-12"}`,
          buttonVariant: "bare",
          hue: options.hue,
          messages,
          name: options.name,
          open: options.workspaceOpen,
          popupKind: "switcher-rail",
          side: "inline-end",
          sideOffset: 8,
          switcher: options.switcher,
          tile: options.tile ?? "workspace",
          user: options.user,
          wrapperClassName: "flex shrink-0 flex-col items-center",
        });

  const footerLink =
    options.user === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              "relative mt-auto grid min-h-11 min-w-11 shrink-0 place-items-center no-underline"
            )
            .attr("aria-label", "Account"),
          { href: options.accountHref, messages, page: options.accountPage }
        ).children(UserTile(h, { user: options.user }));

  return h.nav
    .attr("aria-label", options.kind)
    .class(
      `flex h-full min-h-0 shrink-0 flex-col items-center overflow-hidden bg-frame text-foreground ${compact ? "w-16 gap-0 px-1 py-1" : "w-20 gap-1 px-1 py-2"}`
    )
    .children(
      Button(h, {
        onPress: messages.onToggleSidebar,
        size: "touch-icon",
        variant: "ghost",
      })
        .id("shell-sidebar-toggle")
        .attr("aria-label", "Open sidebar")
        .children(
          LucideIcon(h, { class: "size-4.5 shrink-0", icon: PanelLeftOpen })
        ),
      workspaceControl,
      Button(h, {
        onPress: messages.onOpenSearch("shell-search-trigger"),
        size: "touch-icon",
        variant: "ghost",
      })
        .id("shell-search-trigger")
        .attr("aria-label", "Go to page or action")
        .children(
          LucideIcon(h, {
            class: "size-5 shrink-0",
            icon: Search,
          })
        ),
      scrollArea(h, {
        children: Arr.map(options.groups, (group) =>
          h.div
            .key(group.label ?? "pages")
            .class(`flex flex-col items-center ${compact ? "gap-0" : "gap-1"}`)
            .children(
              ...Arr.map(group.items, (node) =>
                h.div
                  .key(node.id)
                  .class("flex flex-col items-center")
                  .children(
                    RailNode(h, node, {
                      compact,
                      messages,
                      railStackOpenId: options.railStackOpenId,
                      touchTargets: options.touchTargets,
                    })
                  )
              )
            )
        ),
        current: currentLeafIdOf(options.groups),
        innerClassName: `edge-timeline flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto ${compact ? "gap-0" : "gap-3"}`,
        outerClassName:
          "edge-scroll-scope relative flex min-h-0 w-full flex-1 flex-col",
      }),
      footerLink
    );
};
