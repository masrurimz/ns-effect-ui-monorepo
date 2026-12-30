import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import type { IconNode } from "lucide";

interface NavItem {
  readonly icon: IconNode;
  readonly id: string;
  readonly label: string;
}

export interface NavLeaf<Page extends string> extends NavItem {
  readonly page: Page;
}

export interface NavBranch<Page extends string> extends NavItem {
  readonly children: Arr.NonEmptyReadonlyArray<NavNode<Page>>;
}

export type NavNode<Page extends string> = NavBranch<Page> | NavLeaf<Page>;

export interface NavGroup<Page extends string> {
  readonly items: Arr.NonEmptyReadonlyArray<NavNode<Page>>;
  readonly label: string | null;
}

export interface NavSpace<Page extends string, Id extends string = string> {
  readonly groups: Arr.NonEmptyReadonlyArray<NavGroup<Page>>;
  readonly id: Id;
  readonly kind: string;
  readonly parent: Id | null;
}

export interface NavUp<Page extends string> {
  readonly label: Option.Option<string>;
  readonly page: Page;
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
  parents: readonly NavBranch<Page>[]
): Option.Option<Trail<Page>> =>
  Arr.findFirst(siblings, (node) => {
    if (isBranch(node)) {
      return findTrail(node.children, page, [...parents, node]);
    }

    return node.page === page
      ? Option.some({ current: node, parents, siblings })
      : Option.none();
  });

const findUp = <Page extends string, Id extends string>(
  spaces: readonly NavSpace<Page, Id>[],
  space: NavSpace<Page, Id>,
  parents: readonly NavBranch<Page>[]
): Option.Option<NavUp<Page>> => {
  if (parents.length > 0) {
    const grandparent = Arr.get(parents, parents.length - 2);

    return Option.some({
      label: Option.map(grandparent, (node) => node.label),
      page: Option.match(grandparent, {
        onNone: () => spaceHome(space),
        onSome: openPage,
      }),
    });
  }

  return Option.map(
    Arr.findFirst(spaces, (candidate) => candidate.id === space.parent),
    (parent) => ({ label: Option.none(), page: spaceHome(parent) })
  );
};

export const resolveNav = <Page extends string, Id extends string>(
  spaces: readonly NavSpace<Page, Id>[],
  page: Page
): Option.Option<ResolvedNav<Page, Id>> =>
  Arr.findFirst(spaces, (space) =>
    Option.map(findTrail(spaceItems(space), page, []), (trail) => ({
      ...trail,
      space,
      up: findUp(spaces, space, trail.parents),
    }))
  );
