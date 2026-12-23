import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { APP_TITLE, Card, CardContent } from "../../../shared/ui/index.ts";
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

    let status = h.p
      .attr("role", "status")
      .class("text-sm text-muted-foreground")
      .children("Verifying your email…");

    if (tokenMissing) {
      status = h.p
        .attr("role", "alert")
        .class("text-sm text-red-500")
        .children("This link is missing its verification token.");
    } else if (AsyncResult.isSuccess(result)) {
      status = h.p
        .attr("role", "status")
        .class("text-sm")
        .children("Your email is verified.");
    } else if (AsyncResult.isFailure(result)) {
      status = h.p
        .attr("role", "alert")
        .class("text-sm text-red-500")
        .children("This verification link has expired or is invalid.");
    }

    return h.main
      .class(
        "grid grid-cols-1 items-start gap-4 w-full max-w-md mx-auto p-4 pb-24 md:pt-12 bg-background text-foreground"
      )
      .children(
        h.section
          .class("ep-hero-banner flex flex-col gap-3 p-5 rounded-2xl")
          .children(
            h.h1.class("text-2xl font-bold").children(APP_TITLE),
            h.p
              .class("ep-hero-subtitle text-sm")
              .children("Email verification.")
          ),
        Card(h, { class: "min-w-0" }).children(
          CardContent(h).children(
            h.div
              .class("flex flex-col gap-4")
              .children(
                status,
                h.button
                  .attr("type", "button")
                  .class(
                    "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                  )
                  .on("click", VerifyEmailMessageSchema.ClickedSignIn())
                  .children("Continue to sign in")
              )
          )
        )
      );
  },
});

export const VerifyEmailPage = VerifyEmailPageNoDeps;
