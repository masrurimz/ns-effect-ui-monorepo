import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Locator, Play, TestHost } from "effect/ui/testing";
import {
  Building2,
  CalendarDays,
  ChartColumn,
  CircleCheck,
  House,
  Layers,
  LogOut,
  Plus,
  Sun,
  UsersRound,
} from "lucide";

import { MenuSheet } from "./menu-sheet.ts";
import { PhoneBar } from "./phone-bar.ts";
import { SearchDialog } from "./search-dialog.ts";
import type {
  ShellGroup,
  ShellLeaf,
  ShellMessages,
  ShellSearchGroup,
  ShellUser,
} from "./shell-types.ts";

const byId = (id: string) => Locator.attr("id", id);

const leaf = (
  patch: Partial<ShellLeaf> & Pick<ShellLeaf, "id" | "label" | "page">
): ShellLeaf => ({
  current: false,
  href: "/",
  icon: House,
  tone: null,
  ...patch,
});

const tasksTabs: readonly ShellLeaf[] = [
  leaf({
    href: "/tasks/today",
    icon: Sun,
    id: "today",
    label: "Today",
    page: "TasksToday",
  }),
  leaf({
    href: "/tasks/upcoming",
    icon: CalendarDays,
    id: "upcoming",
    label: "Upcoming",
    page: "TasksUpcoming",
  }),
  leaf({
    current: true,
    href: "/tasks/all",
    icon: Layers,
    id: "all",
    label: "All",
    page: "TasksAll",
    tone: "nav-3",
  }),
  leaf({
    href: "/tasks/done",
    icon: CircleCheck,
    id: "done",
    label: "Done",
    page: "TasksDone",
  }),
];

const menuGroups: readonly ShellGroup[] = [
  {
    items: [
      leaf({ href: "/", id: "home", label: "Home", page: "Home" }),
      {
        behind: ["nav-1"],
        children: [
          leaf({
            href: "/tasks/today",
            icon: Sun,
            id: "today",
            label: "Today",
            page: "TasksToday",
          }),
          leaf({
            current: true,
            href: "/tasks/all",
            icon: Layers,
            id: "all",
            label: "All",
            page: "TasksAll",
            tone: "nav-3",
          }),
        ],
        current: true,
        expanded: true,
        href: "/tasks/today",
        icon: Layers,
        id: "tasks",
        label: "Tasks",
        openPage: "TasksToday",
        tone: "nav-2",
      },
      leaf({
        href: "/charts",
        icon: ChartColumn,
        id: "charts",
        label: "Charts",
        page: "Charts",
      }),
    ],
    label: null,
  },
  {
    items: [
      leaf({
        href: "/members",
        icon: UsersRound,
        id: "members",
        label: "Members",
        page: "Members",
      }),
    ],
    label: "Manage",
  },
];

const searchGroups: readonly ShellSearchGroup[] = [
  {
    items: [
      {
        href: "/",
        icon: House,
        id: "home",
        kind: "page",
        label: "Home",
        page: "Home",
        tenantId: null,
      },
      {
        href: "/charts",
        icon: ChartColumn,
        id: "charts",
        kind: "page",
        label: "Charts",
        page: "Charts",
        tenantId: null,
      },
    ],
    label: "In Studio Ruang",
  },
  {
    items: [
      {
        href: null,
        icon: Plus,
        id: "new-task",
        kind: "new-task",
        label: "New task",
        page: null,
        tenantId: null,
      },
      {
        href: null,
        icon: LogOut,
        id: "sign-out",
        kind: "sign-out",
        label: "Sign out",
        page: null,
        tenantId: null,
      },
    ],
    label: "Do",
  },
  {
    items: [
      {
        href: null,
        icon: Building2,
        id: "ws-studio",
        kind: "workspace",
        label: "Studio Ruang",
        page: null,
        tenantId: "tenant-1",
      },
      {
        href: null,
        icon: Building2,
        id: "ws-warga",
        kind: "workspace",
        label: "Warga RT 05",
        page: null,
        tenantId: "tenant-2",
      },
    ],
    label: "Go to",
  },
];

const user: ShellUser = {
  email: "dewi@studioruang.id",
  initials: "DL",
  name: "Dewi Lestari",
  unverified: true,
};

