import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { ChevronRight } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";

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
} from "./shell-types.ts";
import { navLinkAttrs, pressLook, selectedMark } from "./sidebar-link.ts";

const toneLooks = {
  "nav-1": "bg-nav-1 text-nav-foreground",
  "nav-2": "bg-nav-2 text-nav-foreground",
  "nav-3": "bg-nav-3 text-nav-foreground",
  none: "",
} as const;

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

export interface LeafLinkOptions<Msg, Page = string> {
  readonly depth?: number | undefined;
  readonly leaf: ShellLeaf<Page>;
  readonly messages: ShellMessages<Msg, Page>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

const LeafLink = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: LeafLinkOptions<Msg, Page>
) => {
  const { leaf } = options;
  const depth = options.depth ?? 0;
  const child = depth >= 1;
  const sheet = options.sheet === true;

  const rowKind = rowKindFor({ child, sheet, touch: options.touchTargets });

  const leafTextLook =
    leafTextKinds[textKindFor({ child, current: leaf.current, sheet })];

  const classes = cn(
    `relative flex min-w-0 items-center rounded-md no-underline ${pressLook}`,
    depth === 0 && "gap-2.75",
    leaf.detail !== undefined && "py-1.5",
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
      .attr(
        "aria-label",
        leaf.badge === undefined
          ? leaf.label
          : badgeName(leaf.label, leaf.badge)
      ),
    {
      href: leaf.href,
      messages: options.messages,
      page: leaf.page,
      projectId: leaf.projectId,
    }
  );

  return link.children(
    leaf.current ? selectedMark(h) : null,
    leaf.tileHue === undefined
      ? null
      : h.span.class("relative ms-2 flex shrink-0").children(
          WorkspaceTile(h, {
            hue: leaf.tileHue,
            name: leaf.label,
            size: "sm",
          })
        ),
    child || leaf.tileHue !== undefined
      ? null
      : LucideIcon(h, {
          class: `relative ms-3 size-4.5 shrink-0 ${leaf.current ? "" : "text-muted-foreground"}`,
          icon: leaf.icon,
        }),
    h.span
      .class(
        cn(
          "relative min-h-0 min-w-0 flex-1 truncate pe-3",
          depth === 1 && "ps-10.5",
          depth > 1 && "ps-14"
        )
      )
      .children(
        leaf.label,
        leaf.detail === undefined
          ? null
          : h.span
              .class(
                "block truncate text-xs leading-4 font-normal text-muted-foreground"
              )
              .children(leaf.detail)
      ),
    leaf.badge === undefined
      ? null
      : NavBadgeView(h, { badge: leaf.badge, place: "row" })
  );
};

export interface BranchRowOptions<Msg, Page = string> {
  readonly branch: ShellBranch<Page>;
  readonly depth?: number | undefined;
  readonly messages: ShellMessages<Msg, Page>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

const BranchRow = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: BranchRowOptions<Msg, Page>
) => {
  const { branch } = options;
  const depth = options.depth ?? 0;
  const child = depth >= 1;
  const sheet = options.sheet === true;

  const linkLook = cn(
    `text-foreground flex min-w-0 flex-1 items-center rounded-md pe-9.5 no-underline ${pressLook}`,
    depth === 0 && "gap-2.75 ps-3",
    depth === 1 && "ps-10.5",
    depth > 1 && "ps-14",
    rowKinds[rowKindFor({ child, sheet, touch: options.touchTargets })],
    leafTextKinds[textKindFor({ child, current: branch.current, sheet })],
    branch.current ? "" : "text-foreground hover:bg-accent"
  );

  const link = navLinkAttrs(
    h.a
      .class(linkLook)
      .attr(
        "aria-current",
        branch.current && !branch.expanded ? "page" : undefined
      )
      .attr(
        "aria-label",
        branch.badge === undefined
          ? branch.label
          : badgeName(branch.label, branch.badge)
      ),
    {
      href: branch.href,
      messages: options.messages,
      page: branch.openPage,
      projectId: branch.projectId,
    }
  ).children(
    child
      ? null
      : LucideIcon(h, {
          class: `size-4.5 shrink-0 ${branch.current ? "text-brand" : "text-muted-foreground"}`,
          icon: branch.icon,
        }),
    h.span.class("min-h-0 min-w-0 flex-1 truncate").children(branch.label),
    branch.badge === undefined
      ? null
      : NavBadgeView(h, { badge: branch.badge, place: "row" })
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

interface TreeNodeOptions<Msg, Page = string> {
  readonly messages: ShellMessages<Msg, Page>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

const OpenNode = <Msg, Page = string>(
  h: Html.H<Msg>,
  node: ShellNode<Page>,
  options: TreeNodeOptions<Msg, Page>,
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

export interface ShellTreeOptions<Msg, Page = string> {
  readonly groups: readonly ShellGroup<Page>[];
  readonly messages: ShellMessages<Msg, Page>;
  readonly sheet?: boolean | undefined;
  readonly touchTargets: boolean;
}

export const ShellTree = <Msg, Page = string>(
  h: Html.H<Msg>,
  options: ShellTreeOptions<Msg, Page>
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
