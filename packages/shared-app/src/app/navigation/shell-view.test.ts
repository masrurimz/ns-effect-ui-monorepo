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
  initialSearchIndex,
  isBranchExpanded,
  moveSearchIndex,
  searchGroupsFor,
  searchItemsMatching,
  shellGroupsFor,
  shellSiblingsFor,
  workspaceOptionsFor,
} from "./shell-view.ts";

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

describe("shellGroupsFor on a three-level tree", () => {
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
});

describe("search groups", () => {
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
});
