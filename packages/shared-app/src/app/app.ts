import { PrioritySchema } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";

import { AccountPageNoDeps } from "../pages/account/index.ts";
import type { AccountSection } from "../pages/account/index.ts";
import { ChartsPage } from "../pages/charts/index.ts";
import { ForgotPasswordPageNoDeps } from "../pages/forgot-password/index.ts";
import { InvitePageNoDeps } from "../pages/invite/index.ts";
import { MembersPageNoDeps } from "../pages/members/index.ts";
import { ResetPasswordPageNoDeps } from "../pages/reset-password/index.ts";
import { SignInPageNoDeps } from "../pages/sign-in/index.ts";
import { SignUpPageNoDeps } from "../pages/sign-up/index.ts";
import {
  DeleteTaskCommand,
  TasksPageNoDeps,
  UndoWindow,
} from "../pages/tasks/index.ts";
import type { TaskView } from "../pages/tasks/index.ts";
import { VerifyEmailPageNoDeps } from "../pages/verify-email/index.ts";
import type { AccessApiFailure, WorkspacesView } from "../shared/api/index.ts";
import { SwitchWorkspace, WorkspacesQuery } from "../shared/api/index.ts";
import type { AuthFailure, SessionUser } from "../shared/auth/index.ts";
import {
  CurrentUserQuery,
  RefreshCurrentUser,
  SessionQuery,
  SignOut,
} from "../shared/auth/index.ts";
import {
  FocusById,
  ScrollShellTop,
  SetSidebarClosed,
  TriggerHaptic,
  isCompactRail,
  nativeViewportState,
  shellModeFor,
  watchInsets,
  watchKeyboard,
  watchKeyboardShortcuts,
  watchSidebarPreference,
  watchViewport,
} from "../shared/device/index.ts";
import type { ShellMode, ShellModeInput } from "../shared/device/index.ts";
import {
  APP_TITLE,
  ScrollEdge,
  ScrollView,
  Shell,
} from "../shared/ui/blocks/index.ts";
import type {
  MenuSheetOptions,
  PhoneBarOptions,
  SearchDialogOptions,
  ShellMessages,
  ShellOptions,
  ShellUser,
} from "../shared/ui/blocks/index.ts";
import { openPage, resolveNav, spaceHome } from "./navigation/nav-model.ts";
import type { ResolvedNav } from "./navigation/nav-model.ts";
import type { ShellBranchState } from "./navigation/shell-view.ts";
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
} from "./navigation/shell-view.ts";
import { pageOf, spaces } from "./navigation/spaces.ts";
import type { AppPage } from "./navigation/spaces.ts";
import { travelType, travelTypeTo } from "./navigation/transition-direction.ts";
import { AppRoute } from "./routes.ts";

const AppNavigation = Router.navigable(AppRoute);

export const AppModelSchema = Schema.Struct({
  branchClosedIds: Schema.Array(Schema.String),
  branchOpenIds: Schema.Array(Schema.String),
  compactMode: Schema.Boolean,
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  draftTitle: Schema.String,
  hapticsEnabled: Schema.Boolean,
  hiddenTaskIds: Schema.Array(Schema.String),
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  keyboardHeight: Schema.Finite,
  keyboardVisible: Schema.Boolean,
  menuSheetOpen: Schema.Boolean,
  priorityOpen: Schema.Boolean,
  railStackOpenId: Schema.NullOr(Schema.String),
  reducedMotion: Schema.Boolean,
  route: AppRoute,
  searchActiveIndex: Schema.Finite,
  searchOpen: Schema.Boolean,
  searchQuery: Schema.String,
  searchTriggerId: Schema.String,
  sidebarClosed: Schema.Boolean,
  sidebarOverOpen: Schema.Boolean,
  switcherOpen: Schema.Boolean,
  syncCycle: Schema.Finite,
  tagOpen: Schema.Boolean,
  taskError: Schema.String,
  undoTask: Schema.NullOr(
    Schema.Struct({ id: Schema.String, title: Schema.String })
  ),
  viewportCoarse: Schema.Boolean,
  viewportHeight: Schema.Finite,
  viewportNative: Schema.Boolean,
  viewportWidth: Schema.Finite,
  workspaceFailed: Schema.Boolean,
});

export type AppModel = typeof AppModelSchema.Type;

export const AppMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  BranchToggled: { branchId: Schema.String },
  ChangedRoute: { route: AppRoute },
  ClosedOverSidebar: {},
  ClosedRailStack: {},
  ClosedSearch: {},
  ClosedSheetMenu: {},
  ClosedWorkspaceSwitcher: {},
  ClickedOpenMembers: {},
  ClickedOpenComposer: { title: Schema.String },
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  DeletedTaskSucceeded: { id: Schema.String },
  FailedDelete: { id: Schema.String },
  FailedTask: { reason: Schema.String },
  InsetsChanged: { bottom: Schema.Finite, top: Schema.Finite },
  KeyboardVisibilityChanged: {
    height: Schema.Finite,
    visible: Schema.Boolean,
  },
  Navigated: { page: Schema.String },
  NewTaskRequested: {},
  PendingDeleteFinished: {
    action: Schema.Literals(["sign-out", "switch"]),
    id: Schema.String,
    tenantId: Schema.NullOr(Schema.String),
  },
  OpenedRailStack: { branchId: Schema.String },
  OpenedSearch: { triggerId: Schema.String },
  OpenedWorkspaceSwitcher: {},
  ReducedMotionChanged: { reduced: Schema.Boolean },
  SearchActivated: {
    href: Schema.NullOr(Schema.String),
    id: Schema.String,
    kind: Schema.Literals(["new-task", "page", "sign-out", "workspace"]),
    label: Schema.String,
    page: Schema.NullOr(Schema.String),
    tenantId: Schema.NullOr(Schema.String),
  },
  SearchMoved: { delta: Schema.Finite },
  SearchQueryUpdated: { value: Schema.String },
  SheetMenuToggled: {},
  ShellScrolled: { top: Schema.Finite },
  SidebarClosedChanged: { closed: Schema.Boolean },
  SidebarToggled: {},
  ViewportChanged: {
    height: Schema.Finite,
    isNative: Schema.Boolean,
    pointerCoarse: Schema.Boolean,
    width: Schema.Finite,
  },
  WorkspaceSwitchFailed: {},
  WorkspaceSwitchRequested: { tenantId: Schema.String },
  WorkspaceSwitched: {},
  InviteAccepted: {},
  PickedDraftTag: { value: Schema.String },
  PasswordResetFinished: {},
  PickedDraftDueAt: { value: Schema.NullOr(Schema.DateTimeUtc) },
  RequestedCloseComposer: {},
  RequestedClosePriority: {},
  RequestedCloseInvite: {},
  RequestedCloseTag: {},
  RequestedForgotPassword: {},
  RequestedOpenPriority: {},
  RequestedOpenTag: {},
  RequestedSignIn: {},
  RequestedSignOut: {},
  RequestedSignUp: {},
  SelectedDraftPriority: { priority: PrioritySchema },
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  UndoWindowEnded: { id: Schema.String },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedTask: {},
  ReturnedToSignIn: {},
  SignedOut: {},
});

