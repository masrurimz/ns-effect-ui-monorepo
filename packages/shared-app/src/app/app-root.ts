import * as Match from "effect/Match";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ToastProvider } from "effect/ui/kit";

import {
  FlushThenSignOut,
  FlushThenSwitch,
  PendingDelete,
  PendingDeleteMessageSchema,
} from "../pages/tasks/index.ts";
import type { WorkspacesView } from "../shared/api/index.ts";
import {
  AlertsQuery,
  MembersQuery,
  MoneySummaryQuery,
  ProjectsQuery,
  WorkspaceViewQuery,
  WorkspacesQuery,
} from "../shared/api/index.ts";
import type { AuthFailure, SessionUser } from "../shared/auth/index.ts";
import {
  CurrentUserQuery,
  RefreshCurrentUser,
  SessionQuery,
} from "../shared/auth/index.ts";
import {
  Device,
  ScrollShellTop,
  Settings,
  TriggerHaptic,
} from "../shared/device/index.ts";
import { AppRoute } from "../shared/routes/index.ts";
import { ScrollEdge } from "../shared/ui/blocks/index.ts";
import { AppMessageSchema, AppModelSchema } from "./app-schema.ts";
import type { AppMessage } from "./app-schema.ts";
import { loadFailed } from "./load-failed.ts";
import { titleForTag } from "./navigation/page-title.ts";
import { AppNavigation, pushPage } from "./navigation/push-page.ts";
import { shellDataFor } from "./navigation/shell-data.ts";
import { shellUserFor, workspaceOptionsFor } from "./navigation/shell-view.ts";
import { emptyBadges, pageOf, spacesFor } from "./navigation/spaces.ts";
import type { AppPage } from "./navigation/spaces.ts";
import { travelType, travelTypeTo } from "./navigation/transition-direction.ts";
import { pageBodyFor } from "./page-body.ts";
import { AppShell } from "./shell/app-shell.ts";
import { closeUndoToast, openUndoToast } from "./undo-toast.ts";

const isTaskRoute = Predicate.some([
  Predicate.isTagged("Home"),
  Predicate.isTagged("NewTask"),
  Predicate.isTagged("TaskDetail"),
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
      onSuccess: ({ deletedId }) =>
        AppMessageSchema.WorkspaceSwitched({ deletedId }),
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
    })
  );

const navTravel = (
  reducedMotion: boolean,
  from: AppPage,
  to: AppPage
): string | null =>
  reducedMotion ? null : travelType(spacesFor([], emptyBadges), from, to);

const isSignInRoute = (route: typeof AppRoute.Type): boolean =>
  Predicate.isTagged("SignIn")(route) || Predicate.isTagged("SignUp")(route);

const isBareAuthRoute = (route: typeof AppRoute.Type): boolean =>
  Predicate.isTagged("ResetPassword")(route) ||
  Predicate.isTagged("ForgotPassword")(route) ||
  Predicate.isTagged("VerifyEmail")(route) ||
  Predicate.isTagged("Invite")(route);

const isShellBody = (value: unknown): value is Html.Element<AppMessage> =>
  typeof value === "object" && value !== null;

const confirmedTenant = (
  workspaces: AsyncResult.AsyncResult<WorkspacesView, unknown>
) => {
  const tenantId = AsyncResult.isSuccess(workspaces)
    ? workspaces.value.currentTenantId
    : null;

  return tenantId === null ? undefined : { tenantId };
};

const invoiceListArgs = (
  route: typeof AppRoute.Type,
  workspaces: AsyncResult.AsyncResult<WorkspacesView, unknown>
) => {
  const tenant = confirmedTenant(workspaces);

  return Predicate.isTagged("ProjectMoneyInvoices")(route) &&
    tenant !== undefined
    ? { projectId: route.params.projectId, tenantId: tenant.tenantId }
    : undefined;
};

const projectsArgs = (
  route: typeof AppRoute.Type,
  workspaces: AsyncResult.AsyncResult<WorkspacesView, unknown>
) =>
  Predicate.isTagged("Projects")(route)
    ? confirmedTenant(workspaces)
    : undefined;

const membersArgs = (route: typeof AppRoute.Type) =>
  Predicate.isTagged("MembersPeople")(route) ? {} : undefined;

const AppRootEventsSchema = UiSchema.TaggedEnum({
  RequestedReload: {},
  SignedOut: {},
});

