import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Str from "effect/String";
import { Building2, LogOut, Plus } from "lucide";

import type { WorkspacesView } from "../../shared/api/workspaces-query.ts";
import type { SessionUser } from "../../shared/auth/index.ts";
import { roleLabel } from "../../shared/ui/blocks/role-label.ts";
import type {
  ShellBranch,
  ShellGroup,
  ShellLeaf,
  ShellNode,
  ShellSearchGroup,
  ShellSearchItem,
  ShellTone,
  ShellUser,
  ShellWorkspaceOption,
} from "../../shared/ui/blocks/shell/shell-types.ts";
import { initialsFor } from "../../shared/ui/blocks/shell/shell-types.ts";
import type { NavBranch, NavNode, NavSpace, ResolvedNav } from "./nav-model.ts";
import { isBranch, openPage, spaceItems } from "./nav-model.ts";
import type { AppPage } from "./spaces.ts";
import { spaces } from "./spaces.ts";

export interface ShellBranchState {
  readonly closedIds: readonly string[];
  readonly openIds: readonly string[];
}

const toneForDistance = (distance: number): ShellTone =>
  distance <= 0 ? "nav-3" : distance === 1 ? "nav-2" : "nav-1";

const parentIndexOf = <Page extends string>(
  parents: readonly NavBranch<Page>[],
  id: string
): number => {
  let index = -1;

  for (const [position, parent] of parents.entries()) {
    if (parent.id === id) {
      index = position;
    }
  }

  return index;
};

const behindFor = <Page extends string>(
  parents: readonly NavBranch<Page>[],
  branchIndex: number
): readonly ("nav-1" | "nav-2")[] => {
  const behind: ("nav-1" | "nav-2")[] = [];

  for (const [position] of Arr.take(parents, branchIndex + 1).entries()) {
    const tone = toneForDistance(parents.length - position);

    if (tone === "nav-1" || tone === "nav-2") {
      behind.push(tone);
    }
  }

  return behind;
};

export const isBranchExpanded = <Page extends string>(
  resolved: ResolvedNav<Page, string>,
  branchId: string,
  state: ShellBranchState
): boolean =>
  parentIndexOf(resolved.parents, branchId) >= 0
    ? !Arr.some(state.closedIds, (id) => id === branchId)
    : Arr.some(state.openIds, (id) => id === branchId);

interface Conversion<Page extends string> {
  readonly currentPage: Page;
  readonly hrefFor: (page: Page) => string;
  readonly resolved: ResolvedNav<Page, string>;
  readonly state: ShellBranchState;
}

const toShellNode = <Page extends string>(
  node: NavNode<Page>,
  context: Conversion<Page>
): ShellNode => {
  if (!isBranch(node)) {
    const leaf: ShellLeaf = {
      current: node.page === context.currentPage,
      href: context.hrefFor(node.page),
      icon: node.icon,
      id: node.id,
      label: node.label,
      page: node.page,
      tone: node.page === context.currentPage ? "nav-3" : null,
    };

    return leaf;
  }

  const branchIndex = parentIndexOf(context.resolved.parents, node.id);
  const ancestor = branchIndex >= 0;
  const distance = ancestor
    ? context.resolved.parents.length - branchIndex
    : -1;

  const branch: ShellBranch = {
    behind: ancestor ? behindFor(context.resolved.parents, branchIndex) : [],
    children: Arr.map(node.children, (child) => toShellNode(child, context)),
    current: ancestor,
    expanded: isBranchExpanded(context.resolved, node.id, context.state),
    href: context.hrefFor(openPage(node)),
    icon: node.icon,
    id: node.id,
    label: node.label,
    openPage: openPage(node),
    tone: ancestor ? toneForDistance(distance) : null,
  };

  return branch;
};

export const shellGroupsFor = <Page extends string>(
  resolved: ResolvedNav<Page, string>,
  hrefFor: (page: Page) => string,
  state: ShellBranchState
): readonly ShellGroup[] => {
  const context: Conversion<Page> = {
    currentPage: resolved.current.page,
    hrefFor,
    resolved,
    state,
  };

  return Arr.map(resolved.space.groups, (group) => ({
    items: Arr.map(group.items, (node) => toShellNode(node, context)),
    label: group.label,
  }));
};

