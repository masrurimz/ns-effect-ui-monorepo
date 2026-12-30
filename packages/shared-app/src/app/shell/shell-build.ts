import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";

import type {
  DeviceModel,
  ShellMode,
  ShellModeInput,
} from "../../shared/device/index.ts";
import { isCompactRail, shellModeFor } from "../../shared/device/index.ts";
import { ownHue } from "../../shared/lib/hue.ts";
import type { HueClass } from "../../shared/lib/hue.ts";
import { Shell } from "../../shared/ui/blocks/index.ts";
import type {
  MenuSheetOptions,
  PhoneBarOptions,
  SearchDialogOptions,
  ShellMessages,
  ShellOptions,
  ShellUser,
  ShellWorkspaceOption,
} from "../../shared/ui/blocks/index.ts";
import { openPage, resolveNav, spaceHome } from "../navigation/nav-model.ts";
import type { ResolvedNav } from "../navigation/nav-model.ts";
import type { ShellBranchState } from "../navigation/shell-view.ts";
import {
  hrefForPage,
  searchGroupsFor,
  shellGroupsFor,
  shellSiblingsFor,
} from "../navigation/shell-view.ts";
import { pageOf, spaces } from "../navigation/spaces.ts";
import type { AppPage } from "../navigation/spaces.ts";
import { AppShellMessageSchema } from "./app-shell-schema.ts";
import type {
  AppShellMessage,
  AppShellModel,
  AppShellProps,
} from "./app-shell-schema.ts";

export const closedOverlays = {
  menuSheetOpen: false,
  railStackOpenId: null,
  searchOpen: false,
  sidebarOverOpen: false,
  switcherOpen: false,
} as const;

export const modeInputOf = (
  model: Pick<AppShellModel, "sidebarClosed" | "sidebarOverOpen">,
  device: DeviceModel
): ShellModeInput => ({
  height: device.viewportHeight,
  isNative: device.viewportNative,
  sidebarClosed: model.sidebarClosed,
  sidebarOverOpen: model.sidebarOverOpen,
  width: device.viewportWidth,
});

const currentWorkspaceOf = (
  workspaces: readonly ShellWorkspaceOption[] | null
): ShellWorkspaceOption | undefined =>
  Option.getOrUndefined(
    Arr.findFirst(workspaces ?? [], (option) => option.current)
  );

export const searchGroupsOf = (props: AppShellProps) =>
  searchGroupsFor(
    currentWorkspaceOf(props.workspaces)?.name ?? "Workspace",
    props.workspaces ?? []
  );

const shellMessages: ShellMessages<AppShellMessage, AppPage> = {
  onActivateSearchItem: (item) =>
    AppShellMessageSchema.SearchActivated({
      href: item.href,
      id: item.id,
      kind: item.kind,
      label: item.label,
      page: item.page,
      tenantId: item.tenantId,
    }),
  onCloseOver: AppShellMessageSchema.ClosedOverSidebar(),
  onCloseRailStack: AppShellMessageSchema.ClosedRailStack(),
  onCloseSearch: AppShellMessageSchema.ClosedSearch(),
  onCloseSheetMenu: AppShellMessageSchema.ClosedSheetMenu(),
  onCloseWorkspaceSwitcher: AppShellMessageSchema.ClosedWorkspaceSwitcher(),
  onNavigate: (page) => AppShellMessageSchema.Navigated({ page }),
  onNewTask: AppShellMessageSchema.NewTaskRequested(),
  onOpenRailStack: (branchId) =>
    AppShellMessageSchema.OpenedRailStack({ branchId }),
  onOpenSearch: (triggerId) =>
    AppShellMessageSchema.OpenedSearch({ triggerId }),
  onOpenWorkspaceSwitcher: AppShellMessageSchema.OpenedWorkspaceSwitcher(),
  onSearchMove: (delta) => AppShellMessageSchema.SearchMoved({ delta }),
  onSearchQuery: (value) => AppShellMessageSchema.SearchQueryUpdated({ value }),
  onSwitchWorkspace: (tenantId) =>
    AppShellMessageSchema.SwitchWorkspaceRequested({ tenantId }),
  onToggleBranch: (branchId) =>
    AppShellMessageSchema.BranchToggled({ branchId }),
  onToggleSheetMenu: AppShellMessageSchema.SheetMenuToggled(),
  onToggleSidebar: AppShellMessageSchema.SidebarToggled(),
};

