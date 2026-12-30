import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { House, UsersRound } from "lucide";

import type { ShellGroup, ShellMessages } from "./shell-types.ts";
import { ShellTree } from "./sidebar-rows.ts";

const FixtureMessage = UiSchema.TaggedEnum({
  Closed: {},
  Navigated: { page: Schema.String },
  Search: { id: Schema.String },
  Switched: { tenantId: Schema.String },
});

type FixtureMsg = typeof FixtureMessage.Type;

const messages: ShellMessages<FixtureMsg> = {
  onActivateSearchItem: (item) => FixtureMessage.Navigated({ page: item.id }),
  onCloseOver: FixtureMessage.Closed(),
  onCloseRailStack: FixtureMessage.Closed(),
  onCloseSearch: FixtureMessage.Closed(),
  onCloseSheetMenu: FixtureMessage.Closed(),
  onCloseWorkspaceSwitcher: FixtureMessage.Closed(),
  onNavigate: (page) => FixtureMessage.Navigated({ page }),
  onNewTask: FixtureMessage.Navigated({ page: "NewTask" }),
  onOpenRailStack: (id) => FixtureMessage.Search({ id }),
  onOpenSearch: (id) => FixtureMessage.Search({ id }),
  onOpenWorkspaceSwitcher: FixtureMessage.Closed(),
  onSearchQuery: () => FixtureMessage.Navigated({ page: "Search" }),
  onSwitchWorkspace: (tenantId) => FixtureMessage.Switched({ tenantId }),
  onToggleBranch: (id) => FixtureMessage.Search({ id }),
  onToggleSheetMenu: FixtureMessage.Closed(),
  onToggleSidebar: FixtureMessage.Closed(),
};

const groups: readonly ShellGroup[] = [
  {
    items: [
      {
        badge: { count: 4, kind: "count", word: "open" },
        behind: [],
        children: [
          {
            current: true,
            href: "/members/people",
            icon: UsersRound,
            id: "people",
            label: "People",
            page: "MembersPeople",
            projectId: undefined,
            tone: "nav-3",
          },
          {
            badge: { count: 3, kind: "count", word: "waiting" },
            current: false,
            href: "/members/invites",
            icon: UsersRound,
            id: "invites",
            label: "Invites",
            page: "MembersInvites",
            projectId: undefined,
            tone: null,
          },
        ],
        current: true,
        expanded: true,
        href: "/members/people",
        icon: UsersRound,
        id: "members",
        label: "Members",
        openPage: "MembersPeople",
        projectId: undefined,
        tone: "nav-1",
      },
      {
        current: false,
        href: "/",
        icon: House,
        id: "home",
        label: "Home",
        page: "Home",
        projectId: undefined,
        tone: null,
      },
    ],
    label: null,
  },
];

const Fixture = Html.component({
  message: FixtureMessage,
  model: Schema.Struct({ last: Schema.String }),
  name: "BadgeFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ last: "" }),
  update: {
    Closed: ($) => $.evolve({ last: "closed" }),
    Navigated: ($, { page }) => $.evolve({ last: `page:${page}` }),
    Search: ($, { id }) => $.evolve({ last: `search:${id}` }),
    Switched: ($, { tenantId }) => $.evolve({ last: `switch:${tenantId}` }),
  },
  view: (h) =>
    h.div.children(
      ShellTree(h, { groups, messages, touchTargets: false }),
      h.p.children("Last")
    ),
});

it.effect("names count badges and hides the count from the visible label", () =>
  Effect.gen(function* run() {
    const scene = yield* HtmlScene.make(Fixture, {});

    scene
      .expect(Locator.attr("aria-label", "Members, 4 open"))
      .toExist()
      .expect(Locator.attr("aria-label", "Invites, 3 waiting"))
      .toExist()
      .expect(Locator.text("4"))
      .toExist()
      .expect(Locator.text("3"))
      .toExist();
  })
);
