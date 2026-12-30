import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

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
  FlushThenSignOut,
  FlushThenSwitch,
  PendingDelete,
  PendingDeleteMessageSchema,
  TasksPageNoDeps,
} from "../pages/tasks/index.ts";
import type { TaskView } from "../pages/tasks/index.ts";
import { VerifyEmailPageNoDeps } from "../pages/verify-email/index.ts";
import type { WorkspacesView } from "../shared/api/index.ts";
import { WorkspacesQuery } from "../shared/api/index.ts";
import type { AuthFailure, SessionUser } from "../shared/auth/index.ts";
import {
  CurrentUserQuery,
  RefreshCurrentUser,
  SessionQuery,
} from "../shared/auth/index.ts";
import {
  Device,
  ScrollShellTop,
  TriggerHaptic,
} from "../shared/device/index.ts";
import type { DeviceModel } from "../shared/device/index.ts";
import { APP_TITLE, ScrollEdge } from "../shared/ui/blocks/index.ts";
import {
  labelForPage,
  shellUserFor,
  workspaceOptionsFor,
} from "./navigation/shell-view.ts";
import { AppPageSchema, pageOf, spaces } from "./navigation/spaces.ts";
import type { AppPage } from "./navigation/spaces.ts";
import { travelType, travelTypeTo } from "./navigation/transition-direction.ts";
import { AppRoute } from "./routes.ts";
import { AppShell } from "./shell/app-shell.ts";

const AppNavigation = Router.navigable(AppRoute);

export const AppModelSchema = Schema.Struct({
  compactMode: Schema.Boolean,
  hapticsEnabled: Schema.Boolean,
  route: AppRoute,
  syncCycle: Schema.Finite,
  taskError: Schema.String,
  workspaceCycle: Schema.Finite,
  workspaceFailed: Schema.Boolean,
});

export type AppModel = typeof AppModelSchema.Type;

export const AppMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  ChangedRoute: { route: AppRoute },
  ClickedOpenMembers: {},
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  Navigated: { page: AppPageSchema, travel: Schema.Boolean },
  NewTaskRequested: {},
  WorkspaceSwitchFailed: {},
  WorkspaceSwitchRequested: { tenantId: Schema.String },
  WorkspaceSwitched: {},
  InviteAccepted: {},
  PasswordResetFinished: {},
  RequestedCloseComposer: {},
  RequestedCloseInvite: {},
  RequestedForgotPassword: {},
  RequestedSignIn: {},
  RequestedSignOut: {},
  RequestedSignUp: {},
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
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

const flushThenSwitch = (pendingDeleteId: string | null, tenantId: string) =>
  FlushThenSwitch.make({ pendingDeleteId, tenantId }).pipe(
    Command.match({
      onFailure: () => AppMessageSchema.WorkspaceSwitchFailed(),
      onSuccess: () => AppMessageSchema.WorkspaceSwitched(),
    })
  );

const flushThenSignOut = (pendingDeleteId: string | null) =>
  FlushThenSignOut.make({ pendingDeleteId }).pipe(
    Command.match({
      onFailure: () =>
        AppMessageSchema.FailedTask({
          reason: "Could not sign out. Try again.",
        }),
      onSuccess: () => AppMessageSchema.SignedOut(),
    }),
    Command.afterRefetch("5 seconds")
  );

const navTravel = (
  reducedMotion: boolean,
  from: AppPage,
  to: AppPage
): string | null => (reducedMotion ? null : travelType(spaces, from, to));

const pagePushes = {
  Account: AppNavigation.Account.push(),
  AccountSettings: AppNavigation.AccountSettings.push(),
  AccountWorkspaces: AppNavigation.AccountWorkspaces.push(),
  Charts: AppNavigation.Charts.push(),
  Home: AppNavigation.Home.push(),
  Members: AppNavigation.Members.push(),
  TasksAll: AppNavigation.TasksAll.push(),
  TasksDone: AppNavigation.TasksDone.push(),
  TasksToday: AppNavigation.TasksToday.push(),
  TasksUpcoming: AppNavigation.TasksUpcoming.push(),
};

const pushPage = (page: AppPage) => pagePushes[page].pipe(Command.asNoop);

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

const isBareAuthRoute = (route: typeof AppRoute.Type): boolean =>
  Predicate.isTagged("ResetPassword")(route) ||
  Predicate.isTagged("ForgotPassword")(route) ||
  Predicate.isTagged("VerifyEmail")(route) ||
  Predicate.isTagged("Invite")(route);