const hueClassNames: Readonly<Record<HueClass, HueClass>> = {
  "hue-blue": "hue-blue",
  "hue-honey": "hue-honey",
  "hue-indigo": "hue-indigo",
  "hue-plum": "hue-plum",
  "hue-slate": "hue-slate",
  "hue-violet": "hue-violet",
};

const escapeMessageFor = (
  model: AppShellModel,
  shellMode: ShellMode
): AppShellMessage | null => {
  let escapeMessage: AppShellMessage | null = null;

  if (model.searchOpen) {
    escapeMessage = AppShellMessageSchema.ClosedSearch();
  } else if (model.switcherOpen) {
    escapeMessage = AppShellMessageSchema.ClosedWorkspaceSwitcher();
  } else if (model.railStackOpenId !== null) {
    escapeMessage = AppShellMessageSchema.ClosedRailStack();
  } else if (model.menuSheetOpen) {
    escapeMessage = AppShellMessageSchema.ClosedSheetMenu();
  } else if (shellMode === "over") {
    escapeMessage = AppShellMessageSchema.ClosedOverSidebar();
  }

  return escapeMessage;
};

const phoneBarFor = (
  props: AppShellProps,
  resolved: ResolvedNav<AppPage>,
  page: AppPage,
  user: ShellUser,
  branchState: ShellBranchState,
  workspaceName: string
): PhoneBarOptions<AppShellMessage, AppPage> => {
  const isNewTaskRoute = Predicate.isTagged("NewTask")(props.route);
  const { parents } = resolved;
  const outer = Option.getOrUndefined(Arr.get(parents, 0));
  const inner = Option.getOrUndefined(Arr.get(parents, 1));
  const isYouSpace = resolved.space.id === "you";

  const spaceUp = Option.match(resolved.up, {
    onNone: () => null,
    onSome: (up) => ({
      href: hrefForPage(up.page),
      label: Option.getOrElse(up.label, () => workspaceName),
      page: up.page,
    }),
  });

  let place: PhoneBarOptions<AppShellMessage, AppPage>["place"];
  let up: PhoneBarOptions<AppShellMessage, AppPage>["up"] = spaceUp;

  if (isNewTaskRoute) {
    place = { current: "New task", tile: null };
    up = { href: "/tasks/today", label: "Tasks", page: "TasksToday" };
  } else if (outer !== undefined && inner !== undefined) {
    place = { current: inner.label, tile: null };
    up = {
      href: hrefForPage(openPage(outer)),
      label: outer.label,
      page: openPage(outer),
    };
  } else if (outer !== undefined) {
    place = { current: outer.label, tile: null };
    up = {
      href: hrefForPage(spaceHome(resolved.space)),
      label: workspaceName,
      page: spaceHome(resolved.space),
    };
  } else if (isYouSpace) {
    const workspacePage = spaceHome(Option.getOrThrow(Arr.get(spaces, 0)));

    place = { current: user.name, tile: "user" };
    up = {
      href: hrefForPage(workspacePage),
      label: workspaceName,
      page: workspacePage,
    };
  } else {
    place = { current: workspaceName, tile: "workspace" };
    up = null;
  }

  return {
    accountHref: "/account",
    accountPage: "Account",
    formOnly: isNewTaskRoute,
    messages: shellMessages,
    place,
    showNewTask:
      (page === "Home" ||
        page === "TasksAll" ||
        page === "TasksDone" ||
        page === "TasksToday" ||
        page === "TasksUpcoming") &&
      !isNewTaskRoute,
    tabs: shellSiblingsFor(resolved, hrefForPage, branchState),
    tabsLabel: `${resolved.space.kind} pages`,
    up,
    user,
  };
};