export type AppMessage = typeof AppMessageSchema.Type;

type RouteTag = (typeof AppRoute.Type)["_tag"];

const taskViews: Partial<Readonly<Record<RouteTag, TaskView>>> = {
  TasksAll: "all",
  TasksDone: "done",
  TasksToday: "today",
  TasksUpcoming: "upcoming",
};

const accountSections: Partial<Readonly<Record<RouteTag, AccountSection>>> = {
  Account: "profile",
  AccountSettings: "settings",
  AccountWorkspaces: "workspaces",
};

const isTaskRoute = Predicate.some([
  Predicate.isTagged("Home"),
  Predicate.isTagged("NewTask"),
  Predicate.isTagged("TasksAll"),
  Predicate.isTagged("TasksDone"),
  Predicate.isTagged("TasksToday"),
  Predicate.isTagged("TasksUpcoming"),
]);

const needsNameStep = (
  signedIn: boolean,
  user: AsyncResult.AsyncResult<{ readonly name: string } | null, AuthFailure>
): boolean =>
  signedIn &&
  AsyncResult.isSuccess(user) &&
  user.value !== null &&
  Str.trim(user.value.name) === "";

const removeTask = (id: string) =>
  DeleteTaskCommand.make({ id }).pipe(
    Command.match({
      onFailure: () => AppMessageSchema.FailedDelete({ id }),
      onSuccess: () => AppMessageSchema.DeletedTaskSucceeded({ id }),
    }),
    Command.afterRefetch("5 seconds")
  );

const switchWorkspaceCommand = (tenantId: string) =>
  SwitchWorkspace.make({ tenantId }).pipe(
    Command.match({
      onFailure: () => AppMessageSchema.WorkspaceSwitchFailed(),
      onSuccess: () => AppMessageSchema.WorkspaceSwitched(),
    })
  );

const flushPendingDelete = (
  id: string,
  action: "sign-out" | "switch",
  tenantId: string | null
) =>
  DeleteTaskCommand.make({ id }).pipe(
    Command.match({
      onFailure: () =>
        AppMessageSchema.PendingDeleteFinished({ action, id, tenantId }),
      onSuccess: () =>
        AppMessageSchema.PendingDeleteFinished({ action, id, tenantId }),
    }),
    Command.afterRefetch("5 seconds")
  );

const signOutCommand = () =>
  SignOut.make({}).pipe(
    Command.match({
      onFailure: () =>
        AppMessageSchema.FailedTask({
          reason: "Could not sign out. Try again.",
        }),
      onSuccess: () => AppMessageSchema.SignedOut(),
    })
  );

const without = (id: string) => (ids: readonly string[]) =>
  Arr.filter(ids, (hidden) => hidden !== id);

const modeInputOf = (model: AppModel): ShellModeInput => ({
  height: model.viewportHeight,
  isNative: model.viewportNative,
  sidebarClosed: model.sidebarClosed,
  sidebarOverOpen: model.sidebarOverOpen,
  width: model.viewportWidth,
});

const navTravel = (model: AppModel, to: AppPage): string | null =>
  model.reducedMotion ? null : travelType(spaces, pageOf(model.route._tag), to);

const pushPage = (page: string) => {
  switch (page) {
    case "Account": {
      return AppNavigation.Account.push().pipe(Command.asNoop);
    }

    case "AccountSettings": {
      return AppNavigation.AccountSettings.push().pipe(Command.asNoop);
    }

    case "AccountWorkspaces": {
      return AppNavigation.AccountWorkspaces.push().pipe(Command.asNoop);
    }

    case "Charts": {
      return AppNavigation.Charts.push().pipe(Command.asNoop);
    }

    case "Home": {
      return AppNavigation.Home.push().pipe(Command.asNoop);
    }

    case "Members": {
      return AppNavigation.Members.push().pipe(Command.asNoop);
    }

    case "NewTask": {
      return AppNavigation.NewTask.push().pipe(Command.asNoop);
    }

    case "TasksAll": {
      return AppNavigation.TasksAll.push().pipe(Command.asNoop);
    }

    case "TasksDone": {
      return AppNavigation.TasksDone.push().pipe(Command.asNoop);
    }

    case "TasksToday": {
      return AppNavigation.TasksToday.push().pipe(Command.asNoop);
    }

    case "TasksUpcoming": {
      return AppNavigation.TasksUpcoming.push().pipe(Command.asNoop);
    }

    default: {
      return null;
    }
  }
};

const bareRouteTags = new Set<RouteTag>([
  "ForgotPassword",
  "Invite",
  "NotFound",
  "ResetPassword",
  "SignIn",
  "SignUp",
  "VerifyEmail",
]);

