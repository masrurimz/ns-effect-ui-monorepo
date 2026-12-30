import { assert, describe, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import type {
  ShellBranch,
  ShellLeaf,
  ShellNode,
} from "../../shared/ui/blocks/index.ts";
import { isShellBranch } from "../../shared/ui/blocks/index.ts";
import { resolveNav } from "./nav-model.ts";
import {
  hrefForPage,
  searchGroupsFor,
  shellGroupsFor,
  shellSiblingsFor,
} from "./shell-view.ts";
import { emptyBadges, spacesFor } from "./spaces.ts";
import type { ShellProject } from "./spaces.ts";

const projects: readonly ShellProject[] = [
  {
    canMoney: true,
    hue: "hue-violet",
    id: "lestari",
    invoicesWaiting: 2,
    name: "Lestari",
    note: "Home renovation",
  },
  {
    canMoney: false,
    hue: "hue-blue",
    id: "toko",
    invoicesWaiting: 0,
    name: "Toko Kita",
    note: "",
  },
];

const withBadges = {
  invitesWaiting: 3,
  openTasks: 4,
};

const findNode = (
  nodes: readonly ShellNode[],
  id: string
): ShellNode | null => {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    if (isShellBranch(node)) {
      const found = findNode(node.children, id);

      if (found !== null) {
        return found;
      }
    }
  }

  return null;
};

const allLeaves = (nodes: readonly ShellNode[]): readonly ShellLeaf[] =>
  Arr.flatMap(nodes, (node) =>
    isShellBranch(node) ? allLeaves(node.children) : [node]
  );

const branchById = (
  nodes: readonly ShellNode[],
  id: string
): ShellBranch | null => {
  const node = findNode(nodes, id);

  return node !== null && isShellBranch(node) ? node : null;
};

const leafById = (
  nodes: readonly ShellNode[],
  id: string
): ShellLeaf | null => {
  const node = findNode(nodes, id);

  return node !== null && !isShellBranch(node) ? node : null;
};

