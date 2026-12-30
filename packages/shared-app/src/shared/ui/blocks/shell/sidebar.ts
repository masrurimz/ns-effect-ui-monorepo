import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { Html } from "effect/ui/html";
import {
  ArrowUp,
  ChevronRight,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";
import { Kbd } from "#ui/kbd";

import { LucideIcon } from "../lucide-icon.ts";
import type {
  ShellBranch,
  ShellGroup,
  ShellLeaf,
  ShellMessages,
  ShellNode,
  ShellUser,
} from "./shell-types.ts";
import { isShellBranch } from "./shell-types.ts";
import {
  SwitcherContent,
  UserTile,
  WorkspaceTile,
} from "./workspace-switcher.ts";
import type { SwitcherContentOptions } from "./workspace-switcher.ts";

const toneLooks = {
  "nav-1": "bg-nav-1 text-nav-foreground",
  "nav-2": "bg-nav-2 text-nav-foreground",
  "nav-3": "bg-nav-3 text-nav-foreground",
  none: "",
} as const;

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

export interface LeafLinkOptions<Msg> {
  readonly leaf: ShellLeaf;
  readonly messages: ShellMessages<Msg>;
  readonly touchTargets: boolean;
}

export const LeafLink = <Msg>(
  h: Html.H<Msg>,
  options: LeafLinkOptions<Msg>
) => {
  const { leaf } = options;

  const classes = cn(
    "flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm no-underline",
    options.touchTargets ? "min-h-11" : "min-h-10",
    leaf.current
      ? "bg-nav-3 text-nav-foreground font-semibold"
      : "text-foreground hover:bg-accent"
  );

  const link = navLinkAttrs(
    h.a.class(classes).attr("aria-current", leaf.current ? "page" : undefined),
    { href: leaf.href, messages: options.messages, page: leaf.page }
  );

  return link.children(
    LucideIcon(h, {
      class: `size-4.5 shrink-0 ${leaf.current ? "" : "text-muted-foreground"}`,
      icon: leaf.icon,
    }),
    h.span.class("min-h-0 min-w-0 flex-1 truncate").children(leaf.label)
  );
};

export interface BranchRowOptions<Msg> {
  readonly branch: ShellBranch;
  readonly messages: ShellMessages<Msg>;
  readonly touchTargets: boolean;
}

export const BranchRow = <Msg>(
  h: Html.H<Msg>,
  options: BranchRowOptions<Msg>
) => {
  const { branch } = options;

  const linkLook = `flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-2 pe-10 ps-2.5 text-sm no-underline ${options.touchTargets ? "min-h-11" : "min-h-10"} ${branch.current ? "font-semibold" : "text-foreground hover:bg-accent"}`;

  const link = navLinkAttrs(
    h.a
      .class(linkLook)
      .attr("aria-current", branch.current ? "page" : undefined),
    { href: branch.href, messages: options.messages, page: branch.openPage }
  ).children(
    LucideIcon(h, {
      class: `size-4.5 shrink-0 ${branch.current ? "" : "text-muted-foreground"}`,
      icon: branch.icon,
    }),
    h.span.class("min-h-0 min-w-0 flex-1 truncate").children(branch.label)
  );

  const toggle = Button(h, {
    onPress: options.messages.onToggleBranch(branch.id),
    size: options.touchTargets ? "touch-icon-sm" : "icon-sm",
    variant: "ghost",
  })
    .attr("aria-expanded", branch.expanded ? "true" : "false")
    .attr(
      "aria-label",
      branch.expanded ? `Collapse ${branch.label}` : `Expand ${branch.label}`
    )
    .children(
      LucideIcon(h, {
        class: `size-4 shrink-0 transition-transform ${branch.expanded ? "rotate-90" : ""}`,
        icon: ChevronRight,
      })
    );

  return h.div
    .class("relative flex items-center")
    .children(
      link,
      h.div.class("absolute end-1 flex items-center").children(toggle)
    );
};

export interface TreeNodeOptions<Msg> {
  readonly messages: ShellMessages<Msg>;
  readonly touchTargets: boolean;
}

export const OpenNode = <Msg>(
  h: Html.H<Msg>,
  node: ShellNode,
  options: TreeNodeOptions<Msg>
):
  | Html.Element<Msg, never, Html.Events, HTMLAnchorElement, "a">
  | Html.Element<Msg, never, Html.Events, HTMLDivElement, "div"> => {
  if (!isShellBranch(node)) {
    return LeafLink(h, {
      leaf: node,
      messages: options.messages,
      touchTargets: options.touchTargets,
    });
  }

  const children = node.expanded
    ? [
        h.div
          .class("flex flex-col gap-0.5 pb-1 ps-4")
          .children(
            ...Arr.map(node.children, (child) => OpenNode(h, child, options))
          ),
      ]
    : [];

  return h.div
    .class(
      cn(
        "rounded-lg",
        toneLooks[node.tone ?? "none"],
        node.tone !== null && "p-0.5"
      )
    )
    .children(
      BranchRow(h, {
        branch: node,
        messages: options.messages,
        touchTargets: options.touchTargets,
      }),
      ...children
    );
};

export interface ShellTreeOptions<Msg> {
  readonly groups: readonly ShellGroup[];
  readonly messages: ShellMessages<Msg>;
  readonly touchTargets: boolean;
}

export const ShellTree = <Msg>(
  h: Html.H<Msg>,
  options: ShellTreeOptions<Msg>
) =>
  h.div.class("flex min-h-0 flex-col gap-2").children(
    ...Arr.map(options.groups, (group) => {
      const items = h.ul
        .class("m-0 flex list-none flex-col gap-0.5 p-0")
        .children(
          ...Arr.map(group.items, (node) =>
            h.li
              .key(node.id)
              .class("list-none")
              .children(
                OpenNode(h, node, {
                  messages: options.messages,
                  touchTargets: options.touchTargets,
                })
              )
          )
        );

      return group.label === null
        ? items
        : h.div.children(
            h.p
              .class(
                "m-0 px-3 pt-2 pb-1 text-xs leading-4 font-semibold text-muted-foreground"
              )
              .children(group.label),
            items
          );
    })
  );

const currentTenantId = (
  workspaces: SwitcherContentOptions<unknown>["workspaces"]
): string | undefined =>
  Option.getOrUndefined(
    Arr.findFirst(workspaces ?? [], (workspace) => workspace.current)
  )?.tenantId;

const collectLeaves = (node: ShellNode): readonly ShellLeaf[] =>
  isShellBranch(node)
    ? Arr.flatMap(node.children, (child) => collectLeaves(child))
    : [node];

const currentLeafOf = (node: ShellNode): ShellLeaf | null => {
  if (!isShellBranch(node)) {
    return node.current ? node : null;
  }

  const found = Arr.findFirst(node.children, (child) => child.current);

  if (Option.isNone(found)) {
    return null;
  }

  return currentLeafOf(found.value);
};

interface RailNodeOptions<Msg> {
  readonly compact: boolean;
  readonly messages: ShellMessages<Msg>;
  readonly railStackOpenId: string | null;
  readonly touchTargets: boolean;
}

const RailLeafLink = <Msg>(
  h: Html.H<Msg>,
  options: RailNodeOptions<Msg> & { readonly leaf: ShellLeaf }
) => {
  const { leaf } = options;

  if (options.compact) {
    const link = navLinkAttrs(
      h.a
        .class(
          `grid size-11 shrink-0 place-items-center rounded-xl no-underline ${leaf.current ? "bg-nav-3 text-nav-foreground" : "text-foreground hover:bg-accent"}`
        )
        .attr("aria-current", leaf.current ? "page" : undefined)
        .attr("aria-label", leaf.label),
      { href: leaf.href, messages: options.messages, page: leaf.page }
    );

    return link.children(
      LucideIcon(h, { class: "size-5 shrink-0", icon: leaf.icon }),
      h.span.class("sr-only").children(leaf.label)
    );
  }

  const link = navLinkAttrs(
    h.a
      .class(
        `flex min-h-14 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-xs leading-tight no-underline ${options.touchTargets ? "" : "min-h-13"} ${leaf.current ? "bg-nav-3 font-semibold text-nav-foreground" : "text-foreground hover:bg-accent"}`
      )
      .attr("aria-current", leaf.current ? "page" : undefined),
    { href: leaf.href, messages: options.messages, page: leaf.page }
  );

  return link.children(
    LucideIcon(h, { class: "size-5 shrink-0", icon: leaf.icon }),
    h.span.class("min-h-0 max-w-full truncate").children(leaf.label)
  );
};

const RailStack = <Msg>(
  h: Html.H<Msg>,
  options: RailNodeOptions<Msg> & { readonly branch: ShellBranch }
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
        tone: null,
      },
    });
  }

  const farTone = Option.getOrElse(Arr.get(branch.behind, 0), () => null);

  const nearTone =
    branch.behind.length > 1
      ? Option.getOrElse(Arr.get(branch.behind, 1), () => null)
      : farTone;

  const layers = [
    ...(branch.behind.length > 1 && farTone !== null
      ? [
          h.span
            .attr("aria-hidden", "true")
            .class(
              cn(
                "absolute start-2 end-2 -top-3 h-2.5 rounded-t-xl",
                toneLooks[farTone]
              )
            ),
        ]
      : []),
    ...(nearTone === null
      ? []
      : [
          h.span
            .attr("aria-hidden", "true")
            .class(
              cn(
                "absolute start-1 end-1 -top-1.5 h-2.5 rounded-t-xl",
                toneLooks[nearTone]
              )
            ),
        ]),
  ];

  const tile = options.compact
    ? h.span
        .class(
          "relative grid size-11 shrink-0 place-items-center rounded-xl bg-nav-3 text-nav-foreground"
        )
        .children(
          LucideIcon(h, { class: "size-5 shrink-0", icon: current.icon })
        )
    : h.span
        .class(
          "relative flex min-h-14 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-xl bg-nav-3 px-1 py-1.5 text-nav-foreground"
        )
        .children(
          LucideIcon(h, { class: "size-5 shrink-0", icon: current.icon }),
          h.span
            .class(
              "min-h-0 max-w-full truncate text-xs leading-tight font-semibold"
            )
            .children(current.label)
        );

  const button = Button(h, {
    class: "mt-2 shrink-0",
    onPress: options.messages.onOpenRailStack(branch.id),
    variant: "bare",
  })
    .attr("aria-expanded", open ? "true" : "false")
    .attr("aria-haspopup", "true")
    .attr("aria-label", `${branch.label} pages`)
    .children(...layers, tile);

  const panel = open
    ? [
        h.div.class("fixed inset-0 z-30").children(
          Button(h, {
            class: "h-full w-full",
            onPress: options.messages.onCloseRailStack,
            variant: "bare",
          }).attr("aria-label", "Close pages list")
        ),
        h.div
          .attr("role", "group")
          .attr("aria-label", `${branch.label} pages`)
          .class(
            "absolute start-full top-0 z-40 ms-2 w-52 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-float"
          )
          .children(
            h.p
              .class(
                "m-0 px-2 pt-1 pb-1.5 text-xs leading-4 font-semibold text-muted-foreground"
              )
              .children(branch.label),
            ...Arr.map(collectLeaves(branch), (leaf) => {
              const row = navLinkAttrs(
                h.a
                  .class(
                    `flex min-h-9 min-w-0 items-center gap-2 rounded-lg px-2 text-sm no-underline ${leaf.current ? "bg-nav-3 font-semibold text-nav-foreground" : "text-foreground hover:bg-accent"}`
                  )
                  .attr("aria-current", leaf.current ? "page" : undefined),
                {
                  href: leaf.href,
                  messages: options.messages,
                  page: leaf.page,
                }
              ).children(
                LucideIcon(h, {
                  class: `size-4 shrink-0 ${leaf.current ? "" : "text-muted-foreground"}`,
                  icon: leaf.icon,
                }),
                h.span
                  .class("min-h-0 min-w-0 flex-1 truncate")
                  .children(leaf.label)
              );

              return row;
            })
          ),
      ]
    : [];

  return h.div
    .class("relative flex flex-col items-center")
    .children(button, ...panel);
};

