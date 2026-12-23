import * as Schema from "effect/Schema";
import { Route } from "effect/ui";

export const AppRoute = Route.union({
  Account: Route.make("/account"),
  Charts: Route.make("/charts"),
  ForgotPassword: Route.make("/forgot-password"),
  NewTask: Route.make("/tasks/new"),
  NotFound: Route.make("/*"),
  ResetPassword: Route.make("/reset-password", {
    search: { token: Schema.optional(Schema.String) },
  }),
  Tasks: Route.make("/"),
  VerifyEmail: Route.make("/verify-email", {
    search: { token: Schema.optional(Schema.String) },
  }),
});