describe("project menu", () => {
  it("keeps two projects with one name apart in search", () => {
    const twins = Arr.map(["one", "two"], (id) => ({
      canMoney: true,
      hue: "hue-blue" as const,
      id,
      invoicesWaiting: 0,
      name: "Renovation",
      note: "",
    }));

    const groups = searchGroupsFor("Studio", [], spacesFor(twins, emptyBadges));
    const items = Arr.flatMap(groups, (group) => group.items);

    assert.strictEqual(
      new Set(Arr.map(items, (item) => item.id)).size,
      items.length
    );
    assert.strictEqual(
      new Set(Arr.map(items, (item) => item.label)).size,
      items.length
    );
    assert.isTrue(
      Arr.some(
        items,
        (item) =>
          item.projectId === "two" && item.label === "Renovation · Overview (2)"
      )
    );
  });

  it("lists the first projects beside the full list", () => {
    const navSpaces = spacesFor(projects, emptyBadges);

    const groups = shellGroupsFor(
      Option.getOrThrow(resolveNav(navSpaces, "Home")),
      hrefForPage,
      { closedIds: [], openIds: [] }
    );

    assert.deepStrictEqual(
      Arr.map(
        Arr.filter(groups, (group) => group.label === "Projects"),
        (group) => Arr.map(group.items, (item) => item.label)
      ),
      [["Lestari", "Toko Kita", "All projects"]]
    );
  });

  it("resolves Money > Reports > Monthly with project hrefs and tones", () => {
    const navSpaces = spacesFor(projects, emptyBadges);

    const resolved = Option.getOrThrow(
      resolveNav(navSpaces, "ProjectMoneyReportsMonthly", "lestari")
    );

    assert.deepStrictEqual(
      Arr.map(resolved.parents, (node) => node.label),
      ["Money", "Reports"]
    );
    assert.deepStrictEqual(
      Arr.map(resolved.siblings, (node) => node.label),
      ["Monthly", "Suppliers"]
    );
    assert.strictEqual(resolved.current.projectId, "lestari");
    assert.strictEqual(
      hrefForPage(resolved.current.page, resolved.current.projectId),
      "/projects/lestari/money/reports/monthly"
    );

    const groups = shellGroupsFor(resolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    const money = branchById(
      Arr.flatMap(groups, (g) => g.items),
      "money"
    );

    const reports = branchById(
      Arr.flatMap(groups, (g) => g.items),
      "reports"
    );

    const monthly = leafById(
      Arr.flatMap(groups, (g) => g.items),
      "monthly"
    );

    assert.isTrue(money !== null);
    assert.strictEqual(money?.tone, "nav-1");
    assert.isTrue(reports !== null);
    assert.strictEqual(reports?.tone, "nav-2");
    assert.isTrue(monthly !== null);
    assert.strictEqual(monthly?.tone, "nav-3");
    assert.strictEqual(
      monthly?.href,
      "/projects/lestari/money/reports/monthly"
    );
  });

  it("gives the phone bar the level-three siblings", () => {
    const navSpaces = spacesFor(projects, emptyBadges);

    const resolved = Option.getOrThrow(
      resolveNav(navSpaces, "ProjectMoneyReportsMonthly", "lestari")
    );

    const siblings = shellSiblingsFor(resolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    assert.deepStrictEqual(
      Arr.map(siblings, (node) => node.label),
      ["Monthly", "Suppliers"]
    );
    assert.strictEqual(siblings[0]?.tone, "nav-3");
    assert.strictEqual(siblings[1]?.tone, null);
  });

  it("hides Money when the project cannot read it", () => {
    const navSpaces = spacesFor(projects, emptyBadges);

    const resolved = Option.getOrThrow(
      resolveNav(navSpaces, "ProjectOverview", "toko")
    );

    const groups = shellGroupsFor(resolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    assert.strictEqual(
      findNode(
        Arr.flatMap(groups, (g) => g.items),
        "money"
      ),
      null
    );
    assert.isTrue(
      Option.isNone(resolveNav(navSpaces, "ProjectMoneySummary", "toko"))
    );
    assert.isTrue(
      Option.isSome(resolveNav(navSpaces, "ProjectMoneySummary", "lestari"))
    );
  });

  it("shows waiting badges on Tasks, Members, Invites and Money", () => {
    const navSpaces = spacesFor(projects, withBadges);
    const resolved = Option.getOrThrow(resolveNav(navSpaces, "Home"));

    const groups = shellGroupsFor(resolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    const tasks = branchById(
      Arr.flatMap(groups, (g) => g.items),
      "tasks"
    );

    const members = branchById(
      Arr.flatMap(groups, (g) => g.items),
      "members"
    );

    assert.isTrue(tasks !== null);
    assert.deepStrictEqual(tasks?.badge, {
      count: 4,
      kind: "count",
      word: "open",
    });
    assert.isTrue(members !== null);
    assert.deepStrictEqual(members?.badge, {
      count: 3,
      kind: "count",
      word: "waiting",
    });
    assert.deepStrictEqual(
      Arr.map(allLeaves(members?.children ?? []), (leaf) => leaf.badge),
      [undefined, { count: 3, kind: "count", word: "waiting" }]
    );

    const projectResolved = Option.getOrThrow(
      resolveNav(navSpaces, "ProjectOverview", "lestari")
    );

    assert.strictEqual(projectResolved.space.id, "project:lestari");

    const projectGroups = shellGroupsFor(projectResolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    const money = branchById(
      Arr.flatMap(projectGroups, (g) => g.items),
      "money"
    );

    const invoices = leafById(
      Arr.flatMap(projectGroups, (g) => g.items),
      "invoices"
    );

    assert.isTrue(money !== null);
    assert.deepStrictEqual(money?.badge, {
      count: 2,
      kind: "count",
      word: "waiting",
    });
    assert.isTrue(invoices !== null);
    assert.deepStrictEqual(invoices?.badge, {
      count: 2,
      kind: "count",
      word: "waiting",
    });
  });

  it("omits badges at zero", () => {
    const navSpaces = spacesFor(projects, emptyBadges);
    const resolved = Option.getOrThrow(resolveNav(navSpaces, "Home"));

    const groups = shellGroupsFor(resolved, hrefForPage, {
      closedIds: [],
      openIds: [],
    });

    const tasks = branchById(
      Arr.flatMap(groups, (g) => g.items),
      "tasks"
    );

    assert.isTrue(tasks !== null);
    assert.strictEqual(tasks?.badge, undefined);
  });
});
