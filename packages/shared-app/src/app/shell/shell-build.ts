import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";
import { Plus, UserRoundPlus } from "lucide";

import type {
  DeviceModel,
  PreferencesModel,
  ShellMode,
  ShellModeInput,
} from "../../shared/device/index.ts";
import { isCompactRail, shellModeFor } from "../../shared/device/index.ts";
import { ownHue } from "../../shared/lib/hue.ts";
import type { HueClass } from "../../shared/lib/hue.ts";
import { AppRoute } from "../../shared/routes/index.ts";
import {
  Shell,
  openTarget,
  resolveNav,
  shellGroupsFor,
  shellSiblingsFor,
} from "../../shared/ui/blocks/index.ts";
import type {
  MenuSheetOptions,
  PhoneBarOptions,
  ResolvedNav,
  SearchDialogOptions,
  ShellBranchState,
  ShellMessages,
  ShellOptions,
  ShellUser,
  ShellWorkspaceOption,
} from "../../shared/ui/blocks/index.ts";
import { formTitles } from "../navigation/page-title.ts";
import { hrefForPage, searchGroupsFor } from "../navigation/shell-view.ts";
import { menuPageOf, projectIdOf, spacesFor } from "../navigation/spaces.ts";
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
  model: Pick<AppShellModel, "sidebarOverOpen">,
  device: DeviceModel,
  settings: PreferencesModel
): ShellModeInput => ({
  height: device.viewportHeight,
  isNative: device.viewportNative,
  sidebarClosed: settings.sidebarClosed,
  sidebarOverOpen: model.sidebarOverOpen,
  width: device.viewportWidth,
});

const currentWorkspaceOf = (
  workspaces: readonly ShellWorkspaceOption[] | null
): ShellWorkspaceOption | undefined =>
  Option.getOrUndefined(
    Arr.findFirst(workspaces ?? [], (option) => option.current)
  );

export const navSpacesOf = (props: AppShellProps) =>
  spacesFor(props.projects, props.badges);

export const searchGroupsOf = (props: AppShellProps) =>
  searchGroupsFor(
    currentWorkspaceOf(props.workspaces)?.name ?? "Workspace",
    props.workspaces ?? [],
    navSpacesOf(props)
  );

