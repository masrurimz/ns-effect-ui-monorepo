import * as Schema from "effect/Schema";
import { Route } from "effect/ui";

export const AppRoute = Route.union({
  Account: Route.make("/account"),
  Charts: Route.make("/charts"),
  ForgotPassword: Route.make("/forgot-password"),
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
  Tasks: Route.make("/"),
  VerifyEmail: Route.make("/verify-email", {
    search: { token: Schema.optional(Schema.String) },
  }),
});