const pageBodyFor = (
  h: Html.H<AppMessage>,
  model: AppModel,
  device: DeviceModel,
  signedIn: boolean | null,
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
        ClickedOpenComposer: () => AppMessageSchema.NewTaskRequested(),
        ClickedSyncFeed: () => AppMessageSchema.ClickedSyncFeed(),
        CreatedTask: () => AppMessageSchema.CreatedTask(),
        ClickedUndo: () => AppMessageSchema.ClickedUndo(),
        DeletedTask: ({ id, title }) =>
          AppMessageSchema.DeletedTask({ id, title }),
        FailedTask: ({ reason }) => AppMessageSchema.FailedTask({ reason }),
        RequestedCloseComposer: () => AppMessageSchema.RequestedCloseComposer(),
        UpdatedTask: () => AppMessageSchema.UpdatedTask(),
      },
      props: {
        compactMode: model.compactMode,
        composerOpen: Predicate.isTagged("NewTask")(model.route),
        hapticsEnabled: model.hapticsEnabled,
        insetBottom: device.insetBottom,
        insetTop: device.insetTop,
        newInHeader: !(device.viewportNative || device.viewportWidth < 600),
        syncCycle: model.syncCycle,
        taskError: model.taskError,
        view: taskViews[model.route._tag] ?? "home",
        workspaceCycle: model.workspaceCycle,
      },
    });
  }

  return { body, inShell };
};

const isShellBody = (value: unknown): value is Html.Element<AppMessage> =>
  typeof value === "object" && value !== null;

