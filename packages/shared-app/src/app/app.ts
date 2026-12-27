import { PrioritySchema } from "@ns-effect-ui/domain";
import * as Match from "effect/Match";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AccountPageNoDeps } from "../pages/account/index.ts";
import { ChartsPage } from "../pages/charts/index.ts";
import { ForgotPasswordPageNoDeps } from "../pages/forgot-password/index.ts";
import { InvitePageNoDeps } from "../pages/invite/index.ts";
import { MembersPageNoDeps } from "../pages/members/index.ts";
import { ResetPasswordPageNoDeps } from "../pages/reset-password/index.ts";
import { SignInPageNoDeps } from "../pages/sign-in/index.ts";
import {
  DeleteTaskCommand,
  TasksPageNoDeps,
  UndoWindow,
} from "../pages/tasks/index.ts";
import { VerifyEmailPageNoDeps } from "../pages/verify-email/index.ts";
import {
  AuthFailureReasonSchema,
  AuthModeSchema,
  SessionQuery,
} from "../shared/auth/index.ts";
import { TriggerHaptic, watchInsets } from "../shared/device/index.ts";
import { APP_TITLE, ScrollView } from "../shared/ui/index.ts";
import { AppRoute } from "./routes.ts";

const AppNavigation = Router.navigable(AppRoute);

export const AppModelSchema = Schema.Struct({
  authError: Schema.String,
  authMode: AuthModeSchema,
  compactMode: Schema.Boolean,
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  draftTitle: Schema.String,
  email: Schema.String,
  hapticsEnabled: Schema.Boolean,
  hiddenTaskIds: Schema.Array(Schema.String),
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  password: Schema.Redacted(Schema.String),
  priorityOpen: Schema.Boolean,
  route: AppRoute,
  syncCycle: Schema.Finite,
  tagOpen: Schema.Boolean,
  taskError: Schema.String,
  undoTask: Schema.NullOr(
    Schema.Struct({ id: Schema.String, title: Schema.String })
  ),
});

export type AppModel = typeof AppModelSchema.Type;

export const AppMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  ChangedRoute: { route: AppRoute },
  ClickedAuthenticate: {},
  ClickedOpenAccount: {},
  ClickedOpenCharts: {},
  ClickedOpenMembers: {},
  ClickedOpenComposer: { title: Schema.String },
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  DeletedTaskSucceeded: { id: Schema.String },
  FailedDelete: { id: Schema.String },
  FailedAuthentication: { reason: AuthFailureReasonSchema },
  FailedTask: { reason: Schema.String },
  InsetsChanged: { bottom: Schema.Finite, top: Schema.Finite },
  InviteAccepted: {},
  PickedDraftTag: { value: Schema.String },
  PasswordResetFinished: {},
  RequestedCloseAccount: {},
  RequestedCloseMembers: {},
  RequestedCloseCharts: {},
  RequestedCloseComposer: {},
  RequestedClosePriority: {},
  RequestedCloseInvite: {},
  RequestedCloseTag: {},
  RequestedForgotPassword: {},
  RequestedOpenPriority: {},
  RequestedOpenTag: {},
  SelectedAuthMode: { mode: AuthModeSchema },
  SelectedDraftPriority: { priority: PrioritySchema },
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  UndoWindowEnded: { id: Schema.String },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedEmail: { value: Schema.String },
  UpdatedPassword: { value: Schema.Redacted(Schema.String) },
  UpdatedTask: {},
  ReturnedToSignIn: {},
  SignedOut: {},
});

export type AppMessage = typeof AppMessageSchema.Type;

const removeTask = (id: string) =>
  DeleteTaskCommand.make({ id }).pipe(
    Command.match({
      onFailure: () => AppMessageSchema.FailedDelete({ id }),
      onSuccess: () => AppMessageSchema.DeletedTaskSucceeded({ id }),
    }),
    Command.afterRefetch("5 seconds")
  );

const without = (id: string) => (ids: readonly string[]) =>
  ids.filter((hidden) => hidden !== id);

