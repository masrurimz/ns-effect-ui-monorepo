import * as Redacted from "effect/Redacted";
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
import { ResetPassword } from "./reset-password.ts";

export const ResetPasswordPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export type ResetPasswordPageProps = typeof ResetPasswordPagePropsSchema.Type;

export const ResetPasswordPageModelSchema = Schema.Struct({
  error: Schema.String,
  password: Schema.Redacted(Schema.String),
});

export type ResetPasswordPageModel = typeof ResetPasswordPageModelSchema.Type;

export const ResetPasswordEventsSchema = UiSchema.TaggedEnum({
  PasswordReset: {},
  RequestedForgotPassword: {},
});

export type ResetPasswordPageEvent = typeof ResetPasswordEventsSchema.Type;

export const ResetPasswordMessageSchema = UiSchema.TaggedEnum({
  ClickedForgot: {},
  ClickedSubmit: {},
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  ResetFailed: {},
  ResetSucceeded: {},
});

export type ResetPasswordPageMessage = typeof ResetPasswordMessageSchema.Type;

export const ResetPasswordPageNoDeps = Html.component({
  events: ResetPasswordEventsSchema,
  message: ResetPasswordMessageSchema,
  model: ResetPasswordPageModelSchema,
  name: "ResetPasswordPage",
  props: ResetPasswordPagePropsSchema,
}).make({
  init: () => ({ error: "", password: Redacted.make("") }),
  update: {
    ClickedForgot: ($) =>
      $.emit(ResetPasswordEventsSchema.RequestedForgotPassword()),
    ClickedSubmit: ($) =>
      $.props.token === null
        ? $.model
        : $.run(
            ResetPassword.make({
              newPassword: $.model.password,
              token: $.props.token ?? "",
            }).pipe(
              Command.match({
                onFailure: () => ResetPasswordMessageSchema.ResetFailed(),
                onSuccess: () => ResetPasswordMessageSchema.ResetSucceeded(),
              })
            )
          ),
    PasswordUpdated: ($, { value }) => $.evolve({ password: value }),
    ResetFailed: ($) =>
      $.evolve({
        error: "This link has expired or was already used.",
        password: Redacted.make(""),
      }),
    ResetSucceeded: ($) => $.emit(ResetPasswordEventsSchema.PasswordReset()),
  },
  view(h, model) {
    const { token } = h.props;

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
              .children("Set a new password.")
          ),
        Card(h, { class: "min-w-0" }).children(
          CardContent(h).children(
            token === null || token === ""
              ? h.div
                  .class("flex flex-col gap-4")
                  .children(
                    h.p
                      .attr("role", "alert")
                      .class("text-sm text-red-500")
                      .children("This link is missing its reset token."),
                    h.button
                      .attr("type", "button")
                      .class(
                        "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                      )
                      .on("click", ResetPasswordMessageSchema.ClickedForgot())
                      .children("Request a new link")
                  )
              : h.form
                  .class("flex flex-col gap-4")
                  .on("submit", ResetPasswordMessageSchema.ClickedSubmit())
                  .children(
                    h.div.class("flex flex-col gap-1.5").children(
                      h.label
                        .attr("for", "reset-password-input")
                        .class(FIELD_LABEL_CLASS)
                        .children("New password"),
                      h.input
                        .id("reset-password-input")
                        .attr("aria-label", "New password")
                        .attr("name", "password")
                        .attr("type", "password")
                        .attr("autocomplete", "new-password")
                        .attr("placeholder", "New password")
                        .class(FIELD_CLASS)
                        .value(Redacted.value(model.password))
                        .on("input", ({ value }) =>
                          ResetPasswordMessageSchema.PasswordUpdated({
                            value: Redacted.make(value),
                          })
                        )
                    ),
                    model.error === ""
                      ? h.p
                          .class("text-xs text-muted-foreground")
                          .children("Choose a password you have not used here.")
                      : h.div
                          .class("flex flex-col gap-2")
                          .children(
                            h.p
                              .id("reset-error")
                              .attr("role", "alert")
                              .class("text-xs text-red-500")
                              .children(model.error),
                            h.button
                              .attr("type", "button")
                              .class("text-xs text-primary underline")
                              .on(
                                "click",
                                ResetPasswordMessageSchema.ClickedForgot()
                              )
                              .children("Request a new link")
                          ),
                    h.button
                      .id("submit-reset-btn")
                      .attr("type", "submit")
                      .class(
                        "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                      )
                      .children("Set new password")
                  )
          )
        )
      );
  },
});

export const ResetPasswordPage = ResetPasswordPageNoDeps.pipe(
  Component.provide(ResetPassword.layer)
);