const AppRoot = Html.component({
  message: AppMessageSchema,
  model: AppModelSchema,
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  reads: { device: Device, pendingDelete: PendingDelete },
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
    compactMode: false,
    hapticsEnabled: true,
    route: $.props.route,
    syncCycle: 1,
    taskError: "",
    workspaceCycle: 1,
    workspaceFailed: false,
  }),
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessageSchema.ChangedRoute({ route })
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
      const pending = $.reads.pendingDelete.undoTask;

      const base = { route };

      const step =
        pending === null || isTaskRoute(route)
          ? $.evolve(base).run(ScrollShellTop.make({}))
          : $.evolve(base)
              .send(PendingDelete, PendingDeleteMessageSchema.RemovePending())
              .run(ScrollShellTop.make({}));

      const travel = navTravel(
        $.reads.device.reducedMotion,
        pageOf($.model.route._tag),
        pageOf(route._tag)
      );

      return travel === null ? step : step.viewTransition([travel]);
    },

    ClickedOpenMembers: ($) =>
      $.run(AppNavigation.Members.push().pipe(Command.asNoop)),

    ClickedSyncFeed: ($) =>
      $.evolve({ syncCycle: (c) => c + 1 }).run(
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tap" })
      ),

    CreatedTask: ($) =>
      $.evolve({ taskError: "" }).run(
        AppNavigation.Home.replace().pipe(Command.asNoop),
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "success",
        })
      ),

    ClickedUndo: ($) =>
      $.send(PendingDelete, PendingDeleteMessageSchema.UndoRequested()),

    DeletedTask: ($, { id, title }) =>
      $.send(
        PendingDelete,
        PendingDeleteMessageSchema.DeletedTask({ id, title })
      ),

    FailedTask: ($, { reason }) =>
      $.evolve({ taskError: reason }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "warning",
        })
      ),

    RequestedCloseInvite: ($) =>
      $.run(AppNavigation.Home.replace().pipe(Command.asNoop)),

    InviteAccepted: ($) =>
      $.evolve({
        syncCycle: (c) => c + 1,
        workspaceCycle: (c) => c + 1,
      }).run(AppNavigation.Home.replace().pipe(Command.asNoop)),
    PasswordResetFinished: ($) =>
      $.run(AppNavigation.SignIn.replace().pipe(Command.asNoop)),

    RequestedForgotPassword: ($) =>
      $.run(AppNavigation.ForgotPassword.push().pipe(Command.asNoop)),

    RequestedSignIn: ($) =>
      $.run(AppNavigation.SignIn.push().pipe(Command.asNoop)),

    RequestedSignOut: ($) => {
      const pendingDeleteId = $.reads.pendingDelete.undoTask?.id ?? null;

      return $.send(
        PendingDelete,
        PendingDeleteMessageSchema.FlushStarted({ id: pendingDeleteId })
      ).run(flushThenSignOut(pendingDeleteId));
    },

    RequestedSignUp: ($) =>
      $.run(AppNavigation.SignUp.push().pipe(Command.asNoop)),

    RequestedCloseComposer: ($) =>
      $.run(
        AppNavigation.Home.replace().pipe(Command.asNoop),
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

    ReturnedToSignIn: ($) =>
      $.run(
        RefreshCurrentUser.make().pipe(Command.asNoop),
        AppNavigation.SignIn.replace().pipe(Command.asNoop)
      ),

    SignedOut: ($) =>
      $.evolve({
        syncCycle: (c) => c + 1,
        taskError: "",
        workspaceCycle: (c) => c + 1,
      })
        .send(PendingDelete, PendingDeleteMessageSchema.Cleared())
        .run(AppNavigation.SignIn.replace().pipe(Command.asNoop)),

    Navigated: ($, { page, travel }) => {
      const step = $.evolve({}).run(pushPage(page));

      if (!travel || $.reads.device.reducedMotion) {
        return step;
      }

      const kind = travelTypeTo(spaces, pageOf($.model.route._tag), page);

      return kind === null ? step : step.viewTransition([kind]);
    },

    NewTaskRequested: ($) =>
      Predicate.isTagged("NewTask")($.model.route)
        ? $.model
        : $.run(
            AppNavigation.NewTask.push().pipe(Command.asNoop),
            TriggerHaptic.make({
              enabled: $.model.hapticsEnabled,
              style: "tap",
            })
          ),

    WorkspaceSwitchFailed: ($) =>
      $.evolve({ workspaceFailed: true }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "warning",
        })
      ),

    WorkspaceSwitchRequested: ($, { tenantId }) => {
      const pendingDeleteId = $.reads.pendingDelete.undoTask?.id ?? null;

      const step = $.evolve({ workspaceFailed: false });

      return step
        .send(
          PendingDelete,
          PendingDeleteMessageSchema.FlushStarted({ id: pendingDeleteId })
        )
        .run(flushThenSwitch(pendingDeleteId, tenantId));
    },

    WorkspaceSwitched: ($) => {
      const step = $.evolve({
        workspaceCycle: (c) => c + 1,
        workspaceFailed: false,
      })
        .send(PendingDelete, PendingDeleteMessageSchema.Cleared())
        .run(AppNavigation.Home.push().pipe(Command.asNoop));

      const travel = navTravel(
        $.reads.device.reducedMotion,
        pageOf($.model.route._tag),
        "Home"
      );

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
    const { device } = h.reads;

    const needsName = needsNameStep(signedIn === true, h.queries.currentUser);

    const page = pageBodyFor(h, model, device, signedIn, needsName);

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

    const currentUser: SessionUser | null = AsyncResult.match(
      h.queries.currentUser,
      {
        onFailure: () => null,
        onInitial: () => null,
        onSuccess: ({ value }) => value,
      }
    );

    const workspaces: WorkspacesView | null = AsyncResult.match(
      h.queries.workspaces,
      {
        onFailure: () => null,
        onInitial: () => null,
        onSuccess: ({ value }) => value,
      }
    );

    const protectionHeight = device.insetTop * 1.2;

    return h.div
      .class("relative h-dvh w-full overflow-hidden bg-background")
      .children(
        AppShell(h, {
          key: "shell",
          onEmit: {
            Navigated: ({ page: targetPage, travel }) =>
              AppMessageSchema.Navigated({ page: targetPage, travel }),
            RequestedNewTask: () => AppMessageSchema.NewTaskRequested(),
            RequestedSignOut: () => AppMessageSchema.RequestedSignOut(),
            RequestedSwitchWorkspace: ({ tenantId }) =>
              AppMessageSchema.WorkspaceSwitchRequested({ tenantId }),
          },
          props: {
            hapticsEnabled: model.hapticsEnabled,
            route: model.route,
            shown: inShell,
            user: shellUserFor(currentUser),
            workspaceCycle: model.workspaceCycle,
            workspaceFailed: model.workspaceFailed,
            workspaces: workspaceOptionsFor(workspaces),
          },
          slots: { page: shellBody },
        }),
        device.insetTop > 0
          ? h.div
              .class("pointer-events-none absolute inset-x-0 top-0 w-full")
              .style({ height: `${protectionHeight}px` })
              .children(ScrollEdge(h, { variant: "status" }))
          : h.div.class("hidden")
      );
  },
});

export const App = Component.provide(AppRoot, [
  {
    props: (
      _props: { readonly route: typeof AppRoute.Type },
      model: AppModel
    ) => ({
      hapticsEnabled: model.hapticsEnabled,
    }),
    provider: PendingDelete,
  },
  Device,
]);
