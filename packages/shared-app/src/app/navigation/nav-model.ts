import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { IconNode } from "lucide";

import type { HueClass } from "../../shared/lib/hue.ts";
import type { ShellBadge } from "../../shared/ui/blocks/index.ts";

export type NavBadge = ShellBadge;

interface NavItem {
  readonly badge?: ShellBadge | undefined;
  readonly icon: IconNode;
  readonly id: string;
  readonly label: string;
}

export interface NavLeaf<Page extends string> extends NavItem {
  readonly detail?: string | undefined;
  readonly tabLabel?: string | undefined;
  readonly tileHue?: HueClass | undefined;
  readonly page: Page;
  readonly projectId?: string | undefined;
}

export interface NavBranch<Page extends string> extends NavItem {
  readonly children: Arr.NonEmptyReadonlyArray<NavNode<Page>>;
  readonly projectId?: string | undefined;
}

export type NavNode<Page extends string> = NavBranch<Page> | NavLeaf<Page>;

export interface NavGroup<Page extends string> {
  readonly items: Arr.NonEmptyReadonlyArray<NavNode<Page>>;
  readonly label: string | null;
}

export interface NavSpace<Page extends string, Id extends string = string> {
  readonly groups: Arr.NonEmptyReadonlyArray<NavGroup<Page>>;
  readonly id: Id;
  readonly hue: HueClass | null;
  readonly kind: string;
  readonly name: string | null;
  readonly parent: { readonly id: Id; readonly page: Page } | null;
}

export interface NavUp<Page extends string> {
  readonly label: Option.Option<string>;
  readonly page: Page;
  readonly projectId: string | undefined;
}

export interface ResolvedNav<Page extends string, Id extends string = string> {
  readonly current: NavLeaf<Page>;
  readonly parents: readonly NavBranch<Page>[];
  readonly siblings: readonly NavNode<Page>[];
  readonly space: NavSpace<Page, Id>;
  readonly up: Option.Option<NavUp<Page>>;
}

export const isBranch = <Page extends string>(
  node: NavNode<Page>
): node is NavBranch<Page> => "children" in node;

export const openPage = <Page extends string>(node: NavNode<Page>): Page =>
  isBranch(node) ? openPage(Arr.headNonEmpty(node.children)) : node.page;

export interface NavTarget<Page extends string> {
  readonly page: Page;
  readonly projectId: string | undefined;
}

export const openTarget = <Page extends string>(
  node: NavNode<Page>
): NavTarget<Page> =>
  isBranch(node)
    ? openTarget(Arr.headNonEmpty(node.children))
    : { page: node.page, projectId: node.projectId };

export const spaceItems = <Page extends string, Id extends string>(
  space: NavSpace<Page, Id>
): readonly NavNode<Page>[] =>
  Arr.flatMap(space.groups, (group) => group.items);

export const spaceHome = <Page extends string, Id extends string>(
  space: NavSpace<Page, Id>
): Page => openPage(Arr.headNonEmpty(Arr.headNonEmpty(space.groups).items));

interface Trail<Page extends string> {
  readonly current: NavLeaf<Page>;
  readonly parents: readonly NavBranch<Page>[];
  readonly siblings: readonly NavNode<Page>[];
}

const findTrail = <Page extends string>(
  siblings: readonly NavNode<Page>[],
  page: Page,
  projectId: string | undefined,
  parents: readonly NavBranch<Page>[]
): Option.Option<Trail<Page>> =>
  Arr.findFirst(siblings, (node) => {
    if (isBranch(node)) {
      return findTrail(node.children, page, projectId, [...parents, node]);
    }

    return node.page === page &&
      (node.projectId === undefined || node.projectId === projectId)
      ? Option.some({ current: node, parents, siblings })
      : Option.none();
  });

const findUp = <Page extends string, Id extends string>(
  space: NavSpace<Page, Id>,
  parents: readonly NavBranch<Page>[]
): Option.Option<NavUp<Page>> => {
  if (parents.length > 0) {
    const grandparent = Arr.get(parents, parents.length - 2);

    const target = Option.match(grandparent, {
      onNone: () => ({
        page: spaceHome(space),
        projectId: spaceProjectId(space),
      }),
      onSome: openTarget,
    });

    return Option.some({
      label: Option.map(grandparent, (node) => node.label),
      page: target.page,
      projectId: target.projectId,
    });
  }

  return Option.map(Option.fromNullOr(space.parent), (parent) => ({
    label: Option.none(),
    page: parent.page,
    projectId: undefined,
  }));
};

const spaceProjectId = <Page extends string, Id extends string>(
  space: NavSpace<Page, Id>
): string | undefined =>
  openTarget(Arr.headNonEmpty(Arr.headNonEmpty(space.groups).items)).projectId;

export const resolveNav = <Page extends string, Id extends string>(
  spaces: readonly NavSpace<Page, Id>[],
  page: Page,
  projectId?: string
): Option.Option<ResolvedNav<Page, Id>> => {
  const ordered =
    projectId === undefined
      ? spaces
      : [
          ...Arr.filter(spaces, (space) => space.id === `project:${projectId}`),
          ...Arr.filter(spaces, (space) => space.id !== `project:${projectId}`),
        ];

  return Arr.findFirst(ordered, (space) =>
    Option.map(findTrail(spaceItems(space), page, projectId, []), (trail) => ({
      ...trail,
      space,
      up: findUp(space, trail.parents),
    }))
  );
};
