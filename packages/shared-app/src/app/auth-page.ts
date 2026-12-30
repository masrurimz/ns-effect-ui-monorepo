import * as Predicate from "effect/Predicate";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { ForgotPasswordPageNoDeps } from "../pages/forgot-password/index.ts";
import { InvitePageNoDeps } from "../pages/invite/index.ts";
import { ResetPasswordPageNoDeps } from "../pages/reset-password/index.ts";
import { VerifyEmailPageNoDeps } from "../pages/verify-email/index.ts";
import type { AppRoute } from "../shared/routes/index.ts";
import { AppMessageSchema } from "./app-schema.ts";
import type { AppMessage } from "./app-schema.ts";
import { loadFailed } from "./load-failed.ts";

export const authPage = (
  h: Html.H<AppMessage>,
  route: typeof AppRoute.Type
): View.Child<AppMessage, unknown> | null => {
  const fallback = loadFailed(h, AppMessageSchema.RequestedReload());

  if (Predicate.isTagged("ResetPassword")(route)) {
    return ResetPasswordPageNoDeps(h, {
      fallback,
      key: "reset-password",
      onEmit: {
        PasswordReset: () => AppMessageSchema.PasswordResetFinished(),
        RequestedForgotPassword: () =>
          AppMessageSchema.RequestedForgotPassword(),
        RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
      },
      props: { token: route.search.token ?? null },
    });
  }

  if (Predicate.isTagged("ForgotPassword")(route)) {
    return ForgotPasswordPageNoDeps(h, {
      fallback,
      key: "forgot-password",
      onEmit: {
        RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
      },
    });
  }

  if (Predicate.isTagged("VerifyEmail")(route)) {
    return VerifyEmailPageNoDeps(h, {
      fallback,
      key: "verify-email",
      onEmit: {
        RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
      },
      props: { token: route.search.token ?? null },
    });
  }

  if (Predicate.isTagged("Invite")(route)) {
    return InvitePageNoDeps(h, {
      fallback,
      key: "invite",
      onEmit: {
        Accepted: () => AppMessageSchema.InviteAccepted(),
        RequestedTasks: () => AppMessageSchema.RequestedCloseInvite(),
        SignedOut: () => AppMessageSchema.RequestedReload(),
      },
      props: { token: route.search.token ?? null },
    });
  }

  return null;
};
