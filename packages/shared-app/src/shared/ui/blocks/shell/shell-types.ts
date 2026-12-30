import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { IconNode } from "lucide";

import type { HueClass } from "#lib/hue";

export type ShellTone = "nav-1" | "nav-2" | "nav-3" | null;

export interface ShellLeaf<Page = string> {
  readonly current: boolean;
  readonly href: string;
  readonly icon: IconNode;
  readonly id: string;
  readonly label: string;
  readonly page: Page;
  readonly tone: ShellTone;
}

export interface ShellBranch<Page = string> {
  readonly behind: readonly ("nav-1" | "nav-2")[];
  readonly children: readonly ShellNode<Page>[];
  readonly current: boolean;
  readonly expanded: boolean;
  readonly href: string;
  readonly icon: IconNode;
  readonly id: string;
  readonly label: string;
  readonly openPage: Page;
  readonly tone: ShellTone;
}

export type ShellNode<Page = string> = ShellBranch<Page> | ShellLeaf<Page>;

export const isShellBranch = <Page>(
  node: ShellNode<Page>
): node is ShellBranch<Page> => "children" in node;

export interface ShellGroup<Page = string> {
  readonly items: readonly ShellNode<Page>[];
  readonly label: string | null;
}

export interface ShellWorkspaceOption {
  readonly current: boolean;
  readonly name: string;
  readonly hue: HueClass;
  readonly role: string;
  readonly tenantId: string;
}

export type ShellSearchItemKind =
  | "new-task"
  | "page"
  | "sign-out"
  | "workspace";

export interface ShellSearchItem<Page = string> {
  readonly href: string | null;
  readonly icon: IconNode;
  readonly id: string;
  readonly kind: ShellSearchItemKind;
  readonly label: string;
  readonly page: Page | null;
  readonly hue?: HueClass | undefined;
  readonly tenantId: string | null;
}

export interface ShellSearchGroup<Page = string> {
  readonly items: readonly ShellSearchItem<Page>[];
  readonly label: string;
}

export interface ShellUser {
  readonly email: string;
  readonly initials: string;
  readonly name: string;
  readonly unverified: boolean;
}

export interface ShellMessages<Msg, Page = string> {
  readonly onActivateSearchItem: (item: ShellSearchItem<Page>) => Msg;
  readonly onCloseOver: Msg;
  readonly onCloseRailStack: Msg;
  readonly onCloseSearch: Msg;
  readonly onCloseSheetMenu: Msg;
  readonly onCloseWorkspaceSwitcher: Msg;
  readonly onNavigate: (page: Page) => Msg;
  readonly onNewTask: Msg;
  readonly onOpenRailStack: (branchId: string) => Msg;
  readonly onOpenSearch: (triggerId: string) => Msg;
  readonly onOpenWorkspaceSwitcher: Msg;
  readonly onSearchMove: (delta: number) => Msg;
  readonly onSearchQuery: (value: string) => Msg;
  readonly onSwitchWorkspace: (tenantId: string) => Msg;
  readonly onToggleBranch: (branchId: string) => Msg;
  readonly onToggleSheetMenu: Msg;
  readonly onToggleSidebar: Msg;
}

export const searchGroupsMatching = <Page>(
  groups: readonly ShellSearchGroup<Page>[],
  query: string
): readonly ShellSearchGroup<Page>[] => {
  const needle = Str.toLowerCase(Str.trim(query));

  if (needle === "") {
    return groups;
  }

  return Arr.flatMap(groups, (group) => {
    const items = Arr.filter(group.items, (item) =>
      Str.includes(Str.toLowerCase(item.label), needle)
    );

    return items.length === 0 ? [] : [{ items, label: group.label }];
  });
};

export const initialsFor = (name: string): string => {
  const words = Arr.filter(Str.split(Str.trim(name), " "), (word) =>
    Str.isNonEmpty(Str.trim(word))
  );

  const first = Option.getOrElse(Arr.get(words, 0), () => "");
  const second = Option.getOrElse(Arr.get(words, 1), () => "");

  return words.length === 0
    ? "?"
    : Str.toUpperCase(`${Str.slice(first, 0, 1)}${Str.slice(second, 0, 1)}`);
};
