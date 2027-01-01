import { assert, describe, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import { House } from "lucide";

import {
  isBranch,
  openPage,
  resolveNav,
  spaceItems,
} from "../../shared/ui/blocks/index.ts";
import type { NavNode, NavSpace } from "../../shared/ui/blocks/index.ts";
import { emptyBadges, pageOf, spacesFor } from "./spaces.ts";
import type { AppPage } from "./spaces.ts";

const spaces = spacesFor([], emptyBadges);

type DeepPage = "Home" | "Invoices" | "Monthly" | "Suppliers" | "You";

const leaf = (page: DeepPage): NavNode<DeepPage> => ({
  icon: House,
  id: page,
  label: page,
  page,
});

const deep: readonly NavSpace<DeepPage>[] = [
  {
    groups: [
      {
        items: [
          leaf("Home"),
          {
            children: [
              leaf("Invoices"),
              {
                children: [leaf("Monthly"), leaf("Suppliers")],
                icon: House,
                id: "reports",
                label: "Reports",
              },
            ],
            icon: House,
            id: "money",
            label: "Money",
          },
        ],
        label: null,
      },
    ],
    hue: null,
    id: "work",
    kind: "Workspace",
    name: null,
    parent: null,
  },
  {
    groups: [{ items: [leaf("You")], label: null }],
    hue: null,
    id: "you",
    kind: "You",
    name: null,
    parent: { id: "work", page: "Home" },
  },
];

const at = <Page extends string>(list: readonly NavSpace<Page>[], page: Page) =>
  Option.getOrThrow(resolveNav(list, page));

const leaves = (nodes: readonly NavNode<AppPage>[]): readonly AppPage[] =>
  Arr.flatMap(nodes, (node) =>
    isBranch(node) ? leaves(node.children) : [node.page]
  );

describe("resolveNav", () => {
  it("shows a third level its siblings and the way up to its parent", () => {
    const nav = at(deep, "Monthly");

    assert.deepStrictEqual(
      Arr.map(nav.parents, (node) => node.label),
      ["Money", "Reports"]
    );
    assert.deepStrictEqual(Arr.map(nav.siblings, openPage), [
      "Monthly",
      "Suppliers",
    ]);
    assert.deepStrictEqual(
      nav.up,
      Option.some({
        label: Option.some("Money"),
        page: "Invoices",
        projectId: undefined,
      })
    );
  });

  it("goes up from a nested space to its parent space, and nowhere from the root", () => {
    assert.deepStrictEqual(
      at(deep, "Invoices").up,
      Option.some({ label: Option.none(), page: "Home", projectId: undefined })
    );
    assert.deepStrictEqual(
      at(deep, "You").up,
      Option.some({ label: Option.none(), page: "Home", projectId: undefined })
    );
    assert.deepStrictEqual(at(deep, "Home").up, Option.none());
  });
});

describe("the app menu", () => {
  it("lists every page exactly once", () => {
    const listed = Arr.flatMap(spaces, (space) => leaves(spaceItems(space)));

    assert.strictEqual(new Set(listed).size, listed.length);

    for (const page of listed) {
      assert.strictEqual(at(spaces, page).current.page, page);
    }
  });

  it("maps task and home routes, and leaves unknown addresses unmapped", () => {
    assert.strictEqual(pageOf("NewTask"), null);
    assert.strictEqual(pageOf("NotFound"), null);
    assert.strictEqual(pageOf("TasksDone"), "TasksDone");
    assert.strictEqual(
      pageOf("ProjectMoneyReportsMonthly"),
      "ProjectMoneyReportsMonthly"
    );
  });
});
