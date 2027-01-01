import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import type { NavBranch, NavNode, NavSpace, ResolvedNav } from "./nav-model.ts";
import { isBranch, openTarget, spaceItems } from "./nav-model.ts";
import type {
  ShellBranch,
  ShellGroup,
  ShellLeaf,
  ShellNode,
  ShellTone,
} from "./shell-types.ts";

export interface ShellBranchState {
  readonly closedIds: readonly string[];
  readonly openIds: readonly string[];
}

const toneFor = (index: number, distance: number): ShellTone => {
  if (distance <= 0) {
    return "nav-3";
  }

  if (index === 0) {
    return "nav-1";
  }

  return distance === 1 ? "nav-2" : "nav-1";
};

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
    const tone = toneFor(position, parents.length - position);

    if (tone === "nav-1" || tone === "nav-2") {
      behind.push(tone);
    }
  }

  return behind;
};

export const isBranchExpanded = <Page extends string>(
  resolved: ResolvedNav<Page>,
  branchId: string,
  state: ShellBranchState
): boolean =>
  parentIndexOf(resolved.parents, branchId) >= 0
    ? !Arr.some(state.closedIds, (id) => id === branchId)
    : Arr.some(state.openIds, (id) => id === branchId);

interface Conversion<Page extends string> {
  readonly currentPage: Page;
  readonly currentProjectId: string | undefined;
  readonly hrefFor: (page: Page, projectId?: string) => string;
  readonly resolved: ResolvedNav<Page>;
  readonly state: ShellBranchState;
}

const toShellNode = <Page extends string>(
  node: NavNode<Page>,
  context: Conversion<Page>
): ShellNode<Page> => {
  if (!isBranch(node)) {
    const isCurrent =
      node.page === context.currentPage &&
      node.projectId === context.currentProjectId;

    const leaf: ShellLeaf<Page> = {
      badge: node.badge,
      current: isCurrent,
      detail: node.detail,
      href: context.hrefFor(node.page, node.projectId),
      icon: node.icon,
      id: node.id,
      label: node.label,
      page: node.page,
      projectId: node.projectId,
      tileHue: node.tileHue,
      tone: isCurrent ? "nav-3" : null,
    };

    return leaf;
  }

  const branchIndex = parentIndexOf(context.resolved.parents, node.id);
  const ancestor = branchIndex >= 0;

  const distance = ancestor
    ? context.resolved.parents.length - branchIndex
    : -1;

  const target = openTarget(node);

  const branch: ShellBranch<Page> = {
    badge: node.badge,
    behind: ancestor ? behindFor(context.resolved.parents, branchIndex) : [],
    children: Arr.map(node.children, (child) => toShellNode(child, context)),
    current: ancestor,
    expanded: isBranchExpanded(context.resolved, node.id, context.state),
    href: context.hrefFor(target.page, target.projectId),
    icon: node.icon,
    id: node.id,
    label: node.label,
    openPage: target.page,
    projectId: node.projectId,
    tone: ancestor ? toneFor(branchIndex, distance) : null,
  };

  return branch;
};

export const shellGroupsFor = <Page extends string>(
  resolved: ResolvedNav<Page>,
  hrefFor: (page: Page, projectId?: string) => string,
  state: ShellBranchState
): readonly ShellGroup<Page>[] => {
  const context: Conversion<Page> = {
    currentPage: resolved.current.page,
    currentProjectId: resolved.current.projectId,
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
  resolved: ResolvedNav<Page>,
  hrefFor: (page: Page, projectId?: string) => string,
  state: ShellBranchState
): readonly ShellNode<Page>[] => {
  const context: Conversion<Page> = {
    currentPage: resolved.current.page,
    currentProjectId: resolved.current.projectId,
    hrefFor,
    resolved,
    state,
  };

  const tabs = Arr.filter(
    resolved.siblings,
    (node) => isBranch(node) || node.tileHue === undefined
  );

  return Arr.map(tabs, (node) =>
    toShellNode(
      isBranch(node) ? node : { ...node, label: node.tabLabel ?? node.label },
      context
    )
  );
};

export const labelForPage = <Page extends string>(
  allSpaces: readonly NavSpace<Page>[],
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

export const parentLabelForPage = <Page extends string>(
  allSpaces: readonly NavSpace<Page>[],
  page: Page
): string | null => {
  const findParent = (
    nodes: readonly NavNode<Page>[],
    parents: readonly NavBranch<Page>[]
  ): string | null => {
    for (const node of nodes) {
      if (isBranch(node)) {
        const found = findParent(node.children, [...parents, node]);

        if (found !== null) {
          return found;
        }
      } else if (node.page === page) {
        return Arr.last(parents).pipe(
          Option.getOrUndefined,
          (parent) => parent?.label ?? null
        );
      }
    }

    return null;
  };

  for (const space of allSpaces) {
    const found = findParent(spaceItems(space), []);

    if (found !== null) {
      return found;
    }
  }

  return null;
};