const MessageSchema = UiSchema.TaggedEnum({
  ClosedOver: {},
  ClosedRailStack: {},
  ClosedSearch: {},
  ClosedSheetMenu: {},
  ClosedWorkspaceSwitcher: {},
  Navigated: { page: Schema.String },
  OpenedRailStack: { branchId: Schema.String },
  OpenedSearch: { triggerId: Schema.String },
  OpenedWorkspaceSwitcher: {},
  PressedNewTask: {},
  Scrolled: { top: Schema.Finite },
  SearchItemActivated: { itemId: Schema.String },
  SearchMoved: { delta: Schema.Finite },
  SearchQueryChanged: { value: Schema.String },
  SwitchedWorkspace: { tenantId: Schema.String },
  ToggledBranch: { branchId: Schema.String },
  ToggledSheetMenu: {},
  ToggledSidebar: {},
});

type HarnessMessage = typeof MessageSchema.Type;

const ModelSchema = Schema.Struct({
  active: Schema.Finite,
  log: Schema.String,
  menuOpen: Schema.Boolean,
  query: Schema.String,
  searchOpen: Schema.Boolean,
});

type HarnessModel = typeof ModelSchema.Type;

const messages: ShellMessages<HarnessMessage> = {
  onActivateSearchItem: (item) =>
    MessageSchema.SearchItemActivated({ itemId: item.id }),
  onCloseOver: MessageSchema.ClosedOver(),
  onCloseRailStack: MessageSchema.ClosedRailStack(),
  onCloseSearch: MessageSchema.ClosedSearch(),
  onCloseSheetMenu: MessageSchema.ClosedSheetMenu(),
  onCloseWorkspaceSwitcher: MessageSchema.ClosedWorkspaceSwitcher(),
  onNavigate: (page) => MessageSchema.Navigated({ page }),
  onNewTask: MessageSchema.PressedNewTask(),
  onOpenRailStack: (branchId) => MessageSchema.OpenedRailStack({ branchId }),
  onOpenSearch: (triggerId) => MessageSchema.OpenedSearch({ triggerId }),
  onOpenWorkspaceSwitcher: MessageSchema.OpenedWorkspaceSwitcher(),
  onScrolled: (top) => MessageSchema.Scrolled({ top }),
  onSearchMove: (delta) => MessageSchema.SearchMoved({ delta }),
  onSearchQuery: (value) => MessageSchema.SearchQueryChanged({ value }),
  onSwitchWorkspace: (tenantId) =>
    MessageSchema.SwitchedWorkspace({ tenantId }),
  onToggleBranch: (branchId) => MessageSchema.ToggledBranch({ branchId }),
  onToggleSheetMenu: MessageSchema.ToggledSheetMenu(),
  onToggleSidebar: MessageSchema.ToggledSidebar(),
};

const Harness = Html.component({
  message: MessageSchema,
  model: ModelSchema,
  name: "ShellBarHarness",
  props: Schema.Struct({ seed: Schema.String }),
}).make({
  init: (): HarnessModel => ({
    active: 0,
    log: "",
    menuOpen: false,
    query: "",
    searchOpen: false,
  }),
  update: {
    ClosedOver: ($) => $.evolve({ log: "close-over" }),
    ClosedRailStack: ($) => $.evolve({ log: "close-rail-stack" }),
    ClosedSearch: ($) => $.evolve({ log: "close-search", searchOpen: false }),
    ClosedSheetMenu: ($) =>
      $.evolve({ log: "close-sheet-menu", menuOpen: false }),
    ClosedWorkspaceSwitcher: ($) =>
      $.evolve({ log: "close-workspace-switcher" }),
    Navigated: ($, { page }) =>
      $.evolve({
        log: `navigate:${page}`,
        menuOpen: false,
        searchOpen: false,
      }),
    OpenedRailStack: ($, { branchId }) =>
      $.evolve({ log: `open-rail-stack:${branchId}` }),
    OpenedSearch: ($, { triggerId }) =>
      $.evolve({
        active: 0,
        log: `open-search:${triggerId}`,
        query: "",
        searchOpen: true,
      }),
    OpenedWorkspaceSwitcher: ($) =>
      $.evolve({ log: "open-workspace-switcher", menuOpen: false }),
    PressedNewTask: ($) => $.evolve({ log: "new-task" }),
    Scrolled: ($, { top }) => $.evolve({ log: `scrolled:${top}` }),
    SearchItemActivated: ($, { itemId }) =>
      $.evolve({ log: `activate:${itemId}`, searchOpen: false }),
    SearchMoved: ($, { delta }) =>
      $.evolve({
        active: Math.max(0, $.model.active + delta),
        log: `search-move:${delta}`,
      }),
    SearchQueryChanged: ($, { value }) =>
      $.evolve({ active: 0, log: `search-query:${value}`, query: value }),
    SwitchedWorkspace: ($, { tenantId }) =>
      $.evolve({ log: `switch-workspace:${tenantId}` }),
    ToggledBranch: ($, { branchId }) =>
      $.evolve({ log: `toggle-branch:${branchId}` }),
    ToggledSheetMenu: ($) =>
      $.evolve({ log: "toggle-sheet-menu", menuOpen: !$.model.menuOpen }),
    ToggledSidebar: ($) => $.evolve({ log: "toggle-sidebar" }),
  },
  view(h, model) {
    return h.div.children(
      PhoneBar(h, {
        accountHref: "/account",
        formOnly: false,
        messages,
        place: { current: "Tasks", parent: "Studio Ruang" },
        showNewTask: true,
        tabs: tasksTabs,
        tabsLabel: "Tasks pages",
        up: { href: "/", label: "Studio Ruang", page: "Home" },
        user,
      }),
      MenuSheet(h, {
        groups: menuGroups,
        kind: "Workspace",
        messages,
        name: "Studio Ruang",
        open: model.menuOpen,
        hue: "hue-indigo",
        tile: "workspace",
        user,
      }),
      SearchDialog(h, {
        activeIndex: model.active,
        groups: searchGroups,
        messages,
        open: model.searchOpen,
        phone: true,
        query: model.query,
      }),
      h.p.id("harness-log").children(model.log)
    );
  },
});

