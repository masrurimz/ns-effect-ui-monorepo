import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";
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
import { PopoverPositioner } from "#ui/popover";

import { LucideIcon } from "../lucide-icon.ts";
import { ScrollEdge } from "../scroll-edge.ts";
import type {
  ShellBranch,
  ShellGroup,
  ShellLeaf,
  ShellMessages,
  ShellNode,
  ShellTone,
  ShellUser,
} from "./shell-types.ts";
import { isShellBranch } from "./shell-types.ts";
import {
  SwitcherContent,
  UserTile,
  WorkspaceTile,
} from "./workspace-switcher.ts";
import type { SwitcherContentOptions } from "./workspace-switcher.ts";

const bandNameClasses = [
  "[view-transition-name:rail-stack-0]",
  "[view-transition-name:rail-stack-1]",
  "[view-transition-name:rail-stack-2]",
  "[view-transition-name:rail-stack-3]",
] as const;

const toneLooks = {
  "nav-1": "bg-nav-1 text-nav-foreground",
  "nav-2": "bg-nav-2 text-nav-foreground",
  "nav-3": "bg-nav-3 text-nav-foreground",
  none: "",
} as const;

const pressLook =
  "transition-transform duration-fast motion-reduce:transition-none active:translate-y-px motion-reduce:active:translate-y-0";

interface ScrollRect {
  readonly bottom: number;
  readonly top: number;
}

interface ScrollableNode {
  readonly addEventListener?:
    | ((type: string, listener: () => void) => void)
    | undefined;
  readonly clientHeight?: number | undefined;
  readonly firstElementChild?: Element | null | undefined;
  readonly getBoundingClientRect?: (() => ScrollRect) | undefined;
  readonly parentElement?:
    | { readonly dataset?: DOMStringMap | undefined }
    | null
    | undefined;
  readonly querySelector?: (
    selector: string
  ) => { readonly getBoundingClientRect: () => ScrollRect } | null | undefined;
  readonly scrollHeight?: number | undefined;
  scrollTop?: number | undefined;
}

const scrollCurrentIntoView = (node: ScrollableNode): void => {
  const current = node.querySelector?.('[aria-current="page"]');
  const box = node.getBoundingClientRect?.();

  if (
    current === undefined ||
    current === null ||
    box === undefined ||
    node.scrollTop === undefined
  ) {
    return;
  }

  const rect = current.getBoundingClientRect();

  if (rect.top < box.top) {
    node.scrollTop -= box.top - rect.top;
  } else if (rect.bottom > box.bottom) {
    node.scrollTop += rect.bottom - box.bottom;
  }
};

const updateScrollEdges = (node: ScrollableNode): void => {
  const scope = node.parentElement;

  if (
    scope === null ||
    scope === undefined ||
    node.scrollHeight === undefined ||
    node.clientHeight === undefined
  ) {
    return;
  }

  if (scope.dataset !== undefined) {
    scope.dataset.edge =
      node.scrollHeight > node.clientHeight + 1 ? "on" : "off";
  }
};

const edgeWatched = new WeakSet<object>();

const edgeObservers = new WeakMap<object, ResizeObserver>();

const watchScrollEdges = (node: ScrollableNode & Element): void => {
  updateScrollEdges(node);

  if (!edgeWatched.has(node)) {
    edgeWatched.add(node);
    node.addEventListener?.("scroll", () => {
      updateScrollEdges(node);
    });
  }

  if (typeof ResizeObserver === "undefined") {
    return;
  }

  let observer = edgeObservers.get(node);

  if (observer === undefined) {
    observer = new ResizeObserver(() => {
      updateScrollEdges(node);
    });
    edgeObservers.set(node, observer);
    observer.observe(node);
  }

  if (node.firstElementChild !== null && node.firstElementChild !== undefined) {
    observer.observe(node.firstElementChild);
  }
};

export const ScrollCurrentIntoView = Mount.make(
  "ScrollCurrentIntoView",
  { args: { current: Schema.NullOr(Schema.String) } },
  (node: ScrollableNode & Element, _args, changes) =>
    Stream.runForEach(changes, () =>
      Effect.sync(() => {
        scrollCurrentIntoView(node);
        watchScrollEdges(node);
      })
    ).pipe(Effect.as(Component.noop))
);

