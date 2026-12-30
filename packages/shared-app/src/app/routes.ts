import * as Schema from "effect/Schema";
import { Route } from "effect/ui";

export const AppRoute = Route.union({
  Account: Route.make("/account"),
  AccountSettings: Route.make("/account/settings"),
  AccountWorkspaces: Route.make("/account/workspaces"),
  Charts: Route.make("/charts"),
  ForgotPassword: Route.make("/forgot-password"),
  Home: Route.make("/"),
  Invite: Route.make("/invite", {
    search: { token: Schema.optional(Schema.String) },
  }),
  Members: Route.make("/members"),
  NewTask: Route.make("/tasks/new"),
  NotFound: Route.make("/*"),
  ResetPassword: Route.make("/reset-password", {
    search: { token: Schema.optional(Schema.String) },
  }),
  SignIn: Route.make("/sign-in"),
  SignUp: Route.make("/sign-up"),
  TasksAll: Route.make("/tasks/all"),
  TasksDone: Route.make("/tasks/done"),
  TasksToday: Route.make("/tasks/today"),
  TasksUpcoming: Route.make("/tasks/upcoming"),
  VerifyEmail: Route.make("/verify-email", {
    search: { token: Schema.optional(Schema.String) },
  }),
});