const layer = TestHost.layer();

const keyPayload = (key: string) => ({
  alt: false,
  code: "",
  composing: false,
  ctrl: false,
  editable: true,
  key,
  meta: false,
  repeat: false,
  selectionEnd: 0,
  selectionStart: 0,
  shift: false,
});

const typeQuery = (value: string) => ({
  checked: false,
  composing: false,
  files: [],
  inputType: "insertText",
  selectionEnd: value.length,
  selectionStart: value.length,
  value,
});

it.effect(
  "phone bar tabs, New, menu and search triggers send their messages",
  () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(Harness, { seed: "" });

      yield* play.expect(byId("new-task-btn")).toExist();
      yield* play.expect(byId("new-task-btn")).toHaveText("New");
      yield* play.click(byId("new-task-btn"));
      yield* play.expect(byId("harness-log")).toHaveText("new-task");

      yield* play.click(Locator.attr("href", "/tasks/done"));
      yield* play.expect(byId("harness-log")).toHaveText("navigate:TasksDone");

      yield* play.click(byId("phone-menu-trigger"));
      yield* play.expect(byId("harness-log")).toHaveText("toggle-sheet-menu");
      yield* play.expect(Locator.text("Members")).toExist();

      yield* play.click(Locator.attr("href", "/members"));
      yield* play.expect(byId("harness-log")).toHaveText("navigate:Members");

      yield* play.click(byId("phone-search-trigger"));
      yield* play.expect(byId("shell-search-input")).toExist();
    }).pipe(Effect.provide(layer))
);

it.effect(
  "search filters as you type, arrows move, Enter activates, Escape closes",
  () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(Harness, { seed: "" });

      yield* play.click(byId("phone-search-trigger"));
      yield* play.expect(byId("search-option-home")).toExist();
      yield* play
        .expect(byId("shell-search-input"))
        .toHaveAttribute("aria-activedescendant", "search-option-home");

      yield* play.fire(byId("shell-search-input"), "input", typeQuery("cha"));
      yield* play.expect(byId("search-option-charts")).toExist();
      yield* play.expect(byId("search-option-home")).toBeAbsent();

      yield* play.fire(byId("shell-search-input"), "input", typeQuery(""));
      yield* play.expect(byId("search-option-home")).toExist();

      yield* play.fire(
        byId("shell-search-input"),
        "keydown",
        keyPayload("ArrowDown")
      );
      yield* play
        .expect(byId("shell-search-input"))
        .toHaveAttribute("aria-activedescendant", "search-option-charts");

      yield* play.fire(
        byId("shell-search-input"),
        "keydown",
        keyPayload("Enter")
      );
      yield* play.expect(byId("harness-log")).toHaveText("activate:charts");

      yield* play.click(byId("phone-search-trigger"));
      yield* play.fire(
        byId("shell-search-input"),
        "keydown",
        keyPayload("Escape")
      );
      yield* play.expect(byId("harness-log")).toHaveText("close-search");
    }).pipe(Effect.provide(layer))
);

it.effect("search shows a clear empty state when nothing matches", () =>
  Effect.gen(function* test() {
    const play = yield* Play.make(Harness, { seed: "" });

    yield* play.click(byId("phone-search-trigger"));
    yield* play.fire(byId("shell-search-input"), "input", typeQuery("zzzz"));
    yield* play.expect(Locator.text('Nothing matches "zzzz".')).toExist();
  }).pipe(Effect.provide(layer))
);
