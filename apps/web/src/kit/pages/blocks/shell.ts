import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import { Shell } from "@ns-effect-ui/shared/kit";
import type {
  MenuSheetOptions,
  PhoneBarOptions,
  SearchDialogOptions,
  ShellGroup,
  ShellMessages,
  ShellOptions,
  ShellUser,
  ShellWorkspaceOption,
} from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ChartColumn, House, Layers, ListChecks, Wallet } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

type ShellPage = "Home" | "Money" | "Tasks" | "Charts" | "Account";

const ShellExampleMessage = UiSchema.TaggedEnum({
  Home: {},
  Navigated: {
    page: Schema.Literals(["Home", "Money", "Tasks", "Charts", "Account"]),
  },
});

type ShellExampleMsg = typeof ShellExampleMessage.Type;

const shellUser: ShellUser = {
  email: "sari@example.com",
  initials: "SA",
  name: "Sari Agung",
  unverified: false,
};

const workspaces: readonly ShellWorkspaceOption[] = [
  {
    current: true,
    hue: "hue-violet",
    name: "Rumah Lestari",
    role: "Chair",
    tenantId: "lestari",
  },
  {
    current: false,
    hue: "hue-blue",
    name: "Toko Bangunan Jaya",
    role: "Member",
    tenantId: "jaya",
  },
];

const shellMessages: ShellMessages<ShellExampleMsg, ShellPage> = {
  onActivateSearchItem: () => ShellExampleMessage.Navigated({ page: "Home" }),
  onCloseOver: ShellExampleMessage.Home(),
  onCloseRailStack: ShellExampleMessage.Home(),
  onCloseSearch: ShellExampleMessage.Home(),
  onCloseSheetMenu: ShellExampleMessage.Home(),
  onCloseWorkspaceSwitcher: ShellExampleMessage.Home(),
  onNavigate: (page) => ShellExampleMessage.Navigated({ page }),
  onNewTask: ShellExampleMessage.Home(),
  onOpenRailStack: () => ShellExampleMessage.Home(),
  onOpenSearch: () => ShellExampleMessage.Home(),
  onOpenWorkspaceSwitcher: ShellExampleMessage.Home(),
  onSearchQuery: () => ShellExampleMessage.Home(),
  onSwitchWorkspace: () => ShellExampleMessage.Home(),
  onToggleBranch: () => ShellExampleMessage.Home(),
  onToggleSheetMenu: ShellExampleMessage.Home(),
  onToggleSidebar: ShellExampleMessage.Home(),
};

const shellGroups: readonly ShellGroup<ShellPage>[] = [
  {
    items: [
      {
        current: true,
        href: "/",
        icon: House,
        id: "home",
        label: "Overview",
        page: "Home",
        projectId: undefined,
        tone: null,
      },
      {
        current: false,
        href: "/money",
        icon: Wallet,
        id: "money",
        label: "Money",
        page: "Money",
        projectId: undefined,
        tone: null,
      },
      {
        current: false,
        href: "/tasks",
        icon: ListChecks,
        id: "tasks",
        label: "Tasks",
        page: "Tasks",
        projectId: undefined,
        tone: null,
      },
      {
        current: false,
        href: "/charts",
        icon: ChartColumn,
        id: "charts",
        label: "Charts",
        page: "Charts",
        projectId: undefined,
        tone: null,
      },
    ],
    label: "Build with",
  },
];

const switcher: NonNullable<
  ShellOptions<ShellExampleMsg, ShellPage>["openSidebar"]
>["switcher"] = {
  failed: false,
  onOpenAccount: ShellExampleMessage.Navigated({ page: "Account" }),
  onSwitch: () => ShellExampleMessage.Home(),
  touch: false,
  user: shellUser,
  workspaces,
};

const ShellBody = Html.component({
  message: Schema.Void,
  model: Schema.Null,
  name: "ShellBody",
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    h.div
      .class("flex min-w-0 flex-col gap-2 p-4")
      .children(
        h.h2.class("m-0 text-lg font-semibold").children("Overview"),
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("Rumah Lestari. Two invoices wait for a decision.")
      ),
});

const menuSheet: MenuSheetOptions<ShellExampleMsg, ShellPage> = {
  groups: shellGroups,
  hue: "hue-violet",
  kind: "Workspace",
  messages: shellMessages,
  name: "Rumah Lestari",
  open: false,
  tile: "workspace",
  user: shellUser,
};