export const shellSiblingsFor = <Page extends string>(
  resolved: ResolvedNav<Page, string>,
  hrefFor: (page: Page) => string,
  state: ShellBranchState
): readonly ShellNode[] => {
  const context: Conversion<Page> = {
    currentPage: resolved.current.page,
    hrefFor,
    resolved,
    state,
  };

  return Arr.map(resolved.siblings, (node) => toShellNode(node, context));
};

export const labelForPage = <Page extends string>(
  allSpaces: readonly NavSpace<Page, string>[],
  page: Page
): string | null => {
  const findLabel = (nodes: readonly NavNode<Page>[]): string | null => {
    for (const node of nodes) {
      if (isBranch(node)) {
        const found = findLabel(node.children);

        if (found !== null) {
          return found;
        }
      } else if (node.page === page) {
        return node.label;
      }
    }

    return null;
  };

  for (const space of allSpaces) {
    const found = findLabel(spaceItems(space));

    if (found !== null) {
      return found;
    }
  }

  return null;
};

const hrefs: Readonly<Record<AppPage, string>> = {
  Account: "/account",
  AccountSettings: "/account/settings",
  AccountWorkspaces: "/account/workspaces",
  Charts: "/charts",
  Home: "/",
  Members: "/members",
  TasksAll: "/tasks/all",
  TasksDone: "/tasks/done",
  TasksToday: "/tasks/today",
  TasksUpcoming: "/tasks/upcoming",
};

export const hrefForPage = (page: AppPage): string => hrefs[page];

const pageItemFor = (node: NavNode<AppPage>): ShellSearchItem => {
  const page = openPage(node);

  return {
    href: hrefs[page],
    icon: node.icon,
    id: `page-${node.id}`,
    kind: "page",
    label: node.label,
    page,
    tenantId: null,
  };
};

export const searchGroupsFor = (
  workspaceName: string,
  workspaces: readonly ShellWorkspaceOption[]
): readonly ShellSearchGroup[] => {
  const groups: ShellSearchGroup[] = [];

  for (const [index, space] of spaces.entries()) {
    groups.push({
      items: Arr.map(spaceItems(space), pageItemFor),
      label: index === 0 ? `In ${workspaceName}` : space.kind,
    });
  }

  groups.push({
    items: [
      {
        href: "/tasks/new",
        icon: Plus,
        id: "new-task",
        kind: "new-task",
        label: "New task",
        page: "NewTask",
        tenantId: null,
      },
      {
        href: null,
        icon: LogOut,
        id: "sign-out",
        kind: "sign-out",
        label: "Sign out",
        page: null,
        tenantId: null,
      },
    ],
    label: "Do",
  });

  if (workspaces.length > 0) {
    groups.push({
      items: Arr.map(workspaces, (workspace) => ({
        href: null,
        icon: Building2,
        id: `workspace-${workspace.tenantId}`,
        kind: "workspace",
        label: workspace.name,
        page: null,
        tenantId: workspace.tenantId,
      })),
      label: "Go to",
    });
  }

  return groups;
};

export const searchItemsMatching = (
  groups: readonly ShellSearchGroup[],
  query: string
): readonly ShellSearchItem[] => {
  const needle = Str.toLowerCase(Str.trim(query));

  return Arr.flatMap(groups, (group) =>
    Arr.filter(
      group.items,
      (item) =>
        needle === "" || Str.includes(Str.toLowerCase(item.label), needle)
    )
  );
};

export const initialSearchIndex = (count: number): number =>
  count > 0 ? 0 : -1;

export const moveSearchIndex = (
  activeIndex: number,
  count: number,
  delta: number
): number => {
  if (count <= 0) {
    return -1;
  }

  const base = activeIndex < 0 ? (delta < 0 ? count : -1) : activeIndex;

  return Num.clamp(base + delta, { maximum: count - 1, minimum: 0 });
};

export const workspaceOptionsFor = (
  view: WorkspacesView | null
): readonly ShellWorkspaceOption[] | null =>
  view === null
    ? null
    : Arr.map(view.workspaces, (workspace) => ({
        current: workspace.tenantId === view.currentTenantId,
        name: workspace.name,
        role: roleLabel(workspace.roleKey),
        tenantId: workspace.tenantId,
      }));

export const shellUserFor = (user: SessionUser | null): ShellUser => {
  if (user === null) {
    return {
      email: "",
      initials: "?",
      name: "Your account",
      unverified: false,
    };
  }

  const name = Str.trim(user.name) === "" ? user.email : user.name;

  return {
    email: user.email,
    initials: initialsFor(name),
    name,
    unverified: !user.emailVerified,
  };
};