const RailNode = <Msg>(
  h: Html.H<Msg>,
  node: ShellNode,
  options: RailNodeOptions<Msg>
) =>
  isShellBranch(node)
    ? RailStack(h, { ...options, branch: node })
    : RailLeafLink(h, { ...options, leaf: node });

export interface SidebarOpenOptions<Msg> {
  readonly accountHref: string;
  readonly back: {
    readonly href: string;
    readonly label: string;
    readonly page: string;
  } | null;
  readonly groups: readonly ShellGroup[];
  readonly kind: string;
  readonly messages: ShellMessages<Msg>;
  readonly name: string;
  readonly showToggle: boolean;
  readonly switcher: SwitcherContentOptions<Msg>;
  readonly tile: "user" | "workspace";
  readonly touchTargets: boolean;
  readonly user: ShellUser;
  readonly workspaceOpen: boolean;
  readonly workspaceAsButton: boolean;
}

export const SidebarOpen = <Msg>(
  h: Html.H<Msg>,
  options: SidebarOpenOptions<Msg>
) => {
  const { messages } = options;

  let workspaceExpanded: "false" | "true" | undefined;

  if (!options.workspaceAsButton) {
    workspaceExpanded = options.workspaceOpen ? "true" : "false";
  }

  const workspaceTrigger = Button(h, {
    class: "min-h-11 w-full min-w-0 flex-1 shrink-0 justify-start",
    onPress: messages.onOpenWorkspaceSwitcher,
    variant: "ghost",
  })
    .attr("aria-expanded", workspaceExpanded)
    .attr("aria-label", options.name)
    .children(
      options.tile === "user"
        ? UserTile(h, { user: options.user })
        : WorkspaceTile(h, {
            name: options.name,
            tenantId: currentTenantId(options.switcher.workspaces),
          }),
      h.span
        .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
        .children(
          h.span
            .class("min-h-0 truncate text-xs leading-4 text-muted-foreground")
            .children(options.kind),
          h.span
            .class("min-h-0 truncate text-sm leading-5 font-semibold")
            .children(options.name)
        )
    );

  const switcherPanel =
    options.workspaceOpen && !options.workspaceAsButton
      ? [
          h.div.class("fixed inset-0 z-30").children(
            Button(h, {
              class: "h-full w-full",
              onPress: messages.onCloseWorkspaceSwitcher,
              variant: "bare",
            }).attr("aria-label", "Close workspaces")
          ),
          h.div
            .class(
              "absolute start-0 top-full z-40 mt-1 w-72 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-float"
            )
            .children(
              SwitcherContent(h, {
                failed: options.switcher.failed,
                onOpenAccount: options.switcher.onOpenAccount,
                onSwitch: options.switcher.onSwitch,
                user: options.switcher.user,
                workspaces: options.switcher.workspaces,
              })
            ),
        ]
      : [];

  const searchRow = Button(h, {
    class: "min-h-11 w-full shrink-0 justify-start",
    onPress: messages.onOpenSearch("shell-search-trigger"),
    variant: "field",
  })
    .id("shell-search-trigger")
    .children(
      LucideIcon(h, {
        class: "size-4 shrink-0 text-muted-foreground",
        icon: Search,
      }),
      h.span
        .class("min-h-0 flex-1 truncate text-start")
        .children("Search or jump to"),
      Kbd(h).attr("aria-hidden", "true").children("Ctrl K")
    );

  const backRow =
    options.back === null
      ? null
      : navLinkAttrs(
          h.a
            .class(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm text-muted-foreground no-underline hover:bg-accent hover:text-foreground"
            )
            .attr("aria-label", options.back.label),
          {
            href: options.back.href,
            messages,
            page: options.back.page,
          }
        ).children(
          LucideIcon(h, { class: "size-4 shrink-0", icon: ArrowUp }),
          h.span
            .class("min-h-0 min-w-0 flex-1 truncate")
            .children(options.back.label)
        );

  const footerLink = navLinkAttrs(
    h.a
      .class(
        "flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 no-underline hover:bg-accent"
      )
      .attr("aria-label", "Account"),
    { href: options.accountHref, messages, page: "Account" }
  ).children(
    UserTile(h, { user: options.user }),
    h.span
      .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
      .children(
        h.span
          .class(
            "min-h-0 truncate text-sm leading-5 font-semibold text-foreground"
          )
          .children(options.user.name),
        h.span
          .class("min-h-0 truncate text-xs leading-4 text-muted-foreground")
          .children(
            options.user.unverified ? "Confirm your email" : options.user.email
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
      "flex h-full w-full flex-col gap-2 overflow-hidden bg-frame px-2 py-2 text-foreground"
    )
    .children(
      h.div.class("relative flex shrink-0 items-center gap-1").children(
        workspaceTrigger,
        options.showToggle
          ? Button(h, {
              onPress: messages.onToggleSidebar,
              size: options.touchTargets ? "touch-icon-sm" : "icon",
              variant: "ghost",
            })
              .attr("aria-label", "Close sidebar")
              .children(
                LucideIcon(h, {
                  class: "size-5 shrink-0",
                  icon: PanelLeftClose,
                })
              )
          : null,
        ...switcherPanel
      ),
      searchRow,
      backRow,
      h.div
        .class("flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto")
        .children(
          ShellTree(h, {
            groups: options.groups,
            messages,
            touchTargets: options.touchTargets,
          })
        ),
      footerLink
    );
};

export interface SidebarRailOptions<Msg> {
  readonly accountHref: string;
  readonly back: boolean;
  readonly compact: boolean;
  readonly groups: readonly ShellGroup[];
  readonly kind: string;
  readonly messages: ShellMessages<Msg>;
  readonly name: string;
  readonly railStackOpenId: string | null;
  readonly switcher: SwitcherContentOptions<Msg>;
  readonly touchTargets: boolean;
  readonly user: ShellUser;
  readonly workspaceOpen: boolean;
}

export const SidebarRail = <Msg>(
  h: Html.H<Msg>,
  options: SidebarRailOptions<Msg>
) => {
  const { compact, messages } = options;

  const switcherPanel = options.workspaceOpen
    ? [
        h.div.class("fixed inset-0 z-30").children(
          Button(h, {
            class: "h-full w-full",
            onPress: messages.onCloseWorkspaceSwitcher,
            variant: "bare",
          }).attr("aria-label", "Close workspaces")
        ),
        h.div
          .class(
            "absolute start-full top-0 z-40 ms-2 w-72 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-float"
          )
          .children(
            SwitcherContent(h, {
              failed: options.switcher.failed,
              onOpenAccount: options.switcher.onOpenAccount,
              onSwitch: options.switcher.onSwitch,
              user: options.switcher.user,
              workspaces: options.switcher.workspaces,
            })
          ),
      ]
    : [];

  const footerLink = navLinkAttrs(
    h.a
      .class("relative mt-auto grid shrink-0 place-items-center no-underline")
      .attr("aria-label", "Account"),
    { href: options.accountHref, messages, page: "Account" }
  ).children(UserTile(h, { small: compact, user: options.user }));

  return h.nav
    .attr("aria-label", options.kind)
    .class(
      `flex h-full shrink-0 flex-col items-center gap-1 overflow-hidden bg-frame py-2 text-foreground ${compact ? "w-16 px-1" : "w-20 px-2"}`
    )
    .children(
      h.div.class("relative flex shrink-0 flex-col items-center").children(
        Button(h, {
          class: "shrink-0",
          onPress: messages.onOpenWorkspaceSwitcher,
          variant: "bare",
        })
          .attr("aria-expanded", options.workspaceOpen ? "true" : "false")
          .attr("aria-label", options.name)
          .children(
            WorkspaceTile(h, {
              name: options.name,
              small: compact,
              tenantId: currentTenantId(options.switcher.workspaces),
            })
          ),
        ...switcherPanel
      ),
      Button(h, {
        onPress: messages.onToggleSidebar,
        size: options.touchTargets ? "touch-icon" : "icon",
        variant: "ghost",
      })
        .attr("aria-label", "Open sidebar")
        .children(
          LucideIcon(h, { class: "size-5 shrink-0", icon: PanelLeftOpen })
        ),
      Button(h, {
        onPress: messages.onOpenSearch("shell-search-trigger"),
        size: options.touchTargets ? "touch-icon" : "icon",
        variant: "ghost",
      })
        .id("shell-search-trigger")
        .attr("aria-label", "Search")
        .children(
          LucideIcon(h, {
            class: "size-5 shrink-0",
            icon: Search,
          })
        ),
      h.div
        .class(
          "flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto"
        )
        .children(
          ...Arr.flatMap(options.groups, (group) =>
            Arr.map(group.items, (node) =>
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
      footerLink
    );
};

export interface CompactStripOptions<Msg> {
  readonly items: readonly ShellLeaf[];
  readonly label: string;
  readonly messages: ShellMessages<Msg>;
}

export const CompactStrip = <Msg>(
  h: Html.H<Msg>,
  options: CompactStripOptions<Msg>
) =>
  h.nav
    .attr("aria-label", options.label)
    .class(
      "flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-muted p-0.5"
    )
    .children(
      ...Arr.map(options.items, (leaf) =>
        navLinkAttrs(
          h.a
            .class(
              `flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm no-underline ${leaf.current ? "bg-nav-3 font-semibold text-nav-foreground" : "text-foreground"}`
            )
            .attr("aria-current", leaf.current ? "page" : undefined),
          { href: leaf.href, messages: options.messages, page: leaf.page }
        ).children(leaf.label)
      )
    );
