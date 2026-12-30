import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import { AuthLayout, RefreshCurrentUser } from "../../../shared/auth/index.ts";
import { VerifyEmail } from "./verify-email-query.ts";

export const VerifyEmailPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export const VerifyEmailPageModelSchema = Schema.Struct({
  status: Schema.Literals(["failed", "idle", "success"]),
});

export const VerifyEmailEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export const VerifyEmailMessageSchema = UiSchema.TaggedEnum({
  ClickedSignIn: {},
  VerificationFailed: {},
  VerificationSucceeded: {},
});

export const VerifyEmailPageNoDeps = Html.component({
  events: VerifyEmailEventsSchema,
  message: VerifyEmailMessageSchema,
  model: VerifyEmailPageModelSchema,
  name: "VerifyEmailPage",
  props: VerifyEmailPagePropsSchema,
}).make({
  init: ($) =>
    $.props.token === null || $.props.token === ""
      ? $.set({ status: "failed" as const })
      : $.set({ status: "idle" as const }).run(
          VerifyEmail.make({ token: $.props.token }).pipe(
            Command.skipOnRestore,
            Command.match({
              onFailure: () => VerifyEmailMessageSchema.VerificationFailed(),
              onSuccess: () => VerifyEmailMessageSchema.VerificationSucceeded(),
            })
          )
        ),
  update: {
    ClickedSignIn: ($) =>
      $.emit(VerifyEmailEventsSchema.RequestedSignIn()).run(
        RefreshCurrentUser.make().pipe(Command.asNoop)
      ),
    VerificationFailed: ($) => $.evolve({ status: "failed" as const }),
    VerificationSucceeded: ($) => $.evolve({ status: "success" as const }),
  },
  view(h, model) {
    const tokenMissing = h.props.token === null || h.props.token === "";

    let body = "";
    let statusRole: "status" | "alert" = "status";

    if (tokenMissing) {
      body = "This link is missing its verification token.";
      statusRole = "alert";
    } else if (model.status === "success") {
      body = "Your email is verified.";
    } else if (model.status === "failed") {
      body = "It has expired or was already used.";
      statusRole = "alert";
    }

    const status = h.p
      .attr("role", statusRole)
      .class("text-base text-muted-foreground")
      .children(body === "" ? "Verifying your email…" : body);

    let title = "Verifying your email";

    if (tokenMissing || model.status === "failed") {
      title = "This link no longer works";
    } else if (model.status === "success") {
      title = "Email verified";
    }

    return AuthLayout(h, {
      detail: null,
      progress: model.status === "success" ? 6 : 0,
      title,
      children: [
        status,
        Button(h, {
          class: "w-full",
          onPress: VerifyEmailMessageSchema.ClickedSignIn(),
          size: "touch-lg",
        }).children("Continue to sign in"),
      ],
    });
  },
});