const ignoreSettled = (): undefined => undefined;

const currentLeafIdOf = (groups: readonly ShellGroup[]): string | null => {
  const found = Arr.findFirst(
    Arr.flatMap(groups, (group) => group.items),
    (node) => node.current
  );

  return Option.isNone(found) ? null : currentLeafIdOfNode(found.value);
};

const currentLeafIdOfNode = (node: ShellNode): string | null => {
  if (!isShellBranch(node)) {
    return node.id;
  }

  const found = Arr.findFirst(node.children, (child) => child.current);

  return Option.isNone(found) ? null : currentLeafIdOfNode(found.value);
};

export const primaryClick =
  <Msg>(toMessage: (page: string) => Msg, page: string) =>
  (payload: Html.ClickPayload): Msg | undefined =>
    payload.button === 0 &&
    !payload.ctrl &&
    !payload.meta &&
    !payload.shift &&
    !payload.alt
      ? toMessage(page)
      : undefined;

export const navLinkAttrs = <Msg>(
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

const rowKinds = {
  child: "min-h-8.5",
  "child-touch": "min-h-11",
  menu: "min-h-11.5",
  "menu-child": "min-h-11.5",
  row: "min-h-9.5",
  "row-touch": "min-h-11",
} as const;

type RowKind = keyof typeof rowKinds;

const rowKindFor = (input: {
  readonly child: boolean;
  readonly sheet: boolean;
  readonly touch: boolean;
}): RowKind => {
  if (input.sheet) {
    return input.child ? "menu-child" : "menu";
  }

  if (input.touch) {
    return input.child ? "child-touch" : "row-touch";
  }

  return input.child ? "child" : "row";
};

const leafTextKinds = {
  child: "text-nav-child",
  "child-current": "text-nav-child-on",
  menu: "text-menu",
  "menu-current": "text-menu-on",
  row: "text-nav",
  "row-current": "text-nav-on",
} as const;

const textKindFor = (input: {
  readonly child: boolean;
  readonly current: boolean;
  readonly sheet: boolean;
}): keyof typeof leafTextKinds => {
  if (input.sheet) {
    return input.current ? "menu-current" : "menu";
  }

  if (input.current) {
    return input.child ? "child-current" : "row-current";
  }

  return input.child ? "child" : "row";
};

const branchTextKinds = {
  child: "text-nav-child",
  "child-current": "text-nav-child-on",
  menu: "text-menu",
  "menu-current": "text-menu-on",
  row: "text-nav",
  "row-current": "text-nav-on",
} as const;

export interface LeafLinkOptions<Msg> {
  readonly depth?: number | undefined;
  readonly leaf: ShellLeaf;
  readonly messages: ShellMessages<Msg>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

export const LeafLink = <Msg>(
  h: Html.H<Msg>,
  options: LeafLinkOptions<Msg>
) => {
  const { leaf } = options;
  const depth = options.depth ?? 0;
  const child = depth >= 1;

  const rowKind = rowKindFor({
    child,
    sheet: options.sheet === true,
    touch: options.touchTargets,
  });

  const leafTextLook =
    leafTextKinds[
      textKindFor({
        child,
        current: leaf.current,
        sheet: options.sheet === true,
      })
    ];

  const classes = cn(
    `relative flex min-w-0 items-center rounded-md no-underline ${pressLook}`,
    depth === 0 && "gap-2.75 px-3",
    depth === 1 && "ps-10.5 pe-3",
    depth > 1 && "ps-14 pe-3",
    rowKinds[rowKind],
    leafTextLook,
    leaf.current
      ? "text-nav-foreground font-semibold"
      : "text-foreground hover:bg-accent"
  );

  const link = navLinkAttrs(
    h.a
      .class(classes)
      .attr("aria-current", leaf.current ? "page" : undefined)
      .attr("aria-label", leaf.label),
    { href: leaf.href, messages: options.messages, page: leaf.page }
  );

  return link.children(
    leaf.current
      ? h.span
          .attr("aria-hidden", "true")
          .class(
            "absolute inset-0 rounded-md bg-nav-3 [view-transition-name:sidebar-selected]"
          )
      : null,
    child
      ? null
      : LucideIcon(h, {
          class: `relative size-4.5 shrink-0 ${leaf.current ? "" : "text-muted-foreground"}`,
          icon: leaf.icon,
        }),
    h.span
      .class("relative min-h-0 min-w-0 flex-1 truncate")
      .children(leaf.label)
  );
};

export interface BranchRowOptions<Msg> {
  readonly branch: ShellBranch;
  readonly depth?: number | undefined;
  readonly messages: ShellMessages<Msg>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

export const BranchRow = <Msg>(
  h: Html.H<Msg>,
  options: BranchRowOptions<Msg>
) => {
  const { branch } = options;
  const depth = options.depth ?? 0;
  const child = depth >= 1;

  const linkLook = cn(
    `text-foreground flex min-w-0 flex-1 items-center rounded-md pe-9.5 no-underline ${pressLook}`,
    depth === 0 && "gap-2.75 ps-3",
    depth === 1 && "ps-10.5",
    depth > 1 && "ps-14",
    rowKinds[
      rowKindFor({
        child,
        sheet: options.sheet === true,
        touch: options.touchTargets,
      })
    ],
    branchTextKinds[
      textKindFor({
        child,
        current: branch.current,
        sheet: options.sheet === true,
      })
    ],
    branch.current ? "" : "text-foreground hover:bg-accent"
  );

  const link = navLinkAttrs(
    h.a.class(linkLook).attr("aria-label", branch.label),
    {
      href: branch.href,
      messages: options.messages,
      page: branch.openPage,
    }
  ).children(
    child
      ? null
      : LucideIcon(h, {
          class: `size-4.5 shrink-0 ${branch.current ? "text-brand" : "text-muted-foreground"}`,
          icon: branch.icon,
        }),
    h.span.class("min-h-0 min-w-0 flex-1 truncate").children(branch.label)
  );

  const toggle = Button(h, {
    onPress: options.messages.onToggleBranch(branch.id),
    size: options.touchTargets ? "tree-toggle-touch" : "tree-toggle",
    variant: "muted",
  })
    .attr("aria-expanded", branch.expanded ? "true" : "false")
    .attr(
      "aria-label",
      branch.expanded ? `Collapse ${branch.label}` : `Expand ${branch.label}`
    )
    .children(
      LucideIcon(h, {
        class: `size-3.75 shrink-0 transition-transform motion-reduce:transition-none ${branch.expanded ? "rotate-90" : ""}`,
        icon: ChevronRight,
      })
    );

  return h.div
    .class("relative flex items-center")
    .children(
      link,
      h.div.class("absolute end-0.5 flex items-center").children(toggle)
    );
};

export interface TreeNodeOptions<Msg> {
  readonly messages: ShellMessages<Msg>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

export const OpenNode = <Msg>(
  h: Html.H<Msg>,
  node: ShellNode,
  options: TreeNodeOptions<Msg>,
  depth = 0
):
  | Html.Element<Msg, never, Html.Events, HTMLAnchorElement, "a">
  | Html.Element<Msg, never, Html.Events, HTMLDivElement, "div"> => {
  if (!isShellBranch(node)) {
    return LeafLink(h, {
      depth,
      leaf: node,
      messages: options.messages,
      sheet: options.sheet,
      touchTargets: options.touchTargets,
    });
  }

  const children = node.expanded
    ? [
        h.div
          .class("flex flex-col gap-0.5")
          .children(
            ...Arr.map(node.children, (child) =>
              OpenNode(h, child, options, depth + 1)
            )
          ),
      ]
    : [];

  return h.div.class(cn("rounded-md", toneLooks[node.tone ?? "none"])).children(
    BranchRow(h, {
      branch: node,
      depth,
      messages: options.messages,
      sheet: options.sheet,
      touchTargets: options.touchTargets,
    }),
    ...children
  );
};

export interface ShellTreeOptions<Msg> {
  readonly groups: readonly ShellGroup[];
  readonly messages: ShellMessages<Msg>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

export const ShellTree = <Msg>(
  h: Html.H<Msg>,
  options: ShellTreeOptions<Msg>
) =>
  h.div.class("flex min-h-0 flex-col gap-3 pt-0.5").children(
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
                  sheet: options.sheet,
                  touchTargets: options.touchTargets,
                })
              )
          )
        );

      return group.label === null
        ? items
        : h.div.children(
            h.p
              .class("m-0 px-3 py-1.5 text-label text-muted-foreground")
              .children(group.label),
            items
          );
    })
  );