export const App = Html.component({
  message: AppMessageSchema,
  model: AppModelSchema,
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  queries: {
    session: {
      args: () => ({ cycle: 0 }),
      query: SessionQuery,
    },
  },
}).make({
  head: () => [Head.title(APP_TITLE)],
  init: ($) => ({
    authError: "",
    authMode: "sign-in" as const,
    compactMode: false,
    draftPriority: "normal" as const,
    draftTag: "",
    draftTitle: "",
    email: "",
    hapticsEnabled: true,
    hiddenTaskIds: [],
    insetBottom: 0,
    insetTop: 0,
    password: Redacted.make(""),
    priorityOpen: false,
    route: $.props.route,
    syncCycle: 1,
    tagOpen: false,
    taskError: "",
    undoTask: null,
  }),
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessageSchema.ChangedRoute({ route })
    ),
    watchInsets((state) =>
      AppMessageSchema.InsetsChanged({ bottom: state.bottom, top: state.top })
    ),
  ],

  update: {
    Authenticated: ($) =>
      $.evolve({ authError: "", password: Redacted.make("") }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "success",
        })
      ),

    ChangedRoute: ($, { route }) => {
      const { undoTask } = $.model;

      return undoTask === null ||
        Predicate.isTagged("Tasks")(route) ||
        Predicate.isTagged("NewTask")(route)
        ? $.evolve({ route })
        : $.evolve({ route, undoTask: null }).run(
            Command.interrupt(UndoWindow),
            removeTask(undoTask.id)
          );
    },

    ClickedAuthenticate: ($) => $.model,
    ClickedOpenAccount: ($) =>
      $.run(AppNavigation.Account.push().pipe(Command.asNoop)),

    ClickedOpenMembers: ($) =>
      $.run(AppNavigation.Members.push().pipe(Command.asNoop)),

    ClickedOpenCharts: ($) =>
      $.run(AppNavigation.Charts.push().pipe(Command.asNoop)),

    ClickedOpenComposer: ($, { title }) =>
      $.evolve({
        draftPriority: "normal" as const,
        draftTag: "",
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
        draftTitle: "",
        priorityOpen: false,
        tagOpen: false,
        taskError: "",
      }).run(
        AppNavigation.Tasks.replace().pipe(Command.asNoop),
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

    FailedAuthentication: ($, { reason }) =>
      $.evolve({
        authError: Match.value(reason).pipe(
          Match.tag(
            "DecodeFailed",
            () => "The server returned an unexpected response."
          ),
          Match.tag("Forbidden", (failure) =>
            failure.rules.length > 0
              ? `Not allowed: ${failure.rules.join(", ")}`
              : "You are not allowed to sign in."
          ),
          Match.tag(
            "Network",
            () => "Cannot reach the server. Check your connection."
          ),
          Match.tag("RateLimited", (failure) => failure.message),
          Match.tag("Rejected", (failure) => failure.message),
          Match.tag("Unauthorized", (failure) => failure.message),
          Match.exhaustive
        ),
      }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "warning",
        })
      ),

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
      $.run(AppNavigation.Tasks.replace().pipe(Command.asNoop)),

    InviteAccepted: ($) =>
      $.evolve({ syncCycle: (c) => c + 1 }).run(
        AppNavigation.Tasks.replace().pipe(Command.asNoop)
      ),
    PickedDraftTag: ($, { value }) =>
      $.evolve({ draftTag: value, tagOpen: false }),

    PasswordResetFinished: ($) =>
      $.run(AppNavigation.Tasks.replace().pipe(Command.asNoop)),

    RequestedCloseAccount: ($) =>
      $.run(AppNavigation.Tasks.replace().pipe(Command.asNoop)),

    RequestedCloseMembers: ($) =>
      $.run(AppNavigation.Account.replace().pipe(Command.asNoop)),

    RequestedCloseCharts: ($) =>
      $.run(AppNavigation.Tasks.replace().pipe(Command.asNoop)),

    RequestedForgotPassword: ($) =>
      $.run(AppNavigation.ForgotPassword.push().pipe(Command.asNoop)),

    RequestedCloseComposer: ($) =>
      $.run(
        AppNavigation.Tasks.replace().pipe(Command.asNoop),
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tick" })
      ),

    RequestedClosePriority: ($) => $.evolve({ priorityOpen: false }),
    RequestedCloseTag: ($) => $.evolve({ tagOpen: false }),
    RequestedOpenPriority: ($) => $.evolve({ priorityOpen: true }),
    RequestedOpenTag: ($) => $.evolve({ tagOpen: true }),

    SelectedAuthMode: ($, { mode }) =>
      $.evolve({ authError: "", authMode: mode }).run(
        TriggerHaptic.make({ enabled: $.model.hapticsEnabled, style: "tick" })
      ),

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

    UpdatedEmail: ($, { value }) => $.evolve({ email: value }),

    UpdatedPassword: ($, { value }) => $.evolve({ password: value }),

    ReturnedToSignIn: ($) =>
      $.run(AppNavigation.Tasks.replace().pipe(Command.asNoop)),

    SignedOut: ($) =>
      $.evolve({ password: Redacted.make(""), syncCycle: (c) => c + 1 }).run(
        AppNavigation.Tasks.replace().pipe(Command.asNoop)
      ),

    UpdatedTask: ($) =>
      $.evolve({ taskError: "" }).run(
        TriggerHaptic.make({
          enabled: $.model.hapticsEnabled,
          style: "success",
        })
      ),
  },

  view: (h, model) => {
    const signedIn = AsyncResult.isSuccess(h.queries.session)
      ? h.queries.session.value
      : false;

    let body;
    let showsTasks = false;

    if (Predicate.isTagged("ResetPassword")(model.route)) {
      body = ResetPasswordPageNoDeps(h, {
        key: "reset-password",
        onEmit: {
          PasswordReset: () => AppMessageSchema.PasswordResetFinished(),
          RequestedForgotPassword: () =>
            AppMessageSchema.RequestedForgotPassword(),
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
    } else if (!signedIn) {
      body = SignInPageNoDeps(h, {
        key: "sign-in",
        onEmit: {
          Authenticated: () => AppMessageSchema.Authenticated(),
          AuthenticationFailed: ({ reason }) =>
            AppMessageSchema.FailedAuthentication({ reason }),
          EmailUpdated: ({ value }) => AppMessageSchema.UpdatedEmail({ value }),
          PasswordUpdated: ({ value }) =>
            AppMessageSchema.UpdatedPassword({ value }),
          RequestedForgotPassword: () =>
            AppMessageSchema.RequestedForgotPassword(),
          SelectedAuthMode: ({ mode }) =>
            AppMessageSchema.SelectedAuthMode({ mode }),
        },
        props: {
          authError: model.authError,
          authMode: model.authMode,
          email: model.email,
          password: model.password,
        },
      });
    } else if (Predicate.isTagged("Account")(model.route)) {
      body = AccountPageNoDeps(h, {
        key: "account",
        onEmit: {
          RequestedMembers: () => AppMessageSchema.ClickedOpenMembers(),
          RequestedTasks: () => AppMessageSchema.RequestedCloseAccount(),
          SignedOut: () => AppMessageSchema.SignedOut(),
          ToggledCompactMode: ({ checked }) =>
            AppMessageSchema.ToggledCompactMode({ checked }),
          ToggledHaptics: ({ checked }) =>
            AppMessageSchema.ToggledHaptics({ checked }),
        },
        props: {
          compactMode: model.compactMode,
          hapticsEnabled: model.hapticsEnabled,
        },
      });
    } else if (Predicate.isTagged("Members")(model.route)) {
      body = MembersPageNoDeps(h, {
        key: "members",
        onEmit: {
          RequestedClose: () => AppMessageSchema.RequestedCloseMembers(),
        },
      });
    } else if (Predicate.isTagged("Charts")(model.route)) {
      body = ChartsPage(h, {
        key: "charts",
        onEmit: {
          RequestedClose: () => AppMessageSchema.RequestedCloseCharts(),
        },
      });
    } else {
      showsTasks = true;
      body = TasksPageNoDeps(h, {
        key: "tasks",
        onEmit: {
          ClickedOpenAccount: () => AppMessageSchema.ClickedOpenAccount(),
          ClickedOpenCharts: () => AppMessageSchema.ClickedOpenCharts(),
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
          RequestedCloseComposer: () =>
            AppMessageSchema.RequestedCloseComposer(),
          RequestedClosePriority: () =>
            AppMessageSchema.RequestedClosePriority(),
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
          draftPriority: model.draftPriority,
          draftTag: model.draftTag,
          draftTitle: model.draftTitle,
          hiddenTaskIds: model.hiddenTaskIds,
          insetBottom: model.insetBottom,
          insetTop: model.insetTop,
          priorityOpen: model.priorityOpen,
          syncCycle: model.syncCycle,
          tagOpen: model.tagOpen,
          taskError: model.taskError,
          undoTitle: model.undoTask?.title ?? null,
        },
      });
    }

    const protectionHeight = model.insetTop * 1.2;

    return h.div
      .class("relative h-[100dvh] w-full overflow-hidden bg-background")
      .children(
        showsTasks
          ? body
          : ScrollView(h, {
              insetBottom: model.insetBottom,
              insetTop: model.insetTop,
            }).children(body),
        model.insetTop > 0
          ? h.div
              .class("pointer-events-none absolute inset-x-0 top-0 w-full")
              .style({ height: `${protectionHeight}px` })
              .children(
                h.div.class("w-full bg-background").style({
                  height: `${protectionHeight * 0.45}px`,
                  opacity: "1",
                }),
                h.div.class("w-full bg-background").style({
                  height: `${protectionHeight * 0.35}px`,
                  opacity: "0.8",
                }),
                h.div.class("w-full bg-background").style({
                  height: `${protectionHeight * 0.2}px`,
                  opacity: "0.35",
                })
              )
          : h.div.class("hidden")
      );
  },
});