const titleForTag = (tag: RouteTag): string => {
  if (bareRouteTags.has(tag)) {
    return APP_TITLE;
  }

  const label = labelForPage(spaces, pageOf(tag));

  return label === null ? APP_TITLE : `${label} · ${APP_TITLE}`;
};

const searchGroupsFromView = (view: WorkspacesView | null) => {
  const options = workspaceOptionsFor(view) ?? [];

  const current = Option.getOrUndefined(
    Arr.findFirst(options, (option) => option.current)
  );

  const name = current?.name ?? "Workspace";

  return searchGroupsFor(name, options);
};

const shellMessages: ShellMessages<AppMessage> = {
  onActivateSearchItem: (item) =>
    AppMessageSchema.SearchActivated({
      href: item.href,
      id: item.id,
      kind: item.kind,
      label: item.label,
      page: item.page,
      tenantId: item.tenantId,
    }),
  onCloseOver: AppMessageSchema.ClosedOverSidebar(),
  onCloseRailStack: AppMessageSchema.ClosedRailStack(),
  onCloseSearch: AppMessageSchema.ClosedSearch(),
  onCloseSheetMenu: AppMessageSchema.ClosedSheetMenu(),
  onCloseWorkspaceSwitcher: AppMessageSchema.ClosedWorkspaceSwitcher(),
  onNavigate: (page) => AppMessageSchema.Navigated({ page }),
  onNewTask: AppMessageSchema.NewTaskRequested(),
  onOpenRailStack: (branchId) => AppMessageSchema.OpenedRailStack({ branchId }),
  onOpenSearch: (triggerId) => AppMessageSchema.OpenedSearch({ triggerId }),
  onOpenWorkspaceSwitcher: AppMessageSchema.OpenedWorkspaceSwitcher(),
  onScrolled: (top) => AppMessageSchema.ShellScrolled({ top }),
  onSearchMove: (delta) => AppMessageSchema.SearchMoved({ delta }),
  onSearchQuery: (value) => AppMessageSchema.SearchQueryUpdated({ value }),
  onSwitchWorkspace: (tenantId) =>
    AppMessageSchema.WorkspaceSwitchRequested({ tenantId }),
  onToggleBranch: (branchId) => AppMessageSchema.BranchToggled({ branchId }),
  onToggleSheetMenu: AppMessageSchema.SheetMenuToggled(),
  onToggleSidebar: AppMessageSchema.SidebarToggled(),
};

const isShellBody = (
  value: unknown
): value is ShellOptions<AppMessage>["body"] =>
  typeof value === "object" && value !== null;

const hueClassNames = {
  "hue-blue": "hue-blue",
  "hue-honey": "hue-honey",
  "hue-indigo": "hue-indigo",
  "hue-plum": "hue-plum",
  "hue-slate": "hue-slate",
  "hue-violet": "hue-violet",
} as const;

const emptyDraft = {
  draftDueAt: null,
  draftPriority: "normal" as const,
  draftTag: "",
  draftTitle: "",
};

const closedOverlays = {
  menuSheetOpen: false,
  railStackOpenId: null,
  searchOpen: false,
  sidebarOverOpen: false,
  switcherOpen: false,
};

const escapeMessageFor = (
  model: AppModel,
  shellMode: ShellMode
): AppMessage | null => {
  let escapeMessage: AppMessage | null = null;

  if (model.searchOpen) {
    escapeMessage = AppMessageSchema.ClosedSearch();
  } else if (model.switcherOpen) {
    escapeMessage = AppMessageSchema.ClosedWorkspaceSwitcher();
  } else if (model.railStackOpenId !== null) {
    escapeMessage = AppMessageSchema.ClosedRailStack();
  } else if (model.menuSheetOpen) {
    escapeMessage = AppMessageSchema.ClosedSheetMenu();
  } else if (shellMode === "over") {
    escapeMessage = AppMessageSchema.ClosedOverSidebar();
  }

  return escapeMessage;
};

