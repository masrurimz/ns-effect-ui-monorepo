import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  APP_TITLE,
  Card,
  CardContent,
  FIELD_CLASS,
  FIELD_LABEL_CLASS,
} from "../../../shared/ui/index.ts";
import { RequestPasswordReset } from "./request-password-reset.ts";

export const ForgotPasswordPageModelSchema = Schema.Struct({
  email: Schema.String,
  error: Schema.String,
  sent: Schema.Boolean,
});

export type ForgotPasswordPageModel = typeof ForgotPasswordPageModelSchema.Type;

export const ForgotPasswordEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export type ForgotPasswordPageEvent = typeof ForgotPasswordEventsSchema.Type;

export const ForgotPasswordMessageSchema = UiSchema.TaggedEnum({
  ClickedSignIn: {},
  ClickedSubmit: {},
  EmailUpdated: { value: Schema.String },
  RequestFailed: {},
  RequestSucceeded: {},
});

export type ForgotPasswordPageMessage = typeof ForgotPasswordMessageSchema.Type;

export const ForgotPasswordPageNoDeps = Html.component({
  events: ForgotPasswordEventsSchema,
  message: ForgotPasswordMessageSchema,
  model: ForgotPasswordPageModelSchema,
  name: "ForgotPasswordPage",
  props: Schema.Struct({}),
}).make({
  init: () => ({ email: "", error: "", sent: false }),
  update: {
    ClickedSignIn: ($) => $.emit(ForgotPasswordEventsSchema.RequestedSignIn()),
    ClickedSubmit: ($) =>
      $.run(
        RequestPasswordReset.make({ email: $.model.email }).pipe(
          Command.match({
            onFailure: () => ForgotPasswordMessageSchema.RequestFailed(),
            onSuccess: () => ForgotPasswordMessageSchema.RequestSucceeded(),
          })
        )
      ),
    EmailUpdated: ($, { value }) => $.evolve({ email: value }),
    RequestFailed: ($) =>
      $.evolve({ error: "Could not send the link. Try again." }),
    RequestSucceeded: ($) => $.evolve({ sent: true }),
  },
  view(h, model) {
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
              .children("Reset your password.")
          ),
        Card(h, { class: "min-w-0" }).children(
          CardContent(h).children(
            model.sent
              ? h.div
                  .class("flex flex-col gap-4")
                  .children(
                    h.p
                      .attr("role", "status")
                      .class("text-sm")
                      .children(
                        "If that address has an account, we sent a link."
                      ),
                    h.button
                      .attr("type", "button")
                      .class(
                        "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                      )
                      .on("click", ForgotPasswordMessageSchema.ClickedSignIn())
                      .children("Back to sign in")
                  )
              : h.form
                  .class("flex flex-col gap-4")
                  .on("submit", ForgotPasswordMessageSchema.ClickedSubmit())
                  .children(
                    h.div.class("flex flex-col gap-1.5").children(
                      h.label
                        .attr("for", "forgot-email-input")
                        .class(FIELD_LABEL_CLASS)
                        .children("Email"),
                      h.input
                        .id("forgot-email-input")
                        .attr("aria-label", "Email")
                        .attr("name", "email")
                        .attr("type", "email")
                        .attr("autocomplete", "email")
                        .attr("placeholder", "you@example.com")
                        .class(FIELD_CLASS)
                        .value(model.email)
                        .on("input", ({ value }) =>
                          ForgotPasswordMessageSchema.EmailUpdated({ value })
                        )
                    ),
                    model.error === ""
                      ? h.p
                          .class("text-xs text-muted-foreground")
                          .children(
                            "Enter your account email and we will send a reset link."
                          )
                      : h.p
                          .attr("role", "alert")
                          .class("text-xs text-red-500")
                          .children(model.error),
                    h.button
                      .id("submit-forgot-btn")
                      .attr("type", "submit")
                      .class(
                        "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                      )
                      .children("Send reset link"),
                    h.button
                      .attr("type", "button")
                      .class("min-h-11 text-xs text-primary underline")
                      .on("click", ForgotPasswordMessageSchema.ClickedSignIn())
                      .children("Back to sign in")
                  )
          )
        )
      );
  },
});

export const ForgotPasswordPage = ForgotPasswordPageNoDeps.pipe(
  Component.provide(RequestPasswordReset.layer)
);
