import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AuthMark } from "../../../shared/auth/index.ts";
import {
  PAGE_CLASS,
  PageTitle,
  PRIMARY_BUTTON_CLASS,
} from "../../../shared/ui/index.ts";
import { VerifyEmailQuery } from "./verify-email-query.ts";

export const VerifyEmailPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export type VerifyEmailPageProps = typeof VerifyEmailPagePropsSchema.Type;

export const VerifyEmailPageModelSchema = Schema.Struct({});

export type VerifyEmailPageModel = typeof VerifyEmailPageModelSchema.Type;

export const VerifyEmailEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export type VerifyEmailPageEvent = typeof VerifyEmailEventsSchema.Type;

export const VerifyEmailMessageSchema = UiSchema.TaggedEnum({
  ClickedSignIn: {},
});

export type VerifyEmailPageMessage = typeof VerifyEmailMessageSchema.Type;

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
    ClickedSignIn: ($) => $.emit(VerifyEmailEventsSchema.RequestedSignIn()),
  },
  view(h) {
    const result = h.queries.verification;
    const tokenMissing = h.props.token === null || h.props.token === "";

    let mark: "brand" | "mail" | "warn" = "mail";
    let title = "Verifying your email";
    let body = "";
    let statusRole: "status" | "alert" = "status";

    if (tokenMissing) {
      mark = "warn";
      title = "This link no longer works";
      body = "This link is missing its verification token.";
      statusRole = "alert";
    } else if (AsyncResult.isSuccess(result)) {
      mark = "brand";
      title = "Email verified";
      body = "Your email is verified.";
    } else if (AsyncResult.isFailure(result)) {
      mark = "warn";
      title = "This link no longer works";
      body = "It has expired or was already used.";
      statusRole = "alert";
    }

    return h.main
      .class(PAGE_CLASS)
      .children(
        AuthMark(h, mark),
        h.div
          .class("flex flex-col gap-5")
          .children(
            h.div
              .class("flex flex-col gap-2")
              .children(
                PageTitle(h, title),
                body === ""
                  ? h.p
                      .attr("role", statusRole)
                      .class("text-base text-muted-foreground")
                      .children("Verifying your email…")
                  : h.p
                      .attr("role", statusRole)
                      .class("text-base text-muted-foreground")
                      .children(body)
              ),
            h.button
              .attr("type", "button")
              .class(PRIMARY_BUTTON_CLASS)
              .on("click", VerifyEmailMessageSchema.ClickedSignIn())
              .children("Continue to sign in")
          )
      );
  },
});

export const VerifyEmailPage = VerifyEmailPageNoDeps;