const shellMessages: ShellMessages<AppShellMessage, AppPage> = {
  onActivateSearchItem: (item) =>
    AppShellMessageSchema.SearchActivated({
      href: item.href,
      id: item.id,
      kind: item.kind,
      label: item.label,
      page: item.page,
      projectId: item.projectId,
      tenantId: item.tenantId,
    }),
  onCloseOver: AppShellMessageSchema.ClosedOverSidebar(),
  onCloseRailStack: AppShellMessageSchema.ClosedRailStack(),
  onCloseSearch: AppShellMessageSchema.ClosedSearch(),
  onCloseSheetMenu: AppShellMessageSchema.ClosedSheetMenu(),
  onCloseWorkspaceSwitcher: AppShellMessageSchema.ClosedWorkspaceSwitcher(),
  onNavigate: (page, projectId) =>
    AppShellMessageSchema.Navigated({ page, projectId }),
  onNewTask: AppShellMessageSchema.NewTaskRequested(),
  onOpenRailStack: (branchId) =>
    AppShellMessageSchema.OpenedRailStack({ branchId }),
  onOpenSearch: (triggerId) =>
    AppShellMessageSchema.OpenedSearch({ triggerId }),
  onOpenWorkspaceSwitcher: AppShellMessageSchema.OpenedWorkspaceSwitcher(),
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

interface ShellIdentity {
  readonly hue: HueClass;
  readonly name: string;
  readonly parentName: string;
  readonly tile: "user" | "workspace";
}

export type MainAction = PhoneBarOptions<
  AppShellMessage,
  AppPage
>["mainAction"];

type MainActionResolver = (
  props: AppShellProps,
  projectId: string | undefined
) => MainAction;

const newTaskAction: MainAction = {
  ariaLabel: "New task details",
  icon: Plus,
  id: "new-task-btn",
  label: "New",
  onPress: shellMessages.onNewTask,
};

const mainActionResolvers: Readonly<
  Partial<Record<AppPage, MainActionResolver>>
> = {
  Home: () => newTaskAction,
  MembersPeople: (props) =>
    props.can.invite
      ? {
          href: AppRoute.MembersInvites.href(),
          icon: UserRoundPlus,
          id: "invite-link",
          label: "Invite",
        }
      : null,
  ProjectMoneyInvoices: (props, projectId) =>
    props.can.createInvoice && projectId !== undefined
      ? {
          ariaLabel: "Add invoice",
          href: AppRoute.NewInvoice.href({ params: { projectId } }),
          icon: Plus,
          id: "add-invoice-btn",
          label: "Add",
        }
      : null,
  ProjectPlanBoard: (props, projectId) => {
    const formOpen =
      Predicate.isTagged("ProjectPlanBoard")(props.route) &&
      props.route.search.new !== undefined;

    return projectId !== undefined && !formOpen
      ? {
          ariaLabel: "New task",
          href: AppRoute.ProjectPlanBoard.href({
            params: { projectId },
            search: { new: "1" },
          }),
          icon: Plus,
          id: "board-add-btn",
          label: "New",
        }
      : null;
  },
  Projects: (props) =>
    props.can.createProject
      ? {
          ariaLabel: "New project",
          href: AppRoute.NewProject.href(),
          icon: Plus,
          id: "new-project-btn",
          label: "New",
        }
      : null,
  TasksAll: () => newTaskAction,
  TasksDone: () => newTaskAction,
  TasksToday: () => newTaskAction,
  TasksUpcoming: () => newTaskAction,
};

export const mainActionFor = (
  props: AppShellProps,
  page: AppPage,
  projectId: string | undefined
): MainAction => mainActionResolvers[page]?.(props, projectId) ?? null;

const phoneBarFor = (
  props: AppShellProps,
  resolved: ResolvedNav<AppPage>,
  page: AppPage,
  user: ShellUser,
  branchState: ShellBranchState,
  identity: ShellIdentity
): PhoneBarOptions<AppShellMessage, AppPage> => {
  const formTitle = formTitles[props.route._tag];
  const projectId = projectIdOf(props.route);
  const { parents } = resolved;
  const outer = Option.getOrUndefined(Arr.get(parents, 0));
  const inner = Option.getOrUndefined(Arr.get(parents, 1));
  const { hue, name, parentName, tile } = identity;

  const spaceUp = Option.match(resolved.up, {
    onNone: () => null,
    onSome: (up) => ({
      href: hrefForPage(up.page, up.projectId),
      label: Option.getOrElse(up.label, () => parentName),
      page: up.page,
      projectId: up.projectId,
    }),
  });

  let place: PhoneBarOptions<AppShellMessage, AppPage>["place"];
  let up: PhoneBarOptions<AppShellMessage, AppPage>["up"] = spaceUp;

  if (formTitle !== undefined) {
    place = { current: formTitle, hue, tile: null };
    up = Predicate.isTagged("NewTask")(props.route)
      ? { href: "/tasks/today", label: "Tasks", page: "TasksToday" }
      : {
          href: hrefForPage(page, projectId),
          label: resolved.current.label,
          page,
          projectId,
        };
  } else if (outer !== undefined && inner !== undefined) {
    const upTarget = openTarget(outer);

    place = { current: inner.label, hue, tile: null };
    up = {
      href: hrefForPage(upTarget.page, upTarget.projectId),
      label: outer.label,
      page: upTarget.page,
      projectId: upTarget.projectId,
    };
  } else if (outer === undefined) {
    place = { current: name, hue, tile };
  } else {
    place = { current: outer.label, hue, tile: null };
    up = spaceUp && { ...spaceUp, label: name };
  }

  return {
    accountHref: "/account",
    accountPage: "Account",
    formOnly: formTitle !== undefined,
    mainAction: mainActionFor(props, page, projectId),
    messages: shellMessages,
    place,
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
  settings: PreferencesModel,
  body: ShellOptions<AppShellMessage, AppPage>["body"]
) => {
  const shellMode = shellModeFor(modeInputOf(model, device, settings));

  const workspaceOptions = props.workspaces;
  const currentWorkspace = currentWorkspaceOf(workspaceOptions);

  const workspaceName = currentWorkspace?.name ?? "Workspace";
  const navSpaces = navSpacesOf(props);
  const page = menuPageOf(props.route);
  const projectId = projectIdOf(props.route);

  const resolved =
    page === null
      ? Option.getOrThrow(resolveNav(navSpaces, "Home"))
      : Option.getOrElse(resolveNav(navSpaces, page, projectId), () =>
          Option.getOrThrow(resolveNav(navSpaces, "Home"))
        );

  const branchState: ShellBranchState = {
    closedIds: model.branchClosedIds,
    openIds: model.branchOpenIds,
  };

  const groups = shellGroupsFor(resolved, hrefForPage, branchState);
  const isYouSpace = resolved.space.id === "you";
  const { parent } = resolved.space;

  const identity: ShellIdentity = {
    hue: resolved.space.hue ?? currentWorkspace?.hue ?? ownHue,
    name: resolved.space.name ?? (isYouSpace ? props.user.name : workspaceName),
    parentName: workspaceName,
    tile: isYouSpace ? "user" : "workspace",
  };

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
          back:
            parent === null
              ? null
              : {
                  href: hrefForPage(parent.page),
                  label: `Back to ${workspaceName}`,
                  page: parent.page,
                },
          groups,
          hue: identity.hue,
          kind: resolved.space.kind,
          messages: shellMessages,
          name: identity.name,
          switcher,
          tile: identity.tile,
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
          back: parent !== null,
          compact: isCompactRail(modeInputOf(model, device, settings)),
          groups,
          hue: identity.hue,
          kind: resolved.space.kind,
          messages: shellMessages,
          name: identity.name,
          railStackOpenId: model.railStackOpenId,
          switcher,
          tile: identity.tile,
          touchTargets,
          user: props.user,
          workspaceOpen: model.switcherOpen,
        }
      : null;

  const phoneBar = phoneBarFor(
    props,
    resolved,
    page ?? "Home",
    props.user,
    branchState,
    identity
  );

  const menuSheet: MenuSheetOptions<AppShellMessage, AppPage> = {
    edgeToEdge: device.viewportNative,
    groups,
    insetBottom: device.insetBottom,
    kind: resolved.space.kind,
    messages: shellMessages,
    name: identity.name,
    open: model.menuSheetOpen,
    hue: identity.hue,
    tile: identity.tile,
    user: props.user,
  };

  const searchDialog: SearchDialogOptions<AppShellMessage, AppPage> = {
    edgeToEdge: device.viewportNative,
    insetBottom: device.insetBottom,
    groups: searchGroupsOf(props),
    messages: shellMessages,
    open: model.searchOpen,
    phone: shellMode === "bar",
    query: model.searchQuery,
    triggerId: model.searchTriggerId,
  };

  const shellOptions = {
    body,
    escapeMessage: escapeMessageFor(model, shellMode),
    className: hueClassNames[identity.hue],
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