const AppRootNoDeps = Html.component({
  events: AppRootEventsSchema,
  message: AppMessageSchema,
  model: AppModelSchema,
  name: "AppRoot",
  props: Schema.Struct({ route: AppRoute }),
  reads: { device: Device, pendingDelete: PendingDelete },
  queries: {
    currentUser: {
      args: () => ({}),
      query: CurrentUserQuery,
    },
    session: {
      args: () => ({}),
      query: SessionQuery,
    },
    workspaces: {
      args: () => ({}),
      query: WorkspacesQuery,
    },
    alerts: {
      args: ({ queries }) => confirmedTenant(queries.workspaces),
      dropPrevious: true,
      query: AlertsQuery,
    },
    projects: {
      args: ({ queries }) => confirmedTenant(queries.workspaces),
      dropPrevious: true,
      query: ProjectsQuery,
    },
    money: {
      args: ({ model, queries }) =>
        invoiceListArgs(model.route, queries.workspaces),
      dropPrevious: true,
      query: MoneySummaryQuery,
    },
    workspaceView: {
      args: ({ model, queries }) =>
        projectsArgs(model.route, queries.workspaces),
      dropPrevious: true,
      query: WorkspaceViewQuery,
    },
    members: {
      args: ({ model }) => membersArgs(model.route),
      dropPrevious: true,
      query: MembersQuery,
    },
  },
}).make({
  head: ({ model }) => [Head.title(titleForTag(model.route._tag))],
  init: ($) => ({
    route: $.props.route,
    taskError: "",
    workspaceFailed: false,
  }),
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessageSchema.ChangedRoute({ route })
    ),
  ],

  update: {
    Authenticated: ($) => {
      const step = $.run(TriggerHaptic.make({ style: "success" }));

      return isSignInRoute($.model.route)
        ? step.run(AppNavigation.Home.replace().pipe(Command.asNoop))
        : step;
    },

    ChangedRoute: ($, { route }) => {
      const moved = $.evolve({ route });

      const step = (
        isTaskRoute(route)
          ? moved
          : moved
              .send(PendingDelete, PendingDeleteMessageSchema.RemovePending())
              .send(ToastProvider, closeUndoToast)
      ).run(ScrollShellTop.make({}));

      const fromPage = pageOf($.model.route._tag);
      const toPage = pageOf(route._tag);

      const travel =
        fromPage === null || toPage === null
          ? null
          : navTravel($.reads.device.reducedMotion, fromPage, toPage);

      return travel === null ? step : step.viewTransition([travel]);
    },

    ClickedOpenMembers: ($) =>
      $.run(AppNavigation.MembersPeople.push().pipe(Command.asNoop)),

    CreatedTask: ($) =>
      $.evolve({ taskError: "" }).run(
        AppNavigation.Home.replace().pipe(Command.asNoop),
        TriggerHaptic.make({ style: "success" })
      ),

    DeletedTask: ($, { id, title }) =>
      $.send(
        PendingDelete,
        PendingDeleteMessageSchema.DeletedTask({ id, title })
      ).send(ToastProvider, openUndoToast(title)),

    FailedTask: ($, { reason }) =>
      $.evolve({ taskError: reason }).run(
        TriggerHaptic.make({ style: "warning" })
      ),

    ClosedProjectForm: ($, { page, projectId }) =>
      $.run(
        page === "ProjectPlanBoard"
          ? AppNavigation.ProjectPlanBoard.replace({
              params: { projectId },
              search: {},
            }).pipe(Command.asNoop)
          : AppNavigation[page]
              .replace({ params: { projectId } })
              .pipe(Command.asNoop)
      ),

    ClosedTaskDetail: ($, { view }) => {
      const replace = Match.value(view).pipe(
        Match.when("all", () => AppNavigation.TasksAll.replace(undefined)),
        Match.when("done", () => AppNavigation.TasksDone.replace(undefined)),
        Match.when("today", () => AppNavigation.TasksToday.replace(undefined)),
        Match.when("upcoming", () =>
          AppNavigation.TasksUpcoming.replace(undefined)
        ),
        Match.orElse(() => AppNavigation.Home.replace(undefined))
      );

      return $.run(replace.pipe(Command.asNoop));
    },

    OpenedTaskDetail: ($, { id, view }) =>
      $.run(
        AppNavigation.TaskDetail.push({
          params: { taskId: id, view },
        }).pipe(Command.asNoop)
      ),

    RequestedCloseInvite: ($) =>
      $.run(AppNavigation.Home.replace().pipe(Command.asNoop)),

    InviteAccepted: ($) =>
      $.run(AppNavigation.Home.replace().pipe(Command.asNoop)),
    PasswordResetFinished: ($) =>
      $.run(AppNavigation.SignIn.replace().pipe(Command.asNoop)),

    RequestedForgotPassword: ($) =>
      $.run(AppNavigation.ForgotPassword.push().pipe(Command.asNoop)),

    RequestedSignIn: ($) =>
      $.run(AppNavigation.SignIn.push().pipe(Command.asNoop)),

    RequestedSignOut: ($) =>
      $.send(PendingDelete, PendingDeleteMessageSchema.FlushStarted())
        .send(ToastProvider, closeUndoToast)
        .run(flushThenSignOut($.reads.pendingDelete.undoTask?.id ?? null)),

    RequestedSignUp: ($) =>
      $.run(AppNavigation.SignUp.push().pipe(Command.asNoop)),

    RequestedReload: ($) => $.emit(AppRootEventsSchema.RequestedReload()),

    RequestedCloseComposer: ($) =>
      $.run(
        AppNavigation.Home.replace().pipe(Command.asNoop),
        TriggerHaptic.make({ style: "tick" })
      ),

    ReturnedToSignIn: ($) =>
      $.run(
        RefreshCurrentUser.make().pipe(Command.asNoop),
        AppNavigation.SignIn.replace().pipe(Command.asNoop)
      ),

    SignedOut: ($) =>
      $.evolve({ taskError: "" })
        .send(PendingDelete, PendingDeleteMessageSchema.Cleared())
        .send(ToastProvider, closeUndoToast)
        .emit(AppRootEventsSchema.SignedOut()),

    Navigated: ($, { page, projectId, travel }) => {
      const step = $.evolve({}).run(pushPage(page, projectId));

      if (!travel || $.reads.device.reducedMotion) {
        return step;
      }

      const fromPage = pageOf($.model.route._tag);

      if (fromPage === null) {
        return step;
      }

      const kind = travelTypeTo(spacesFor([], emptyBadges), fromPage, page);

      return kind === null ? step : step.viewTransition([kind]);
    },

    NewTaskRequested: ($) =>
      Predicate.isTagged("NewTask")($.model.route)
        ? $.model
        : $.run(
            AppNavigation.NewTask.push().pipe(Command.asNoop),
            TriggerHaptic.make({ style: "tap" })
          ),

    WorkspaceSwitchFailed: ($) =>
      $.evolve({ workspaceFailed: true }).run(
        TriggerHaptic.make({ style: "warning" })
      ),

    WorkspaceSwitchRequested: ($, { tenantId }) =>
      $.evolve({ workspaceFailed: false })
        .send(PendingDelete, PendingDeleteMessageSchema.FlushStarted())
        .send(ToastProvider, closeUndoToast)
        .run(
          flushThenSwitch($.reads.pendingDelete.undoTask?.id ?? null, tenantId)
        ),

    WorkspaceSwitched: ($, { deletedId }) => {
      const step = $.evolve({ workspaceFailed: false })
        .send(
          PendingDelete,
          PendingDeleteMessageSchema.WorkspaceSwitched({ deletedId })
        )
        .run(AppNavigation.Home.push().pipe(Command.asNoop));

      const fromPage = pageOf($.model.route._tag);

      const travel =
        fromPage === null
          ? null
          : navTravel($.reads.device.reducedMotion, fromPage, "Home");

      return travel === null ? step : step.viewTransition([travel]);
    },

    UpdatedTask: ($) =>
      $.evolve({ taskError: "" }).run(TriggerHaptic.make({ style: "success" })),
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

    const workspaces: WorkspacesView | null = AsyncResult.match(
      h.queries.workspaces,
      {
        onFailure: () => null,
        onInitial: () => null,
        onSuccess: ({ value }) => value,
      }
    );

    const tenantId = workspaces?.currentTenantId ?? "";

    const shellData = shellDataFor(
      h.queries.alerts,
      h.queries.projects,
      h.queries.money,
      h.queries.workspaceView,
      h.queries.members
    );

    const page = pageBodyFor(
      h,
      model,
      device,
      signedIn,
      needsName,
      tenantId,
      h.queries.projects
    );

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

    const protectionHeight = device.insetTop * 1.2;

    return h.div
      .class("relative h-dvh w-full overflow-hidden bg-background")
      .children(
        AppShell(h, {
          fallback: loadFailed(h, AppMessageSchema.RequestedReload()),
          key: "shell",
          onEmit: {
            Navigated: ({ page: targetPage, projectId, travel }) =>
              AppMessageSchema.Navigated({
                page: targetPage,
                projectId,
                travel,
              }),
            RequestedNewTask: () => AppMessageSchema.NewTaskRequested(),
            RequestedSignOut: () => AppMessageSchema.RequestedSignOut(),
            RequestedSwitchWorkspace: ({ tenantId: nextTenantId }) =>
              AppMessageSchema.WorkspaceSwitchRequested({
                tenantId: nextTenantId,
              }),
          },
          props: {
            badges: shellData.badges,
            can: shellData.can,
            projects: shellData.projects,
            route: model.route,
            shown: inShell,
            user: shellUserFor(currentUser),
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

export const AppRoot = AppRootNoDeps.pipe(
  Component.provide([Device, Settings])
);
