import { assert, describe, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import { House } from "lucide";

import { hueClassFor } from "../../shared/lib/hue.ts";
import type { ShellBranch, ShellNode } from "../../shared/ui/blocks/index.ts";
import { isShellBranch } from "../../shared/ui/blocks/index.ts";
import { resolveNav } from "./nav-model.ts";
import type { NavNode, NavSpace } from "./nav-model.ts";
import {
  hrefForPage,
  initialSearchIndex,
  isBranchExpanded,
  labelForPage,
  moveSearchIndex,
  searchGroupsFor,
  searchItemsMatching,
  shellGroupsFor,
  shellSiblingsFor,
  shellUserFor,
  workspaceOptionsFor,
} from "./shell-view.ts";
import { pageOf, spaces } from "./spaces.ts";
import type { AppPage } from "./spaces.ts";

type DeepPage = "DeepLeaf" | "Home" | "Settings" | "Sibling";

const leaf = (page: DeepPage): NavNode<DeepPage> => ({
  icon: House,
  id: page,
  label: page,
  page,
});

const deepSpaces: readonly NavSpace<DeepPage>[] = [
  {
    groups: [
      {
        items: [
          leaf("Home"),
          {
            children: [
              {
                children: [leaf("DeepLeaf"), leaf("Sibling")],
                icon: House,
                id: "middle",
                label: "Middle",
              },
              leaf("Settings"),
            ],
            icon: House,
            id: "outer",
            label: "Outer",
          },
        ],
        label: null,
      },
    ],
    id: "main",
    kind: "Main",
    parent: null,
  },
];

const hrefFor = (page: DeepPage): string => `/${page}`;

const findBranch = (
  nodes: readonly ShellNode[],
  id: string
): ShellBranch | null => {
  for (const node of nodes) {
    if (isShellBranch(node)) {
      if (node.id === id) {
        return node;
      }

      const found = findBranch(node.children, id);

      if (found !== null) {
        return found;
      }
    }
  }

  return null;
};

const branchById = (nodes: readonly ShellNode[], id: string): ShellBranch => {
  const found = findBranch(nodes, id);

  if (found === null) {
    throw new Error(`no branch ${id}`);
  }

  return found;
};

const flatLeaves = (nodes: readonly ShellNode[]): readonly ShellNode[] =>
  Arr.flatMap(nodes, (node) =>
    isShellBranch(node) ? flatLeaves(node.children) : [node]
  );

const nodeById = (nodes: readonly ShellNode[], id: string): ShellNode =>
  Option.getOrThrow(Arr.findFirst(flatLeaves(nodes), (node) => node.id === id));

describe("shellGroupsFor on a three-level tree", () => {
  it("tones current leaf nav-3, parent nav-2, grandparent nav-1", () => {
    const resolved = Option.getOrThrow(resolveNav(deepSpaces, "DeepLeaf"));

    const groups = shellGroupsFor(resolved, hrefFor, {
      closedIds: [],
      openIds: [],
    });

    const items = groups[0]?.items ?? [];
    const outer = branchById(items, "outer");
    const middle = branchById(items, "middle");
    const deep = nodeById(items, "DeepLeaf");
    const sibling = nodeById(items, "Sibling");

    assert.strictEqual(deep.tone, "nav-3");
    assert.strictEqual(deep.current, true);
    assert.strictEqual(sibling.tone, null);
    assert.strictEqual(middle.tone, "nav-2");
    assert.strictEqual(middle.current, true);
    assert.strictEqual(outer.tone, "nav-1");
    assert.strictEqual(outer.current, true);
    assert.deepStrictEqual([...middle.behind], ["nav-1", "nav-2"]);
    assert.deepStrictEqual([...outer.behind], ["nav-1"]);
    assert.strictEqual(middle.expanded, true);
    assert.strictEqual(outer.expanded, true);
    assert.strictEqual(middle.href, "/DeepLeaf");
    assert.strictEqual(outer.openPage, "DeepLeaf");
  });

  it("collapses an ancestor from closedIds and opens a branch from openIds", () => {
    const resolved = Option.getOrThrow(resolveNav(deepSpaces, "Home"));
    const state = { closedIds: [], openIds: ["outer"] };
    const groups = shellGroupsFor(resolved, hrefFor, state);
    const outer = branchById(groups[0]?.items ?? [], "outer");

    assert.strictEqual(outer.expanded, true);
    assert.strictEqual(outer.tone, null);
    assert.deepStrictEqual([...outer.behind], []);

    const deepResolved = Option.getOrThrow(resolveNav(deepSpaces, "DeepLeaf"));

    assert.strictEqual(
      isBranchExpanded(deepResolved, "middle", {
        closedIds: ["middle"],
        openIds: [],
      }),
      false
    );

    const closed = shellGroupsFor(deepResolved, hrefFor, {
      closedIds: ["middle"],
      openIds: [],
    });

    const middle = branchById(closed[0]?.items ?? [], "middle");

    assert.strictEqual(middle.expanded, false);
    assert.strictEqual(middle.tone, "nav-2");
  });

  it("gives the current level as phone siblings", () => {
    const resolved = Option.getOrThrow(resolveNav(deepSpaces, "DeepLeaf"));

    const siblings = shellSiblingsFor(resolved, hrefFor, {
      closedIds: [],
      openIds: [],
    });

    assert.deepStrictEqual(
      Arr.map(siblings, (node) => node.label),
      ["DeepLeaf", "Sibling"]
    );
    assert.strictEqual(siblings[0]?.tone, "nav-3");
    assert.strictEqual(siblings[1]?.tone, null);
  });

  it("finds labels by page", () => {
    assert.strictEqual(labelForPage(deepSpaces, "DeepLeaf"), "DeepLeaf");
    assert.strictEqual(labelForPage(deepSpaces, "Home"), "Home");
  });
});

describe("shellGroupsFor on the app menu", () => {
  it("tones Tasks today with nav-1 parent and no other fills", () => {
    const resolved = Option.getOrThrow(resolveNav(spaces, "TasksToday"));

    const groups = shellGroupsFor(resolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    const items = Arr.flatMap(groups, (group) => group.items);
    const tasks = branchById(items, "tasks");
    const today = nodeById(items, "today");
    const upcoming = nodeById(items, "upcoming");

    assert.strictEqual(today.tone, "nav-3");
    assert.strictEqual(tasks.tone, "nav-1");
    assert.strictEqual(tasks.expanded, true);
    assert.deepStrictEqual([...tasks.behind], ["nav-1"]);
    assert.strictEqual(upcoming.tone, null);
    assert.strictEqual(today.href, "/tasks/today");
    assert.strictEqual(tasks.href, "/tasks/today");
  });

  it("keeps unknown pages under Home", () => {
    assert.strictEqual(pageOf("NewTask"), "Home");
    assert.strictEqual(pageOf("NotFound"), "Home");
    assert.strictEqual(labelForPage(spaces, "Home" satisfies AppPage), "Home");
  });
});

describe("search groups", () => {
  it("lists workspace pages, account pages, actions, then workspaces", () => {
    const groups = searchGroupsFor("Studio Ruang", [
      {
        current: true,
        name: "Studio Ruang",
        hue: "hue-violet",
        role: "Chair",
        tenantId: "tenant-1",
      },
    ]);

    const labels = Arr.map(groups, (group) => group.label);

    assert.deepStrictEqual(labels, ["In Studio Ruang", "Do", "Go to"]);

    const pageItems = groups[0]?.items ?? [];

    assert.deepStrictEqual(
      Arr.map(pageItems, (item) => item.label),
      ["Home", "Tasks", "Charts", "Members"]
    );
    assert.strictEqual(pageItems[1]?.page, "TasksToday");
    assert.strictEqual(pageItems[1]?.href, "/tasks/today");

    const doItems = groups[1]?.items ?? [];

    assert.deepStrictEqual(
      Arr.map(doItems, (item) => item.kind),
      ["new-task", "sign-out"]
    );
  });

  it("filters by label without case and moves the active row", () => {
    const groups = searchGroupsFor("Studio Ruang", []);
    const matching = searchItemsMatching(groups, "TASK");

    assert.deepStrictEqual(
      Arr.map(matching, (item) => item.label),
      ["Tasks", "New task"]
    );
    assert.strictEqual(searchItemsMatching(groups, "  ")[0]?.label, "Home");
    assert.strictEqual(initialSearchIndex(matching.length), 0);
    assert.strictEqual(initialSearchIndex(0), -1);
    assert.strictEqual(moveSearchIndex(0, 2, 1), 1);
    assert.strictEqual(moveSearchIndex(1, 2, 1), 1);
    assert.strictEqual(moveSearchIndex(-1, 2, -1), 1);
    assert.strictEqual(moveSearchIndex(0, 0, 1), -1);
  });
});

describe("workspace options and user", () => {
  it("marks the current workspace and labels roles", () => {
    const options = workspaceOptionsFor({
      currentTenantId: "tenant-2",
      workspaces: [
        { name: "Studio Ruang", roleKey: "chair", tenantId: "tenant-1" },
        { name: "Warga", roleKey: "member", tenantId: "tenant-2" },
      ],
    });

    assert.deepStrictEqual(options, [
      {
        current: false,
        name: "Studio Ruang",
        hue: "hue-violet",
        role: "Chair",
        tenantId: "tenant-1",
      },
      {
        current: true,
        hue: hueClassFor({ roleKey: "member", tenantId: "tenant-2" }),
        name: "Warga",
        role: "Member",
        tenantId: "tenant-2",
      },
    ]);
    assert.strictEqual(workspaceOptionsFor(null), null);
  });

  it("builds the user tile data", () => {
    assert.deepStrictEqual(
      shellUserFor({
        email: "dewi@example.com",
        emailVerified: false,
        name: "Dewi Lestari",
      }),
      {
        email: "dewi@example.com",
        initials: "DL",
        name: "Dewi Lestari",
        unverified: true,
      }
    );
    assert.strictEqual(shellUserFor(null).name, "Your account");
  });
});