const searchDialog: SearchDialogOptions<ShellExampleMsg, ShellPage> = {
  groups: [
    {
      items: [
        {
          href: "/",
          icon: House,
          id: "home",
          kind: "page",
          label: "Overview",
          page: "Home",
          projectId: undefined,
          tenantId: null,
        },
        {
          href: "/money",
          icon: Wallet,
          id: "money",
          kind: "page",
          label: "Money",
          page: "Money",
          projectId: undefined,
          tenantId: null,
        },
      ],
      label: "Pages",
    },
  ],
  messages: shellMessages,
  open: false,
  phone: false,
  query: "",
};

const workspaceSheet: ShellOptions<
  ShellExampleMsg,
  ShellPage
>["workspaceSheet"] = {
  failed: false,
  onCancel: ShellExampleMessage.Home(),
  onOpenAccount: ShellExampleMessage.Navigated({ page: "Account" }),
  onSwitch: () => ShellExampleMessage.Home(),
  open: false,
  user: shellUser,
  workspaces,
};

const shellOptionsFor = (
  h: Html.H<ShellExampleMsg>,
  mode: "bar" | "open"
): ShellOptions<ShellExampleMsg, ShellPage> => {
  const openSidebar: NonNullable<
    ShellOptions<ShellExampleMsg, ShellPage>["openSidebar"]
  > = {
    accountHref: "/account",
    accountPage: "Account",
    back: null,
    groups: shellGroups,
    hue: "hue-violet",
    kind: "Workspace",
    messages: shellMessages,
    name: "Rumah Lestari",
    switcher,
    tile: "workspace",
    touchTargets: false,
    user: shellUser,
    workspaceOpen: false,
  };

  const railSidebar: NonNullable<
    ShellOptions<ShellExampleMsg, ShellPage>["railSidebar"]
  > = {
    accountHref: "/account",
    accountPage: "Account",
    back: false,
    compact: false,
    groups: shellGroups,
    hue: "hue-violet",
    kind: "Workspace",
    messages: shellMessages,
    name: "Rumah Lestari",
    railStackOpenId: null,
    switcher,
    tile: "workspace",
    touchTargets: false,
    user: shellUser,
    workspaceOpen: false,
  };

  const phoneBar: PhoneBarOptions<ShellExampleMsg, ShellPage> = {
    accountHref: "/account",
    accountPage: "Account",
    formOnly: false,
    mainAction: null,
    messages: shellMessages,
    place: { current: "Rumah Lestari", hue: "hue-violet", tile: "workspace" },
    tabs: shellGroups[0]?.items ?? [],
    tabsLabel: "Workspace pages",
    up: null,
    user: shellUser,
  };

  return {
    body: ShellBody(h, { key: "shell-body" }),
    escapeMessage: null,
    className: "hue-violet",
    keyboardOpen: false,
    menuSheet,
    messages: shellMessages,
    mode,
    openSidebar,
    phoneBar,
    railSidebar,
    searchDialog,
    workspaceSheet,
  };
};

const ShellExample = Html.component({
  message: ShellExampleMessage,
  model: Schema.Struct({ note: Schema.String }),
  name: "ShellExample",
  reads: { device: Device },
}).make({
  init: () => ({ note: "" }),
  update: {
    Home: ($) => $.evolve({ note: "Back home." }),
    Navigated: ($, { page }) => $.evolve({ note: `Opened ${page}.` }),
  },
  view: (h, model) => {
    const { device } = h.reads;

    const mode: "bar" | "open" =
      device.viewportNative || device.viewportWidth < 600 ? "bar" : "open";

    return h.div
      .class("-mx-4 -my-6 flex h-dvh flex-col gap-2 sm:-mx-6")
      .children(
        h.div
          .class("relative min-h-0 flex-1 overflow-hidden")
          .children(Shell(h, shellOptionsFor(h, mode))),
        model.note === ""
          ? null
          : h.p
              .class("m-0 px-4 text-sm text-muted-foreground")
              .children(model.note)
      );
  },
});

const ShellExampleProvided = Component.provide(ShellExample, [
  Device,
  Viewport.layerWeb,
  Insets.layerWeb,
  keyboardLayerWeb,
]);

const shell: KitView = (h) => ShellExampleProvided(h, { key: "shell" });

export const shellPage: BlockPage = {
  cover: shell,
  coverFramed: true,
  exports: ["Shell"],
  group: "Navigation",
  icon: Layers,
  id: "shell",
  level: "blocks",
  specimens: [
    {
      name: "shell",
      note: "The bottom bar on a phone, the open sidebar on a wide screen.",
      title: "Shell",
      view: shell,
    },
  ],
  summary: "The real shell around a small made-up menu.",
  title: "Shell",
};
