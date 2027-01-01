import {
  isShellBranch,
  shellGroupsFor,
  shellSiblingsFor,
} from "@ns-effect-ui/shared/kit";
import type {
  MenuSheetOptions,
  NavBranch,
  NavGroup,
  NavLeaf,
  NavNode,
  NavSpace,
  PhoneBarOptions,
  ResolvedNav,
  SearchDialogOptions,
  ShellBranchState,
  ShellGroup,
  ShellMessages,
  ShellOptions,
  ShellSearchGroup,
  ShellSearchItem,
} from "@ns-effect-ui/shared/kit";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Rec from "effect/Record";
import * as Str from "effect/String";
import type { IconNode } from "lucide";
import {
  Blocks,
  LayoutList,
  CircleHelp,
  House,
  Layers,
  LayoutGrid,
  Palette,
} from "lucide";

import { kitPages } from "./catalog.ts";
import type { KitPage } from "./kit-page.ts";
import { isKitLevelId, kitHrefFor } from "./kit-routes.ts";
import type { KitLevelId } from "./kit-routes.ts";

export type KitPageRef = string;

type GroupedPage = Extract<KitPage, { readonly group: string }>;

const leafFor = (page: KitPage): NavLeaf<KitPageRef> => ({
  icon: page.icon,
  id: `${page.level}/${page.id}`,
  label: page.title,
  page: `${page.level}/${page.id}`,
});

const unusedLeaf = (): NavLeaf<KitPageRef> => ({
  icon: CircleHelp,
  id: "parts/unused",
  label: "Not used yet",
  page: "parts/unused",
});

const overviewLeaf = (): NavLeaf<KitPageRef> => ({
  icon: House,
  id: "overview",
  label: "Overview",
  page: "overview",
});

const levelIcon = (level: "blocks" | "examples" | "parts"): IconNode =>
  Match.value(level).pipe(
    Match.when("blocks", () => Blocks),
    Match.when("examples", () => LayoutGrid),
    Match.when("parts", () => Layers),
    Match.exhaustive
  );

const levelLabel = (level: KitLevelId): string =>
  Match.value(level).pipe(
    Match.when("blocks", () => "Blocks"),
    Match.when("examples", () => "Examples"),
    Match.when("parts", () => "Parts"),
    Match.when("style", () => "Style"),
    Match.exhaustive
  );

const groupBranches = (
  level: "blocks" | "examples" | "parts",
  pages: readonly GroupedPage[]
): Arr.NonEmptyReadonlyArray<NavNode<KitPageRef>> => [
  {
    icon: LayoutList,
    id: `${level}/all`,
    label: `All ${Str.toLowerCase(levelLabel(level))}`,
    page: level,
    tabLabel: "All",
  },
  ...Arr.map(
    Rec.toEntries(Arr.groupBy(pages, (page): string => page.group)),
    ([label, members]): NavBranch<KitPageRef> => ({
      children: Arr.map(members, leafFor),
      icon: Arr.headNonEmpty(members).icon,
      id: `${level}/${label}`,
      label,
    })
  ),
  ...(level === "parts" ? [unusedLeaf()] : []),
];

const levelBranch = (
  level: "blocks" | "examples" | "parts",
  pages: readonly KitPage[]
): NavBranch<KitPageRef> => ({
  children: groupBranches(
    level,
    Arr.filter(pages, (page): page is GroupedPage => "group" in page)
  ),
  icon: levelIcon(level),
  id: level,
  label: levelLabel(level),
});

const styleItems = (
  style: readonly KitPage[]
): Arr.NonEmptyReadonlyArray<NavNode<KitPageRef>> => {
  const first = Option.getOrUndefined(Arr.head(style));

  if (first === undefined) {
    return [unusedLeaf()];
  }

  return [leafFor(first), ...Arr.map(Arr.drop(style, 1), leafFor)];
};

export const kitMenuSpace = (): NavSpace<KitPageRef> => {
  const examples = Arr.filter(kitPages, (page) => page.level === "examples");
  const blocks = Arr.filter(kitPages, (page) => page.level === "blocks");
  const parts = Arr.filter(kitPages, (page) => page.level === "parts");
  const style = Arr.filter(kitPages, (page) => page.level === "style");

  const groups: Arr.NonEmptyReadonlyArray<NavGroup<KitPageRef>> = [
    { items: [overviewLeaf()], label: null },
    {
      items: [
        levelBranch("examples", examples),
        levelBranch("blocks", blocks),
        levelBranch("parts", parts),
      ],
      label: "Build with",
    },
    {
      items: styleItems(style),
      label: "Style",
    },
  ];

  return {
    groups,
    hue: "hue-violet",
    id: "kit",
    kind: "Gallery",
    name: "UI kit",
    parent: null,
  };
};

export const kitPageById = (level: string, id: string): KitPage | undefined =>
  Option.getOrUndefined(
    Arr.findFirst(kitPages, (page) => page.level === level && page.id === id)
  );

export const kitTitleFor = (level: string, id: string): string =>
  kitPageById(level, id)?.title ?? "Not found";

export const levelOf = (level: string): KitLevelId | null =>
  isKitLevelId(level) ? level : null;