export const shellElementFor = (
  h: Html.H<AppShellMessage>,
  model: AppShellModel,
  props: AppShellProps,
  device: DeviceModel,
  body: ShellOptions<AppShellMessage, AppPage>["body"]
) => {
  const shellMode = shellModeFor(modeInputOf(model, device));

  const workspaceOptions = props.workspaces;
  const currentWorkspace = currentWorkspaceOf(workspaceOptions);

  const workspaceName = currentWorkspace?.name ?? "Workspace";
  const page = pageOf(props.route._tag);

  const resolved = Option.getOrElse(resolveNav(spaces, page), () =>
    Option.getOrThrow(resolveNav(spaces, "Home"))
  );

  const branchState: ShellBranchState = {
    closedIds: model.branchClosedIds,
    openIds: model.branchOpenIds,
  };

  const groups = shellGroupsFor(resolved, hrefForPage, branchState);
  const isYouSpace = resolved.space.id === "you";
  const headerName = isYouSpace ? props.user.name : workspaceName;
  const tile: "user" | "workspace" = isYouSpace ? "user" : "workspace";

  const touchTargets =
    device.viewportNative ||
    device.viewportCoarse ||
    device.viewportWidth < 1024;

  const switcher = {
    failed: props.workspaceFailed,
    onOpenAccount: AppShellMessageSchema.Navigated({ page: "Account" }),
    onSwitch: (tenantId: string) =>
      AppShellMessageSchema.SwitchWorkspaceRequested({ tenantId }),
    user: props.user,
    workspaces: workspaceOptions,
  };

  const openSidebar =
    shellMode === "open" || shellMode === "over"
      ? {
          accountHref: "/account",
          accountPage: "Account" as const,
          back: isYouSpace
            ? {
                href: hrefForPage(
                  spaceHome(Option.getOrThrow(Arr.get(spaces, 0)))
                ),
                label: `Back to ${workspaceName}`,
                page: spaceHome(Option.getOrThrow(Arr.get(spaces, 0))),
              }
            : null,
          groups,
          kind: resolved.space.kind,
          messages: shellMessages,
          name: headerName,
          switcher,
          tile,
          touchTargets,
          user: props.user,
          workspaceOpen: model.switcherOpen,
        }
      : null;

  const railSidebar =
    shellMode === "rail"
      ? {
          accountHref: "/account",
          accountPage: "Account" as const,
          back: isYouSpace,
          compact: isCompactRail(modeInputOf(model, device)),
          groups,
          kind: resolved.space.kind,
          messages: shellMessages,
          name: headerName,
          railStackOpenId: model.railStackOpenId,
          switcher,
          tile,
          touchTargets,
          user: props.user,
          workspaceOpen: model.switcherOpen,
        }
      : null;

  const phoneBar = phoneBarFor(
    props,
    resolved,
    page,
    props.user,
    branchState,
    workspaceName
  );

  const menuSheet: MenuSheetOptions<AppShellMessage, AppPage> = {
    edgeToEdge: device.viewportNative,
    groups,
    insetBottom: device.insetBottom,
    kind: resolved.space.kind,
    messages: shellMessages,
    name: headerName,
    open: model.menuSheetOpen,
    hue: currentWorkspace?.hue ?? ownHue,
    tile,
    user: props.user,
  };

  const searchDialog: SearchDialogOptions<AppShellMessage, AppPage> = {
    activeIndex: model.searchActiveIndex,
    edgeToEdge: device.viewportNative,
    insetBottom: device.insetBottom,
    groups: searchGroupsFor(workspaceName, workspaceOptions ?? []),
    messages: shellMessages,
    open: model.searchOpen,
    phone: shellMode === "bar",
    query: model.searchQuery,
    triggerId: model.searchTriggerId,
  };

  const shellOptions = {
    body,
    escapeMessage: escapeMessageFor(model, shellMode),
    className: hueClassNames[currentWorkspace?.hue ?? ownHue],
    keyboardOpen: device.keyboardVisible,
    menuSheet,
    messages: shellMessages,
    mode: shellMode,
    openSidebar,
    phoneBar,
    railSidebar,
    searchDialog,
    workspaceSheet: {
      edgeToEdge: device.viewportNative,
      insetBottom: device.insetBottom,
      failed: props.workspaceFailed,
      onCancel: AppShellMessageSchema.ClosedWorkspaceSwitcher(),
      onOpenAccount: AppShellMessageSchema.Navigated({ page: "Account" }),
      onSwitch: (tenantId: string) =>
        AppShellMessageSchema.SwitchWorkspaceRequested({ tenantId }),
      open: model.switcherOpen,
      user: props.user,
      workspaces: workspaceOptions,
    },
  };

  return Shell(h, {
    ...shellOptions,
    menuSheet,
    openSidebar,
    phoneBar,
    railSidebar,
    searchDialog,
  });
};
