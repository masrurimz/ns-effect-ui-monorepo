import * as Predicate from "effect/Predicate";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { AccountPageNoDeps } from "../pages/account/index.ts";
import type { AccountSection } from "../pages/account/index.ts";
import { ChartsPage } from "../pages/charts/index.ts";
import { ForgotPasswordPageNoDeps } from "../pages/forgot-password/index.ts";
import { InvitePageNoDeps } from "../pages/invite/index.ts";
import { MembersPageNoDeps } from "../pages/members/index.ts";
import { ResetPasswordPageNoDeps } from "../pages/reset-password/index.ts";
import { SignInPageNoDeps } from "../pages/sign-in/index.ts";
import { SignUpPageNoDeps } from "../pages/sign-up/index.ts";
import { TasksPageNoDeps } from "../pages/tasks/index.ts";
import type { TaskView } from "../pages/tasks/index.ts";
import { VerifyEmailPageNoDeps } from "../pages/verify-email/index.ts";
import type { DeviceModel } from "../shared/device/index.ts";
import { AppMessageSchema } from "./app-schema.ts";
import type { AppMessage, AppModel } from "./app-schema.ts";
import type { AppRoute } from "./routes.ts";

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

export const pageBodyFor = (
  h: Html.H<AppMessage>,
  model: AppModel,
  device: DeviceModel,
  signedIn: boolean | null,
  needsName: boolean
) => {
  const belowStatusBar = <R>(page: View.Child<AppMessage, R>) =>
    h.div.style({ paddingTop: `${device.insetTop}px` }).children(page);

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
    body = belowStatusBar(
      AccountPageNoDeps(h, {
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
      })
    );
  } else if (Predicate.isTagged("Members")(model.route)) {
    inShell = true;
    body = belowStatusBar(
      MembersPageNoDeps(h, {
        key: "members",
      })
    );
  } else if (Predicate.isTagged("Charts")(model.route)) {
    inShell = true;
    body = belowStatusBar(
      ChartsPage(h, {
        key: "charts",
      })
    );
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
