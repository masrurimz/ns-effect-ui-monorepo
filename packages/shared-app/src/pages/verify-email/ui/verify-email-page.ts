import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import { AuthLayout, RefreshCurrentUser } from "../../../shared/auth/index.ts";
import { VerifyEmailQuery } from "./verify-email-query.ts";

export const VerifyEmailPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export const VerifyEmailPageModelSchema = Schema.Struct({});

export const VerifyEmailEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export const VerifyEmailMessageSchema = UiSchema.TaggedEnum({
  ClickedSignIn: {},
});

export const VerifyEmailPageNoDeps = Html.component({
  events: VerifyEmailEventsSchema,
  message: VerifyEmailMessageSchema,
  model: VerifyEmailPageModelSchema,
  name: "VerifyEmailPage",
  props: VerifyEmailPagePropsSchema,
  queries: {
    verification: {
      args: ({ props }) => ({ token: props.token ?? "" }),
      query: VerifyEmailQuery,
    },
  },
}).make({
  init: () => ({}),
  update: {
    ClickedSignIn: ($) =>
      $.emit(VerifyEmailEventsSchema.RequestedSignIn()).run(
        RefreshCurrentUser.make().pipe(Command.asNoop)
      ),
  },
  view(h) {
    const result = h.queries.verification;
    const tokenMissing = h.props.token === null || h.props.token === "";

    let body = "";
    let statusRole: "status" | "alert" = "status";

    if (tokenMissing) {
      body = "This link is missing its verification token.";
      statusRole = "alert";
    } else if (AsyncResult.isSuccess(result)) {
      body = "Your email is verified.";
    } else if (AsyncResult.isFailure(result)) {
      body = "It has expired or was already used.";
      statusRole = "alert";
    }

    const status = h.p
      .attr("role", statusRole)
      .class("text-base text-muted-foreground")
      .children(body === "" ? "Verifying your email…" : body);

    let title = "Verifying your email";

    if (tokenMissing || AsyncResult.isFailure(result)) {
      title = "This link no longer works";
    } else if (AsyncResult.isSuccess(result)) {
      title = "Email verified";
    }

    return AuthLayout(h, {
      detail: null,
      progress: AsyncResult.isSuccess(result) && !tokenMissing ? 6 : 0,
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
