import { describe, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { CircleCheck, House, Layers, ListChecks, Sun } from "lucide";

import type { ShellGroup, ShellLeaf, ShellMessages } from "./shell-types.ts";
import { ScrollCurrentIntoView, SidebarOpen, SidebarRail } from "./sidebar.ts";

const FixtureMessage = UiSchema.TaggedEnum({
  ClosedRailStack: {},
  ClosedWorkspace: {},
  Navigated: { page: Schema.String },
  OpenedRailStack: { id: Schema.String },
  OpenedSearch: { id: Schema.String },
  OpenedWorkspace: {},
  Scrolled: { top: Schema.Finite },
  Switched: { tenantId: Schema.String },
  ToggledBranch: { id: Schema.String },
  ToggledSidebar: {},
});

type FixtureMsg = typeof FixtureMessage.Type;

const leaf = (
  id: string,
  label: string,
  page: string,
  current: boolean,
  tone: ShellLeaf["tone"],
  icon: ShellLeaf["icon"]
): ShellLeaf => ({
  current,
  href: `/${page}`,
  icon,
  id,
  label,
  page,
  tone,
});

const groupsFor = (expanded: readonly string[]): readonly ShellGroup[] => [
  {
    items: [
      {
        behind: ["nav-1", "nav-2"],
        children: [
          {
            behind: ["nav-1"],
            children: [
              leaf("leaf-a", "Leaf A", "PageA", true, "nav-3", Sun),
              leaf("leaf-b", "Leaf B", "PageB", false, null, Layers),
            ],
            current: true,
            expanded: Arr.contains(expanded, "mid"),
            href: "/PageA",
            icon: ListChecks,
            id: "mid",
            label: "Mid",
            openPage: "PageA",
            tone: "nav-2",
          },
          leaf("leaf-c", "Leaf C", "PageC", false, null, CircleCheck),
        ],
        current: true,
        expanded: Arr.contains(expanded, "root"),
        href: "/PageC",
        icon: ListChecks,
        id: "root",
        label: "Root",
        openPage: "PageC",
        tone: "nav-1",
      },
      leaf("top", "Top", "PageTop", false, null, House),
    ],
    label: "Group",
  },
];

const user = {
  email: "dewi@example.com",
  initials: "DL",
  name: "Dewi Lestari",
  unverified: true,
};

const workspaces = [
  {
    current: true,
    hue: "hue-indigo" as const,
    name: "Studio Ruang",
    role: "Owner",
    tenantId: "tenant-a",
  },
  {
    current: false,
    name: "Rumah Lestari",
    hue: "hue-blue" as const,
    role: "Member",
    tenantId: "tenant-b",
  },
];

const messages: ShellMessages<FixtureMsg> = {
  onActivateSearchItem: (item) => FixtureMessage.Navigated({ page: item.id }),
  onCloseOver: FixtureMessage.ClosedWorkspace(),
  onCloseRailStack: FixtureMessage.ClosedRailStack(),
  onCloseSearch: FixtureMessage.ClosedWorkspace(),
  onCloseSheetMenu: FixtureMessage.ClosedWorkspace(),
  onCloseWorkspaceSwitcher: FixtureMessage.ClosedWorkspace(),
  onNavigate: (page) => FixtureMessage.Navigated({ page }),
  onNewTask: FixtureMessage.Navigated({ page: "NewTask" }),
  onOpenRailStack: (id) => FixtureMessage.OpenedRailStack({ id }),
  onOpenSearch: (id) => FixtureMessage.OpenedSearch({ id }),
  onOpenWorkspaceSwitcher: FixtureMessage.OpenedWorkspace(),
  onScrolled: (top) => FixtureMessage.Scrolled({ top }),
  onSearchMove: (delta) => FixtureMessage.Scrolled({ top: delta }),
  onSearchQuery: () => FixtureMessage.Navigated({ page: "Search" }),
  onSwitchWorkspace: (tenantId) => FixtureMessage.Switched({ tenantId }),
  onToggleBranch: (id) => FixtureMessage.ToggledBranch({ id }),
  onToggleSheetMenu: FixtureMessage.ClosedWorkspace(),
  onToggleSidebar: FixtureMessage.ToggledSidebar(),
};

const switcher = {
  failed: false,
  onOpenAccount: FixtureMessage.Navigated({ page: "Account" }),
  onSwitch: (tenantId: string) => FixtureMessage.Switched({ tenantId }),
  user,
  workspaces,
};

const Fixture = Html.component({
  message: FixtureMessage,
  model: Schema.Struct({
    expanded: Schema.Array(Schema.String),
    last: Schema.String,
    railStackOpenId: Schema.NullOr(Schema.String),
    workspaceOpen: Schema.Boolean,
  }),
  name: "SidebarFixture",
  props: Schema.Struct({
    mode: Schema.Literals(["open", "rail", "rail-open", "rail-wide"]),
  }),
}).make({
  init: ($) => ({
    expanded: ["root"],
    last: "",
    railStackOpenId: $.props.mode === "rail-open" ? "root" : null,
    workspaceOpen: false,
  }),
  update: {
    ClosedRailStack: ($) =>
      $.evolve({ last: "close-rail", railStackOpenId: null }),
    ClosedWorkspace: ($) =>
      $.evolve({ last: "close-workspace", workspaceOpen: false }),
    Navigated: ($, { page }) => $.evolve({ last: `page:${page}` }),
    OpenedRailStack: ($, { id }) =>
      $.evolve({ last: `rail:${id}`, railStackOpenId: id }),
    OpenedSearch: ($) => $.evolve({ last: "search" }),
    OpenedWorkspace: ($) =>
      $.evolve({ last: "workspace", workspaceOpen: true }),
    Scrolled: ($, { top }) => $.evolve({ last: `scroll:${top}` }),
    Switched: ($, { tenantId }) => $.evolve({ last: `switch:${tenantId}` }),
    ToggledBranch: ($, { id }) =>
      $.evolve({
        expanded: Arr.contains($.model.expanded, id)
          ? Arr.filter($.model.expanded, (entry) => entry !== id)
          : [...$.model.expanded, id],
        last: `branch:${id}`,
      }),
    ToggledSidebar: ($) => $.evolve({ last: "sidebar" }),
  },
  view: (h, model) => {
    const groups = groupsFor(model.expanded);

    const sidebar =
      h.props.mode === "open"
        ? SidebarOpen(h, {
            accountHref: "/account",
            back: null,
            groups,
            kind: "Workspace",
            messages,
            name: "Studio Ruang",
            switcher,
            tile: "workspace",
            touchTargets: true,
            user,
            workspaceAsButton: false,
            workspaceOpen: model.workspaceOpen,
          })
        : SidebarRail(h, {
            accountHref: "/account",
            back: false,
            compact: h.props.mode !== "rail-wide",
            groups,
            kind: "Workspace",
            messages,
            name: "Studio Ruang",
            railStackOpenId: model.railStackOpenId,
            switcher,
            touchTargets: true,
            user,
            workspaceOpen: model.workspaceOpen,
          });

    return h.div.children(sidebar, h.p.children(`Last ${model.last}`));
  },
});

describe("sidebar fixture", () => {
  it.effect("expands a nested branch to the current page and navigates", () =>
    Effect.gen(function* run() {
      const scene = yield* HtmlScene.make(Fixture, { mode: "open" });

      scene
        .expect(Locator.text("Leaf A"))
        .toBeAbsent()
        .mounted(ScrollCurrentIntoView)
        .click(Locator.attr("aria-label", "Expand Mid"))
        .expect(Locator.text("Leaf A"))
        .toExist()
        .expect(Locator.attr("aria-current", "page"))
        .toHaveCount(1)
        .click("Leaf A")
        .expect(Locator.text("Last page:PageA"))
        .toExist();
    })
  );

  it.effect("shows each ancestor band over the current tile in the rail", () =>
    Effect.gen(function* run() {
      const scene = yield* HtmlScene.make(Fixture, { mode: "rail-wide" });

      scene
        .expect(Locator.text("Root"))
        .toExist()
        .expect(Locator.text("Mid"))
        .toExist()
        .expect(Locator.text("Leaf A"))
        .toExist()
        .expect(Locator.attr("aria-current", "page"))
        .toHaveCount(1)
        .mounted(ScrollCurrentIntoView);
    })
  );

  it.effect("shows search in the compact rail and opens the stack pages", () =>
    Effect.gen(function* run() {
      const scene = yield* HtmlScene.make(Fixture, { mode: "rail-open" });

      scene
        .expect(Locator.attr("aria-label", "Search"))
        .toExist()
        .expect(Locator.text("Leaf B"))
        .toExist()
        .expect(Locator.text("Leaf C"))
        .toExist()
        .expect(Locator.attr("aria-current", "page"))
        .toHaveCount(1)
        .mounted(ScrollCurrentIntoView)
        .click(Locator.attr("aria-label", "Search"))
        .expect(Locator.text("Last search"))
        .toExist();
    })
  );
});