const searchItemsFor = (
  nodes: readonly ShellGroup["items"][number][],
  path: readonly string[]
): readonly ShellSearchItem[] =>
  Arr.flatMap(nodes, (node) =>
    isShellBranch(node)
      ? searchItemsFor(node.children, [...path, node.label])
      : [
          {
            href: node.href,
            icon: node.icon,
            id: `kit-${node.id}`,
            kind: "page" as const,
            label: Arr.join([...path, node.label], " · "),
            page: node.page,
            projectId: node.projectId,
            tenantId: null,
          },
        ]
  );

export const searchGroupsFor = (
  groups: readonly ShellGroup[]
): readonly ShellSearchGroup[] => [
  {
    items: Arr.flatMap(groups, (group) => searchItemsFor(group.items, [])),
    label: "Kit pages",
  },
];

export interface KitShellInputs<Msg> {
  readonly body: ShellOptions<Msg>["body"];
  readonly compact: boolean;
  readonly escapeMessage: Msg | null;
  readonly keyboardOpen: boolean;
  readonly menuSheetOpen: boolean;
  readonly railStackOpenId: string | null;
  readonly searchOpen: boolean;
  readonly searchQuery: string;
  readonly searchTriggerId: string;
  readonly switcherOpen: boolean;
  readonly touchTargets: boolean;
  readonly viewportNative: boolean;
  readonly insetBottom: number;
  readonly mode: "bar" | "open" | "over" | "rail";
}

const placeFor = ({
  parents,
}: ResolvedNav<KitPageRef>): PhoneBarOptions<never>["place"] =>
  Option.match(Arr.last(parents), {
    onNone: () => ({
      current: "UI kit",
      hue: "hue-violet",
      tile: "workspace",
    }),
    onSome: ({ label }) => ({ current: label, hue: "hue-violet", tile: null }),
  });

const upFor = ({
  parents,
}: ResolvedNav<KitPageRef>): PhoneBarOptions<never>["up"] => {
  const [level, group] = parents;

  if (level === undefined) {
    return null;
  }

  const page = group === undefined ? "overview" : level.id;

  return {
    href: kitHrefFor(page),
    label: group === undefined ? "UI kit" : level.label,
    page,
  };
};

export const shellOptionsFor = <Msg>(
  input: KitShellInputs<Msg>,
  resolved: ResolvedNav<KitPageRef>,
  branchState: ShellBranchState,
  messages: ShellMessages<Msg>
): ShellOptions<Msg> => {
  const groups = shellGroupsFor(resolved, kitHrefFor, branchState);

  const sidebarOptions = {
    accountHref: "/kit",
    accountPage: "overview",
    back: null,
    groups,
    hue: "hue-violet" as const,
    kind: "Gallery",
    messages,
    name: "UI kit",
    switcher: {
      failed: false,
      onOpenAccount: messages.onNavigate("overview"),
      onSwitch: () => messages.onCloseWorkspaceSwitcher,
      user: null,
      workspaces: null,
    },
    tile: "workspace" as const,
    touchTargets: input.touchTargets,
    user: null,
    workspaceOpen: input.switcherOpen,
  };

  const openSidebar =
    input.mode === "open" || input.mode === "over" ? sidebarOptions : null;

  const railSidebar =
    input.mode === "rail"
      ? {
          ...sidebarOptions,
          back: false,
          compact: input.compact,
          railStackOpenId: input.railStackOpenId,
        }
      : null;

  const phoneBar: PhoneBarOptions<Msg> | null =
    input.mode === "bar"
      ? {
          accountHref: "/kit",
          accountPage: "overview",
          formOnly: false,
          mainAction: {
            ariaLabel: "Look",
            icon: Palette,
            id: "kit-look",
            label: "Look",
            onPress: messages.onNewTask,
          },
          messages,
          place: placeFor(resolved),
          tabs: shellSiblingsFor(resolved, kitHrefFor, branchState),
          tabsLabel: "Kit pages",
          up: upFor(resolved),
          user: null,
        }
      : null;

  const menuSheet: MenuSheetOptions<Msg> = {
    edgeToEdge: input.viewportNative,
    groups,
    insetBottom: input.insetBottom,
    kind: "Gallery",
    messages,
    name: "UI kit",
    open: input.menuSheetOpen,
    hue: "hue-violet",
    tile: "workspace",
    user: null,
  };

  const searchDialog: SearchDialogOptions<Msg> = {
    edgeToEdge: input.viewportNative,
    insetBottom: input.insetBottom,
    groups: searchGroupsFor(groups),
    messages,
    open: input.searchOpen,
    phone: input.mode === "bar",
    query: input.searchQuery,
    triggerId: input.searchTriggerId,
  };

  return {
    body: input.body,
    escapeMessage: input.escapeMessage,
    className: "hue-violet",
    keyboardOpen: input.keyboardOpen,
    menuSheet,
    messages,
    mode: input.mode,
    openSidebar,
    phoneBar,
    railSidebar,
    searchDialog,
    workspaceSheet: {
      edgeToEdge: input.viewportNative,
      insetBottom: input.insetBottom,
      failed: false,
      onCancel: messages.onCloseWorkspaceSwitcher,
      onOpenAccount: messages.onNavigate("overview"),
      onSwitch: () => messages.onCloseWorkspaceSwitcher,
      open: input.switcherOpen,
      user: null,
      workspaces: null,
    },
  };
};