const currentHue = (
  workspaces: SwitcherContentOptions<unknown>["workspaces"]
) =>
  Option.getOrUndefined(
    Arr.findFirst(workspaces ?? [], (workspace) => workspace.current)
  )?.hue;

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
          `relative grid h-11 w-13 shrink-0 place-items-center rounded-md no-underline ${pressLook} ${leaf.current ? "font-semibold text-nav-foreground" : "text-foreground hover:bg-accent"}`
        )
        .attr("aria-current", leaf.current ? "page" : undefined)
        .attr("aria-label", leaf.label),
      { href: leaf.href, messages: options.messages, page: leaf.page }
    );

    return link.children(
      leaf.current
        ? h.span
            .attr("aria-hidden", "true")
            .class(
              "absolute inset-0 rounded-md bg-nav-3 [view-transition-name:sidebar-selected]"
            )
        : null,
      LucideIcon(h, { class: "relative size-5 shrink-0", icon: leaf.icon }),
      h.span.class("sr-only").children(leaf.label)
    );
  }

  const link = navLinkAttrs(
    h.a
      .class(
        `relative flex h-13.5 w-18 shrink-0 flex-col items-center justify-center gap-0.75 rounded-md px-1 text-caption no-underline ${pressLook} ${leaf.current ? "font-bold text-nav-foreground" : "text-foreground hover:bg-accent"}`
      )
      .attr("aria-current", leaf.current ? "page" : undefined),
    { href: leaf.href, messages: options.messages, page: leaf.page }
  );

  return link.children(
    leaf.current
      ? h.span
          .attr("aria-hidden", "true")
          .class(
            "absolute inset-0 rounded-md bg-nav-3 [view-transition-name:sidebar-selected]"
          )
      : null,
    LucideIcon(h, { class: "relative size-5 shrink-0", icon: leaf.icon }),
    h.span
      .class("relative min-h-0 max-w-full truncate tracking-tight")
      .children(leaf.label)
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

  const bands: {
    readonly label: string;
    readonly tone: Exclude<ShellTone, null>;
  }[] = [];

  let pathNode: ShellNode = branch;

  while (isShellBranch(pathNode)) {
    bands.push({
      label: pathNode.label,
      tone: pathNode.tone ?? (bands.length === 0 ? "nav-1" : "nav-2"),
    });

    const next: Option.Option<ShellNode> = Arr.findFirst(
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
          h.span
            .attr("aria-hidden", "true")
            .class(
              "absolute inset-0 rounded-md bg-nav-3 [view-transition-name:sidebar-selected]"
            ),
          LucideIcon(h, {
            class: "relative size-5 shrink-0",
            icon: current.icon,
          })
        )
    : h.span
        .class("relative block w-16 shrink-0")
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
              "absolute inset-x-0 bottom-0 flex h-13.5 flex-col items-center justify-center gap-0.75 rounded-md bg-nav-3 px-1 text-nav-foreground [view-transition-name:rail-stack-top]"
            )
            .children(
              LucideIcon(h, { class: "size-5 shrink-0", icon: current.icon }),
              h.span
                .class("min-h-0 max-w-full truncate text-caption font-bold")
                .children(current.label)
            )
        );

  const rows = Arr.map(collectLeaves(branch), (leaf) =>
    navLinkAttrs(
      h.a
        .class(
          `flex min-w-0 items-center gap-2 rounded-sm px-3 text-sm no-underline ${pressLook} ${options.touchTargets ? "min-h-11" : "min-h-9"} ${leaf.current ? "bg-nav-3 font-semibold text-nav-foreground" : "text-foreground hover:bg-accent"}`
        )
        .attr("aria-current", leaf.current ? "page" : undefined),
      { href: leaf.href, messages: options.messages, page: leaf.page }
    ).children(
      LucideIcon(h, {
        class: `size-4 shrink-0 ${leaf.current ? "" : "text-muted-foreground"}`,
        icon: leaf.icon,
      }),
      h.span.class("min-h-0 min-w-0 flex-1 truncate").children(leaf.label)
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
              .attr("aria-current", "true")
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
  readonly searchHint?: string | undefined;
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

  const workspaceTile =
    options.tile === "user"
      ? UserTile(h, { user: options.user })
      : WorkspaceTile(h, {
          name: options.name,
          hue: currentHue(options.switcher.workspaces),
        });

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

  const switcherContent = SwitcherContent(h, {
    failed: options.switcher.failed,
    onOpenAccount: options.switcher.onOpenAccount,
    onSwitch: options.switcher.onSwitch,
    user: options.switcher.user,
    workspaces: options.switcher.workspaces,
  });

  const triggerSize = options.showToggle ? "header-toggle" : "header";

  const triggerChevrons = options.showToggle
    ? null
    : LucideIcon(h, {
        class: "size-4 shrink-0 text-muted-foreground",
        icon: ChevronsUpDown,
      });

  const workspaceControl = options.workspaceAsButton
    ? h.div.class("flex min-w-0 flex-1").children(
        Button(h, {
          class: "flex-1",
          onPress: messages.onOpenWorkspaceSwitcher,
          size: triggerSize,
          variant: "ghost",
        })
          .id("shell-workspace-trigger")
          .attr("aria-label", options.name)
          .children(workspaceTile, workspaceText, triggerChevrons)
      )
    : Popover(h, {
        key: "shell-workspace-switcher",
        onEmit: {
          RequestedClose: () => messages.onCloseWorkspaceSwitcher,
          RequestedOpen: () => messages.onOpenWorkspaceSwitcher,
          Settled: ignoreSettled,
        },
        props: {
          align: "start",
          open: options.workspaceOpen,
          side: "bottom",
          sideOffset: 10,
          topLayer: true,
        },
        view: (popover) =>
          h.div.class("flex min-w-0 flex-1").children(
            popover
              .trigger({
                element: Button(h, {
                  class: "w-full flex-1",
                  size: triggerSize,
                  variant: "ghost",
                })
                  .id("shell-workspace-trigger")
                  .attr("aria-label", options.name),
              })
              .children(workspaceTile, workspaceText, triggerChevrons),
            popover
              .portal(h.div)
              ?.children(
                PopoverPositioner(h, popover).children(
                  popover
                    .popup(
                      h.div.class(
                        "relative flex w-61.5 origin-[var(--transform-origin)] flex-col rounded-xl bg-popover p-1.5 text-popover-foreground shadow-float transition-[opacity,scale] duration-fast ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[instant]:duration-0"
                      )
                    )
                    .attr("aria-label", "Workspaces")
                    .children(switcherContent)
                )
              )
          ),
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
          "min-h-0 flex-1 truncate text-start font-normal text-muted-foreground"
        )
        .children("Search or jump to"),
      Kbd(h, { variant: "soft" })
        .attr("aria-hidden", "true")
        .children(options.searchHint ?? "Ctrl K")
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

  const footerLink = navLinkAttrs(
    h.a
      .class(
        `flex min-h-13.5 shrink-0 items-center gap-2.75 rounded-md px-2.5 no-underline hover:bg-accent ${pressLook}`
      )
      .attr("aria-label", "Account"),
    { href: options.accountHref, messages, page: "Account" }
  ).children(
    UserTile(h, { user: options.user }),
    h.span
      .class("flex min-h-0 min-w-0 flex-1 flex-col text-start")
      .children(
        h.span
          .class("min-h-0 truncate text-name text-foreground")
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
      "flex h-full w-full flex-col gap-2 overflow-hidden bg-frame pe-2 ps-2.5 py-2 text-foreground"
    )
    .children(
      h.div.class("relative flex shrink-0 items-center").children(
        workspaceControl,
        options.showToggle
          ? h.div.class("absolute end-0 top-1.5 flex").children(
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
          : null
      ),
      searchRow,
      backRow,
      h.div
        .attr("data-edge", "off")
        .class("edge-scroll-scope relative flex min-h-0 flex-1 flex-col")
        .children(
          h.div
            .class(
              "edge-timeline flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
            )
            .onMount(
              ScrollCurrentIntoView({
                current: currentLeafIdOf(options.groups),
              })
            )
            .children(
              ShellTree(h, {
                groups: options.groups,
                messages,
                touchTargets: options.touchTargets,
              })
            ),
          ScrollEdge(h, {
            at: "top",
            className: "scroll-edge-fade-run-top z-10",
            variant: "fade",
          }),
          ScrollEdge(h, {
            className: "scroll-edge-fade-run z-10",
            variant: "fade",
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
  readonly tile?: "user" | "workspace" | undefined;
  readonly touchTargets: boolean;
  readonly user: ShellUser;
  readonly workspaceOpen: boolean;
}

export const SidebarRail = <Msg>(
  h: Html.H<Msg>,
  options: SidebarRailOptions<Msg>
) => {
  const { compact, messages } = options;

  const headerTile =
    options.tile === "user"
      ? UserTile(h, { user: options.user })
      : WorkspaceTile(h, {
          name: options.name,
          hue: currentHue(options.switcher.workspaces),
        });

  const switcherContent = SwitcherContent(h, {
    failed: options.switcher.failed,
    onOpenAccount: options.switcher.onOpenAccount,
    onSwitch: options.switcher.onSwitch,
    user: options.switcher.user,
    workspaces: options.switcher.workspaces,
  });

  const workspaceControl = Popover(h, {
    key: "shell-workspace-switcher",
    onEmit: {
      RequestedClose: () => messages.onCloseWorkspaceSwitcher,
      RequestedOpen: () => messages.onOpenWorkspaceSwitcher,
      Settled: ignoreSettled,
    },
    props: {
      align: "start",
      open: options.workspaceOpen,
      side: "inline-end",
      sideOffset: 8,
      topLayer: true,
    },
    view: (popover) =>
      h.div.class("flex shrink-0 flex-col items-center").children(
        popover
          .trigger({
            element: Button(h, {
              class: `shrink-0 justify-center ${compact ? "min-h-11" : "min-h-12"}`,
              variant: "bare",
            })
              .id("shell-workspace-trigger")
              .attr("aria-label", options.name),
          })
          .children(headerTile),
        popover
          .portal(h.div)
          ?.children(
            PopoverPositioner(h, popover).children(
              popover
                .popup(
                  h.div.class(
                    "relative flex w-72 origin-[var(--transform-origin)] flex-col rounded-xl bg-popover p-1.5 text-popover-foreground shadow-float transition-[opacity,scale] duration-fast ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[instant]:duration-0"
                  )
                )
                .attr("aria-label", "Workspaces")
                .children(switcherContent)
            )
          )
      ),
  });

  const footerLink = navLinkAttrs(
    h.a
      .class("relative mt-auto grid shrink-0 place-items-center no-underline")
      .attr("aria-label", "Account"),
    { href: options.accountHref, messages, page: "Account" }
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
        .attr("aria-label", "Search")
        .children(
          LucideIcon(h, {
            class: "size-5 shrink-0",
            icon: Search,
          })
        ),
      h.div
        .attr("data-edge", "off")
        .class("edge-scroll-scope relative flex min-h-0 w-full flex-1 flex-col")
        .children(
          h.div
            .class(
              `edge-timeline flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto ${compact ? "gap-0" : "gap-3"}`
            )
            .onMount(
              ScrollCurrentIntoView({
                current: currentLeafIdOf(options.groups),
              })
            )
            .children(
              ...Arr.map(options.groups, (group) =>
                h.div
                  .key(group.label ?? "pages")
                  .class(
                    `flex flex-col items-center ${compact ? "gap-0" : "gap-1"}`
                  )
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
              )
            ),
          ScrollEdge(h, {
            at: "top",
            className: "scroll-edge-fade-run-top z-10",
            variant: "fade",
          }),
          ScrollEdge(h, {
            className: "scroll-edge-fade-run z-10",
            variant: "fade",
          })
        ),
      footerLink
    );
};