const phoneBarFor = (
  model: AppModel,
  resolved: ResolvedNav<AppPage>,
  page: AppPage,
  user: ShellUser,
  branchState: ShellBranchState,
  workspaceName: string
): PhoneBarOptions<AppMessage> => {
  const isNewTaskRoute = Predicate.isTagged("NewTask")(model.route);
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

  let place: PhoneBarOptions<AppMessage>["place"];
  let up: PhoneBarOptions<AppMessage>["up"] = spaceUp;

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

const shellShownFor = (
  model: AppModel,
  session: AsyncResult.AsyncResult<boolean, never>,
  currentUser: AsyncResult.AsyncResult<SessionUser | null, AuthFailure>
): boolean => {
  if (isBareAuthRoute(model.route)) {
    return false;
  }

  const signedIn = AsyncResult.match(session, {
    onFailure: () => false,
    onInitial: () => null,
    onSuccess: ({ value }) => value,
  });

  return signedIn === true && !needsNameStep(signedIn === true, currentUser);
};

const isBareAuthRoute = (route: typeof AppRoute.Type): boolean =>
  Predicate.isTagged("ResetPassword")(route) ||
  Predicate.isTagged("ForgotPassword")(route) ||
  Predicate.isTagged("VerifyEmail")(route) ||
  Predicate.isTagged("Invite")(route);

const shellFor = (
  h: Html.H<AppMessage>,
  model: AppModel,
  body: ShellOptions<AppMessage>["body"],
  user: ShellUser,
  workspacesView: WorkspacesView | null
) => {
  const shellMode = shellModeFor(modeInputOf(model));

  const workspaceOptions = workspaceOptionsFor(workspacesView);

  const currentWorkspace = Option.getOrUndefined(
    Arr.findFirst(workspaceOptions ?? [], (option) => option.current)
  );

  const workspaceName = currentWorkspace?.name ?? "Workspace";
  const page = pageOf(model.route._tag);

  const resolved = Option.getOrElse(resolveNav(spaces, page), () =>
    Option.getOrThrow(resolveNav(spaces, "Home"))
  );

  const branchState: ShellBranchState = {
    closedIds: model.branchClosedIds,
    openIds: model.branchOpenIds,
  };

  const groups = shellGroupsFor(resolved, hrefForPage, branchState);
  const isYouSpace = resolved.space.id === "you";
  const headerName = isYouSpace ? user.name : workspaceName;
  const tile: "user" | "workspace" = isYouSpace ? "user" : "workspace";

  const touchTargets =
    model.viewportNative || model.viewportCoarse || model.viewportWidth < 1024;

  const switcher = {
    failed: model.workspaceFailed,
    onOpenAccount: AppMessageSchema.Navigated({ page: "Account" }),
    onSwitch: (tenantId: string) =>
      AppMessageSchema.WorkspaceSwitchRequested({ tenantId }),
    user,
    workspaces: workspaceOptions,
  };

  const openSidebar =
    shellMode === "open" || shellMode === "over"
      ? {
          accountHref: "/account",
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
          showToggle: shellMode === "open",
          switcher,
          tile,
          touchTargets,
          user,
          workspaceAsButton: false,
          workspaceOpen: model.switcherOpen,
        }
      : null;

  const railSidebar =
    shellMode === "rail"
      ? {
          accountHref: "/account",
          back: isYouSpace,
          compact: isCompactRail(modeInputOf(model)),
          groups,
          kind: resolved.space.kind,
          messages: shellMessages,
          name: headerName,
          railStackOpenId: model.railStackOpenId,
          switcher,
          tile,
          touchTargets,
          user,
          workspaceOpen: model.switcherOpen,
        }
      : null;

  const phoneBar = phoneBarFor(
    model,
    resolved,
    page,
    user,
    branchState,
    workspaceName
  );

  const menuSheet: MenuSheetOptions<AppMessage> = {
    groups,
    kind: resolved.space.kind,
    messages: shellMessages,
    name: headerName,
    open: model.menuSheetOpen,
    hue: currentWorkspace?.hue ?? "hue-indigo",
    tile,
    user,
  };

  const searchDialog: SearchDialogOptions<AppMessage> = {
    activeIndex: model.searchActiveIndex,
    groups: searchGroupsFor(workspaceName, workspaceOptions ?? []),
    messages: shellMessages,
    open: model.searchOpen,
    phone: shellMode === "bar",
    query: model.searchQuery,
    triggerId: model.searchTriggerId,
  };

  const escapeMessage = escapeMessageFor(model, shellMode);

  const shellOptions = {
    body,
    escapeMessage,
    className: hueClassNames[currentWorkspace?.hue ?? "hue-indigo"],
    keyboardOpen: model.keyboardVisible,
    menuSheet,
    messages: shellMessages,
    mode: shellMode,
    openSidebar,
    phoneBar,
    railSidebar,
    searchDialog,
    workspaceSheet: {
      failed: model.workspaceFailed,
      onCancel: AppMessageSchema.ClosedWorkspaceSwitcher(),
      onOpenAccount: AppMessageSchema.Navigated({ page: "Account" }),
      onSwitch: (tenantId: string) =>
        AppMessageSchema.WorkspaceSwitchRequested({ tenantId }),
      open: model.switcherOpen,
      user,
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

const pageBodyFor = (
  h: Html.H<AppMessage>,
  model: AppModel,
  signedIn: boolean | null,
  shellMode: ShellMode,
  needsName: boolean
) => {
  let body;
  let inShell = false;
  const accountSection = accountSections[model.route._tag];

  if (Predicate.isTagged("ResetPassword")(model.route)) {
    body = ResetPasswordPageNoDeps(h, {
      key: "reset-password",
      onEmit: {
        PasswordReset: () => AppMessageSchema.PasswordResetFinished(),
        RequestedForgotPassword: () =>
          AppMessageSchema.RequestedForgotPassword(),
        RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
      },
      props: { token: model.route.search.token ?? null },
    });
  } else if (Predicate.isTagged("ForgotPassword")(model.route)) {
    body = ForgotPasswordPageNoDeps(h, {
      key: "forgot-password",
      onEmit: {
        RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
      },
    });
  } else if (Predicate.isTagged("VerifyEmail")(model.route)) {
    body = VerifyEmailPageNoDeps(h, {
      key: "verify-email",
      onEmit: {
        RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
      },
      props: { token: model.route.search.token ?? null },
    });
  } else if (Predicate.isTagged("Invite")(model.route)) {
    body = InvitePageNoDeps(h, {
      key: "invite",
      onEmit: {
        Accepted: () => AppMessageSchema.InviteAccepted(),
        RequestedTasks: () => AppMessageSchema.RequestedCloseInvite(),
      },
      props: { token: model.route.search.token ?? null },
    });
  } else if (signedIn === null) {
    body = null;
  } else if (needsName) {
    body = SignInPageNoDeps(h, {
      key: "sign-in",
      onEmit: {
        Authenticated: () => AppMessageSchema.Authenticated(),
        RequestedForgotPassword: () =>
          AppMessageSchema.RequestedForgotPassword(),
        RequestedSignUp: () => AppMessageSchema.RequestedSignUp(),
      },
    });
  } else if (!signedIn && Predicate.isTagged("SignUp")(model.route)) {
    body = SignUpPageNoDeps(h, {
      key: "sign-up",
      onEmit: {
        Authenticated: () => AppMessageSchema.Authenticated(),
        RequestedSignIn: () => AppMessageSchema.RequestedSignIn(),
      },
    });
  } else if (!signedIn) {
    body = SignInPageNoDeps(h, {
      key: "sign-in",
      onEmit: {
        Authenticated: () => AppMessageSchema.Authenticated(),
        RequestedForgotPassword: () =>
          AppMessageSchema.RequestedForgotPassword(),
        RequestedSignUp: () => AppMessageSchema.RequestedSignUp(),
      },
    });
  } else if (accountSection !== undefined) {
    inShell = true;
    body = AccountPageNoDeps(h, {
      key: "account",
      onEmit: {
        RequestedMembers: () => AppMessageSchema.ClickedOpenMembers(),
        RequestedSignOut: () => AppMessageSchema.RequestedSignOut(),
        ToggledCompactMode: ({ checked }) =>
          AppMessageSchema.ToggledCompactMode({ checked }),
        ToggledHaptics: ({ checked }) =>
          AppMessageSchema.ToggledHaptics({ checked }),
      },
      props: {
        compactMode: model.compactMode,
        hapticsEnabled: model.hapticsEnabled,
        section: accountSection,
      },
    });
  } else if (Predicate.isTagged("Members")(model.route)) {
    inShell = true;
    body = MembersPageNoDeps(h, {
      key: "members",
    });
  } else if (Predicate.isTagged("Charts")(model.route)) {
    inShell = true;
    body = ChartsPage(h, {
      key: "charts",
    });
  } else {
    inShell = true;
    body = TasksPageNoDeps(h, {
      key: "tasks",
      onEmit: {
        ClickedOpenComposer: ({ title }) =>
          AppMessageSchema.ClickedOpenComposer({ title }),
        ClickedSyncFeed: () => AppMessageSchema.ClickedSyncFeed(),
        CreatedTask: () => AppMessageSchema.CreatedTask(),
        ClickedUndo: () => AppMessageSchema.ClickedUndo(),
        DeletedTask: ({ id, title }) =>
          AppMessageSchema.DeletedTask({ id, title }),
        FailedTask: ({ reason }) => AppMessageSchema.FailedTask({ reason }),
        PickedDraftTag: ({ value }) =>
          AppMessageSchema.PickedDraftTag({ value }),
        PickedDraftDueAt: ({ value }) =>
          AppMessageSchema.PickedDraftDueAt({ value }),
        RequestedCloseComposer: () => AppMessageSchema.RequestedCloseComposer(),
        RequestedClosePriority: () => AppMessageSchema.RequestedClosePriority(),
        RequestedCloseTag: () => AppMessageSchema.RequestedCloseTag(),
        RequestedOpenPriority: () => AppMessageSchema.RequestedOpenPriority(),
        RequestedOpenTag: () => AppMessageSchema.RequestedOpenTag(),
        SelectedDraftPriority: ({ priority }) =>
          AppMessageSchema.SelectedDraftPriority({ priority }),
        UpdatedDraftTag: ({ value }) =>
          AppMessageSchema.UpdatedDraftTag({ value }),
        UpdatedDraftTitle: ({ value }) =>
          AppMessageSchema.UpdatedDraftTitle({ value }),
        UpdatedTask: () => AppMessageSchema.UpdatedTask(),
      },
      props: {
        compactMode: model.compactMode,
        composerOpen: Predicate.isTagged("NewTask")(model.route),
        draftDueAt: model.draftDueAt,
        draftPriority: model.draftPriority,
        draftTag: model.draftTag,
        draftTitle: model.draftTitle,
        hiddenTaskIds: model.hiddenTaskIds,
        insetBottom: model.insetBottom,
        insetTop: model.insetTop,
        newInHeader: shellMode !== "bar",
        priorityOpen: model.priorityOpen,
        syncCycle: model.syncCycle,
        tagOpen: model.tagOpen,
        taskError: model.taskError,
        undoTitle: model.undoTask?.title ?? null,
        view: taskViews[model.route._tag] ?? "home",
      },
    });
  }

  return { body, inShell };
};

const maybeShell = (
  h: Html.H<AppMessage>,
  model: AppModel,
  body: ShellOptions<AppMessage>["body"],
  inShell: boolean,
  currentUser: AsyncResult.AsyncResult<SessionUser | null, AuthFailure>,
  workspaces: AsyncResult.AsyncResult<WorkspacesView, AccessApiFailure>
) =>
  inShell
    ? shellFor(
        h,
        model,
        body,
        shellUserFor(
          AsyncResult.isSuccess(currentUser) ? currentUser.value : null
        ),
        AsyncResult.isSuccess(workspaces) ? workspaces.value : null
      )
    : null;

export const App = Html.component({
  message: AppMessageSchema,
  model: AppModelSchema,
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  queries: {
    currentUser: {
      args: () => ({ cycle: 0 }),
      query: CurrentUserQuery,
    },
    session: {
      args: () => ({ cycle: 0 }),
      query: SessionQuery,
    },
    workspaces: {
      args: () => ({ cycle: 0 }),
      query: WorkspacesQuery,
    },
  },
}).make({
  head: ({ props }) => [Head.title(titleForTag(props.route._tag))],
  init: ($) => ({
    branchClosedIds: [],
    branchOpenIds: [],
    compactMode: false,
    ...emptyDraft,
    hapticsEnabled: true,
    hiddenTaskIds: [],
    insetBottom: 0,
    insetTop: 0,
    keyboardHeight: 0,
    keyboardVisible: false,
    menuSheetOpen: false,
    priorityOpen: false,
    railStackOpenId: null,
    reducedMotion: false,
    route: $.props.route,
    searchActiveIndex: -1,
    searchOpen: false,
    searchQuery: "",
    searchTriggerId: "",
    sidebarClosed: false,
    sidebarOverOpen: false,
    switcherOpen: false,
    syncCycle: 1,
    tagOpen: false,
    taskError: "",
    undoTask: null,
    viewportCoarse: nativeViewportState.pointerCoarse,
    viewportHeight: nativeViewportState.height,
    viewportNative: nativeViewportState.isNative,
    viewportWidth: nativeViewportState.width,
    workspaceFailed: false,
  }),
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessageSchema.ChangedRoute({ route })
    ),
    watchInsets((state) =>
      AppMessageSchema.InsetsChanged({ bottom: state.bottom, top: state.top })
    ),
    watchViewport((state) =>
      AppMessageSchema.ViewportChanged({
        height: state.height,
        isNative: state.isNative,
        pointerCoarse: state.pointerCoarse,
        width: state.width,
      })
    ),
    watchSidebarPreference((closed) =>
      AppMessageSchema.SidebarClosedChanged({ closed })
    ),
    watchKeyboard((state) =>
      AppMessageSchema.KeyboardVisibilityChanged({
        height: state.height,
        visible: state.visible,
      })
    ),
    watchKeyboardShortcuts((key) =>
      key === "k"
        ? AppMessageSchema.OpenedSearch({ triggerId: "" })
        : AppMessageSchema.SidebarToggled()
    ),
    HtmlSubscription.onMediaQuery(
      "(prefers-reduced-motion: reduce)",
      (reduced) => AppMessageSchema.ReducedMotionChanged({ reduced })
    ),
  ],

  update: {
    Authenticated: ($) =>
      $.run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "success",
        })
      ),

    ChangedRoute: ($, { route }) => {
      const { undoTask } = $.model;
      const leavingComposer =
        Predicate.isTagged("NewTask")($.model.route) &&
        !Predicate.isTagged("NewTask")(route);
      const base = leavingComposer
        ? {
            ...closedOverlays,
            ...emptyDraft,
            priorityOpen: false,
            route,
            tagOpen: false,
          }
        : { ...closedOverlays, route };

      const step =
        undoTask === null || isTaskRoute(route)
          ? $.evolve(base).run(ScrollShellTop.make({}))
          : $.evolve({ ...base, undoTask: null }).run(
              Command.interrupt(UndoWindow),
              removeTask(undoTask.id),
              ScrollShellTop.make({})
            );

      const travel = navTravel($.model, pageOf(route._tag));

      return travel === null ? step : step.viewTransition([travel]);
    },

    ClickedOpenMembers: ($) =>
      $.run(AppNavigation.Members.push().pipe(Command.asNoop)),

    ClickedOpenComposer: ($, { title }) =>
      $.evolve({
        ...emptyDraft,
        draftTitle: title,
        priorityOpen: false,
        tagOpen: false,
      }).run(
        AppNavigation.NewTask.push().pipe(Command.asNoop),
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tap" })
      ),

    ClickedSyncFeed: ($) =>
      $.evolve({ syncCycle: (c) => c + 1 }).run(
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tap" })
      ),

    CreatedTask: ($) =>
      $.evolve({
        ...emptyDraft,
        priorityOpen: false,
        tagOpen: false,
        taskError: "",
      }).run(
        AppNavigation.Home.replace().pipe(Command.asNoop),
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "success",
        })
      ),

    ClickedUndo: ($) => {
      const { undoTask } = $.model;

      return undoTask === null
        ? $.model
        : $.evolve({
            hiddenTaskIds: without(undoTask.id),
            undoTask: null,
          }).run(
            Command.interrupt(UndoWindow),
            TriggerHaptic.make({
              enabled: $.model.hapticsEnabled,
              style: "tick",
            })
          );
    },

    DeletedTask: ($, { id, title }) => {
      const previous = $.model.undoTask;

      const next = $.evolve({
        hiddenTaskIds: (ids) => [...ids, id],
        taskError: "",
        undoTask: { id, title },
      }).run(
        UndoWindow.make({ id }).pipe(
          Command.map(() => AppMessageSchema.UndoWindowEnded({ id }))
        ),
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "thud" })
      );

      return previous === null ? next : next.run(removeTask(previous.id));
    },

    DeletedTaskSucceeded: ($, { id }) =>
      $.evolve({ hiddenTaskIds: without(id) }),

    FailedDelete: ($, { id }) =>
      $.evolve({
        hiddenTaskIds: without(id),
        taskError: "The task could not be deleted.",
      }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "warning",
        })
      ),

    UndoWindowEnded: ($, { id }) =>
      $.model.undoTask?.id === id
        ? $.evolve({ undoTask: null }).run(removeTask(id))
        : $.model,

    FailedTask: ($, { reason }) =>
      $.evolve({ taskError: reason }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "warning",
        })
      ),

    InsetsChanged: ($, { bottom, top }) =>
      $.evolve({ insetBottom: bottom, insetTop: top }),

    RequestedCloseInvite: ($) =>
      $.run(AppNavigation.Home.replace().pipe(Command.asNoop)),

    InviteAccepted: ($) =>
      $.evolve({ syncCycle: (c) => c + 1 }).run(
        AppNavigation.Home.replace().pipe(Command.asNoop)
      ),
    PickedDraftTag: ($, { value }) =>
      $.evolve({ draftTag: value, tagOpen: false }),

    PasswordResetFinished: ($) =>
      $.run(AppNavigation.SignIn.replace().pipe(Command.asNoop)),

    RequestedForgotPassword: ($) =>
      $.run(AppNavigation.ForgotPassword.push().pipe(Command.asNoop)),

    RequestedSignIn: ($) =>
      $.run(AppNavigation.SignIn.push().pipe(Command.asNoop)),

    RequestedSignOut: ($) => {
      const { undoTask } = $.model;

      return undoTask === null
        ? $.run(signOutCommand())
        : $.evolve({ undoTask: null }).run(
            Command.interrupt(UndoWindow),
            flushPendingDelete(undoTask.id, "sign-out", null)
          );
    },

    PendingDeleteFinished: ($, { action, id, tenantId }) => {
      const step = $.evolve({
        hiddenTaskIds: without(id),
        taskError: "",
      });

      if (action === "sign-out") {
        return step.run(signOutCommand());
      }

      return tenantId === null
        ? step
        : step.run(switchWorkspaceCommand(tenantId));
    },

    RequestedSignUp: ($) =>
      $.run(AppNavigation.SignUp.push().pipe(Command.asNoop)),

    RequestedCloseComposer: ($) =>
      $.evolve({
        ...emptyDraft,
        priorityOpen: false,
        tagOpen: false,
      }).run(
        AppNavigation.Home.replace().pipe(Command.asNoop),
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tick" })
      ),

    PickedDraftDueAt: ($, { value }) => $.evolve({ draftDueAt: value }),

    RequestedClosePriority: ($) => $.evolve({ priorityOpen: false }),
    RequestedCloseTag: ($) => $.evolve({ tagOpen: false }),
    RequestedOpenPriority: ($) => $.evolve({ priorityOpen: true }),
    RequestedOpenTag: ($) => $.evolve({ tagOpen: true }),

    SelectedDraftPriority: ($, { priority }) =>
      $.evolve({ draftPriority: priority, priorityOpen: false }).run(
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tick" })
      ),

    ToggledCompactMode: ($, { checked }) =>
      $.evolve({ compactMode: checked }).run(
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tick" })
      ),

    ToggledHaptics: ($, { checked }) =>
      $.evolve({ hapticsEnabled: checked }).run(
        TriggerHaptic.make({ enabled: checked, style: "tick" })
      ),

    UpdatedDraftTag: ($, { value }) => $.evolve({ draftTag: value }),

    UpdatedDraftTitle: ($, { value }) => $.evolve({ draftTitle: value }),

    ReturnedToSignIn: ($) =>
      $.run(
        RefreshCurrentUser.make().pipe(Command.asNoop),
        AppNavigation.SignIn.replace().pipe(Command.asNoop)
      ),

    SignedOut: ($) =>
      $.evolve({ syncCycle: (c) => c + 1, taskError: "" }).run(
        AppNavigation.SignIn.replace().pipe(Command.asNoop)
      ),

    BranchToggled: ($, { branchId }) => {
      const resolved = Option.getOrUndefined(
        resolveNav(spaces, pageOf($.model.route._tag))
      );

      if (resolved === undefined) {
        return $.model;
      }

      const state: ShellBranchState = {
        closedIds: $.model.branchClosedIds,
        openIds: $.model.branchOpenIds,
      };

      return isBranchExpanded(resolved, branchId, state)
        ? $.evolve({
            branchClosedIds: [...state.closedIds, branchId],
            branchOpenIds: without(branchId)(state.openIds),
          })
        : $.evolve({
            branchClosedIds: without(branchId)(state.closedIds),
            branchOpenIds: [...state.openIds, branchId],
          });
    },

    ClosedOverSidebar: ($) =>
      $.evolve({ sidebarOverOpen: false }).run(
        FocusById.make({ id: "shell-sidebar-toggle" })
      ),

    ClosedRailStack: ($) => {
      const branchId = $.model.railStackOpenId;
      const step = $.evolve({ railStackOpenId: null });

      return branchId === null
        ? step
        : step.run(FocusById.make({ id: `shell-rail-stack-${branchId}` }));
    },

    ClosedSearch: ($) =>
      $.evolve({ searchOpen: false }).run(
        FocusById.make({ id: $.model.searchTriggerId })
      ),

    ClosedSheetMenu: ($) =>
      $.evolve({ menuSheetOpen: false }).run(
        FocusById.make({ id: "phone-menu-trigger" })
      ),

    ClosedWorkspaceSwitcher: ($) =>
      $.evolve({ switcherOpen: false }).run(
        FocusById.make({ id: "shell-workspace-trigger" })
      ),

    KeyboardVisibilityChanged: ($, { height, visible }) =>
      $.evolve({ keyboardHeight: height, keyboardVisible: visible }),

    Navigated: ($, { page }) => {
      const navigation = pushPage(page);
      const step = $.evolve(closedOverlays);
      const moved = navigation === null ? step : step.run(navigation);

      const travel = $.model.reducedMotion
        ? null
        : travelTypeTo(spaces, pageOf($.model.route._tag), page);

      return travel === null ? moved : moved.viewTransition([travel]);
    },

    NewTaskRequested: ($) => {
      const onComposer = Predicate.isTagged("NewTask")($.model.route);
      const step = onComposer
        ? $.evolve({
            priorityOpen: false,
            searchOpen: false,
            tagOpen: false,
          })
        : $.evolve({
            ...emptyDraft,
            priorityOpen: false,
            searchOpen: false,
            tagOpen: false,
          });

      return onComposer
        ? step
        : step.run(
            AppNavigation.NewTask.push().pipe(Command.asNoop),
            TriggerHaptic.make({
              enabled: $.model.hapticsEnabled,
              style: "tap",
            })
          );
    },

    OpenedRailStack: ($, { branchId }) =>
      $.evolve({
        railStackOpenId: branchId,
        switcherOpen: false,
      }),

    OpenedSearch: ($) => {
      if (!shellShownFor($.model, $.queries.session, $.queries.currentUser)) {
        return $.model;
      }

      const triggerId =
        shellModeFor(modeInputOf($.model)) === "bar"
          ? "phone-search-trigger"
          : "shell-search-trigger";
      const view = AsyncResult.isSuccess($.queries.workspaces)
        ? $.queries.workspaces.value
        : null;

      const groups = searchGroupsFromView(view);
      const count = searchItemsMatching(groups, "").length;

      return $.evolve({
        searchActiveIndex: initialSearchIndex(count),
        searchOpen: true,
        searchQuery: "",
        searchTriggerId: triggerId,
      });
    },

    OpenedWorkspaceSwitcher: ($) =>
      $.evolve({ menuSheetOpen: false, switcherOpen: true }),

    ReducedMotionChanged: ($, { reduced }) =>
      $.evolve({ reducedMotion: reduced }),

    SearchActivated: ($, item) => {
      if (item.kind === "new-task") {
        const onComposer = Predicate.isTagged("NewTask")($.model.route);
        const step = onComposer
          ? $.evolve({ ...closedOverlays, priorityOpen: false, tagOpen: false })
          : $.evolve({
              ...closedOverlays,
              ...emptyDraft,
              priorityOpen: false,
              tagOpen: false,
            });

        return onComposer
          ? step
          : step.run(
              AppNavigation.NewTask.push().pipe(Command.asNoop),
              TriggerHaptic.make({
                enabled: $.model.hapticsEnabled,
                style: "tap",
              })
            );
      }

      if (item.kind === "sign-out") {
        const { undoTask } = $.model;

        return undoTask === null
          ? $.evolve(closedOverlays).run(signOutCommand())
          : $.evolve({ ...closedOverlays, undoTask: null }).run(
              Command.interrupt(UndoWindow),
              flushPendingDelete(undoTask.id, "sign-out", null)
            );
      }

      if (item.kind === "workspace" && item.tenantId !== null) {
        const { undoTask } = $.model;

        return undoTask === null
          ? $.evolve({ ...closedOverlays, workspaceFailed: false }).run(
              switchWorkspaceCommand(item.tenantId)
            )
          : $.evolve({
              ...closedOverlays,
              undoTask: null,
              workspaceFailed: false,
            }).run(
              Command.interrupt(UndoWindow),
              flushPendingDelete(undoTask.id, "switch", item.tenantId)
            );
      }

      const navigation = item.page === null ? null : pushPage(item.page);
      const step = $.evolve(closedOverlays);

      return navigation === null ? step : step.run(navigation);
    },

    SearchMoved: ($, { delta }) => {
      const view = AsyncResult.isSuccess($.queries.workspaces)
        ? $.queries.workspaces.value
        : null;

      const groups = searchGroupsFromView(view);
      const count = searchItemsMatching(groups, $.model.searchQuery).length;

      return $.evolve({
        searchActiveIndex: moveSearchIndex(
          $.model.searchActiveIndex,
          count,
          delta
        ),
      });
    },

    SearchQueryUpdated: ($, { value }) => {
      const view = AsyncResult.isSuccess($.queries.workspaces)
        ? $.queries.workspaces.value
        : null;

      const groups = searchGroupsFromView(view);
      const count = searchItemsMatching(groups, value).length;

      return $.evolve({
        searchActiveIndex: initialSearchIndex(count),
        searchQuery: value,
      });
    },

    SheetMenuToggled: ($) =>
      $.evolve({ menuSheetOpen: !$.model.menuSheetOpen }),

    ShellScrolled: ($) => $.model,

    SidebarClosedChanged: ($, { closed }) => {
      const input = modeInputOf($.model);
      const before = shellModeFor(input);
      const after = shellModeFor({ ...input, sidebarClosed: closed });
      const step = $.evolve({ sidebarClosed: closed });

      return before === after || $.model.reducedMotion
        ? step
        : step.viewTransition(["sidebar-toggle"]);
    },

    SidebarToggled: ($) => {
      if (!shellShownFor($.model, $.queries.session, $.queries.currentUser)) {
        return $.model;
      }

      const mode = shellModeFor(modeInputOf($.model));

      if (mode === "open") {
        return $.run(SetSidebarClosed.make({ closed: true }));
      }

      if (mode === "rail") {
        if ($.model.viewportWidth >= 1024 && $.model.viewportHeight >= 480) {
          return $.run(SetSidebarClosed.make({ closed: false }));
        }

        const opened = $.evolve({ sidebarOverOpen: true }).run(
          FocusById.make({ id: "shell-workspace-trigger" })
        );

        return $.model.reducedMotion
          ? opened
          : opened.viewTransition(["sidebar-over"]);
      }

      if (mode === "over") {
        return $.model.reducedMotion
          ? $.evolve({ sidebarOverOpen: false })
          : $.evolve({ sidebarOverOpen: false }).viewTransition([
              "sidebar-over",
            ]);
      }

      return $.model;
    },

    ViewportChanged: ($, { height, isNative, pointerCoarse, width }) =>
      $.evolve({
        viewportCoarse: pointerCoarse,
        viewportHeight: height,
        viewportNative: isNative,
        viewportWidth: width,
      }),

    WorkspaceSwitchFailed: ($) =>
      $.evolve({ workspaceFailed: true }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "warning",
        })
      ),

    WorkspaceSwitchRequested: ($, { tenantId }) => {
      const { undoTask } = $.model;

      return undoTask === null
        ? $.evolve({ workspaceFailed: false }).run(
            switchWorkspaceCommand(tenantId)
          )
        : $.evolve({ undoTask: null, workspaceFailed: false }).run(
            Command.interrupt(UndoWindow),
            flushPendingDelete(undoTask.id, "switch", tenantId)
          );
    },

    WorkspaceSwitched: ($) => {
      const step = $.evolve({
        ...closedOverlays,
        workspaceFailed: false,
      }).run(AppNavigation.Home.push().pipe(Command.asNoop));

      const travel = navTravel($.model, "Home");

      return travel === null ? step : step.viewTransition([travel]);
    },

    UpdatedTask: ($) =>
      $.evolve({ taskError: "" }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "success",
        })
      ),
  },

  view: (h, model) => {
    const signedIn = AsyncResult.match(h.queries.session, {
      onFailure: () => false,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const sessionLoading = AsyncResult.isInitial(h.queries.session);
    const shellMode = shellModeFor(modeInputOf(model));

    const needsName = needsNameStep(signedIn === true, h.queries.currentUser);

    const page = pageBodyFor(h, model, signedIn, shellMode, needsName);

    const { body } = page;

    let { inShell } = page;

    const bareAuthRoute = isBareAuthRoute(model.route);

    if (sessionLoading && !bareAuthRoute) {
      inShell = false;
    }

    const frameBody =
      sessionLoading && !bareAuthRoute
        ? h.div.class("h-full w-full bg-background")
        : body;

    const shellBody = isShellBody(frameBody) ? frameBody : h.text("");

    const shellElement = maybeShell(
      h,
      model,
      shellBody,
      inShell,
      h.queries.currentUser,
      h.queries.workspaces
    );

    const protectionHeight = model.insetTop * 1.2;

    return h.div
      .class("relative h-dvh w-full overflow-hidden bg-background")
      .children(
        shellElement ??
          ScrollView(h, {
            insetBottom: model.insetBottom,
            insetTop: model.insetTop,
          }).children(frameBody),
        model.insetTop > 0
          ? h.div
              .class("pointer-events-none absolute inset-x-0 top-0 w-full")
              .style({ height: `${protectionHeight}px` })
              .children(ScrollEdge(h, { variant: "status" }))
          : h.div.class("hidden")
      );
  },
});
