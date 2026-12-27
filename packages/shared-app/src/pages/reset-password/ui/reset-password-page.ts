import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  AuthFailureReasonSchema,
  AuthMark,
  AuthPasswordField,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
} from "../../../shared/auth/index.ts";
import {
  LINK_BUTTON_CLASS,
  PAGE_CLASS,
  PageTitle,
  PRIMARY_BUTTON_CLASS,
} from "../../../shared/ui/index.ts";
import { ResetPassword } from "./reset-password.ts";

export const ResetPasswordPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export type ResetPasswordPageProps = typeof ResetPasswordPagePropsSchema.Type;

export const ResetPasswordPageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  error: Schema.String,
  linkDead: Schema.Boolean,
  password: Schema.Redacted(Schema.String),
  showPassword: Schema.Boolean,
});

export type ResetPasswordPageModel = typeof ResetPasswordPageModelSchema.Type;

export const ResetPasswordEventsSchema = UiSchema.TaggedEnum({
  PasswordReset: {},
  RequestedForgotPassword: {},
  RequestedSignIn: {},
});

export type ResetPasswordPageEvent = typeof ResetPasswordEventsSchema.Type;

export const ResetPasswordMessageSchema = UiSchema.TaggedEnum({
  ClickedForgot: {},
  ClickedSignIn: {},
  ClickedSubmit: {},
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  ResetFailed: { reason: AuthFailureReasonSchema },
  ResetSucceeded: {},
  TogglePasswordVisibility: {},
});

export type ResetPasswordPageMessage = typeof ResetPasswordMessageSchema.Type;

export const ResetPasswordPageNoDeps = Html.component({
  events: ResetPasswordEventsSchema,
  message: ResetPasswordMessageSchema,
  model: ResetPasswordPageModelSchema,
  name: "ResetPasswordPage",
  props: ResetPasswordPagePropsSchema,
}).make({
  init: () => ({
    busy: false,
    error: "",
    linkDead: false,
    password: Redacted.make(""),
    showPassword: false,
  }),
  update: {
    ClickedForgot: ($) =>
      $.emit(ResetPasswordEventsSchema.RequestedForgotPassword()),
    ClickedSignIn: ($) => $.emit(ResetPasswordEventsSchema.RequestedSignIn()),
    ClickedSubmit: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const { token } = $.props;

      if (token === null || token === "") {
        return $.evolve({ error: "", linkDead: true });
      }

      if (Redacted.value($.model.password).length < MIN_PASSWORD_LENGTH) {
        return $.evolve({
          busy: false,
          error: PASSWORD_TOO_SHORT,
          linkDead: false,
        });
      }

      return $.evolve({ busy: true, error: "" }).run(
        ResetPassword.make({ newPassword: $.model.password, token }).pipe(
          Command.match({
            onFailure: ({ reason }) =>
              ResetPasswordMessageSchema.ResetFailed({ reason }),
            onSuccess: () => ResetPasswordMessageSchema.ResetSucceeded(),
          })
        )
      );
    },
    PasswordUpdated: ($, { value }) => $.evolve({ error: "", password: value }),
    ResetFailed: ($, { reason }) =>
      Predicate.isTagged("Rejected")(reason)
        ? $.evolve({ busy: false, error: "", linkDead: true })
        : $.evolve({
            busy: false,
            error: "Could not set the password. Try again.",
            linkDead: false,
          }),
    ResetSucceeded: ($) => $.emit(ResetPasswordEventsSchema.PasswordReset()),
    TogglePasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    const { token } = h.props;

    if (token === null || token === "" || model.linkDead) {
      return h.main
        .class(PAGE_CLASS)
        .children(
          AuthMark(h, "warn"),
          h.div
            .class("flex flex-col gap-5")
            .children(
              h.div
                .class("flex flex-col gap-2")
                .children(
                  PageTitle(h, "This link no longer works"),
                  h.p
                    .class("text-base text-muted-foreground")
                    .children(
                      token === null || token === ""
                        ? "This link is missing its reset token. We can send a new one."
                        : "It has expired or was already used. We can send a new one."
                    )
                ),
              h.button
                .attr("type", "button")
                .class(PRIMARY_BUTTON_CLASS)
                .on("click", ResetPasswordMessageSchema.ClickedForgot())
                .children("Send a new link"),
              h.button
                .attr("type", "button")
                .class(LINK_BUTTON_CLASS)
                .on("click", ResetPasswordMessageSchema.ClickedSignIn())
                .children("Back to sign in")
            )
        );
    }

    return h.main.class(PAGE_CLASS).children(
      AuthMark(h, "brand"),
      h.div.class("flex flex-col gap-5").children(
        h.div
          .class("flex flex-col gap-2")
          .children(
            PageTitle(h, "Choose a new password"),
            h.p
              .class("text-base text-muted-foreground")
              .children("You'll be signed out on your other devices.")
          ),
        h.form
          .class("flex flex-col gap-5")
          .on("submit", ResetPasswordMessageSchema.ClickedSubmit())
          .children(
            AuthPasswordField(h, {
              autocomplete: "new-password",
              error: model.error,
              id: "reset-password-input",
              label: "New password",
              name: "password",
              onInput: (value) =>
                ResetPasswordMessageSchema.PasswordUpdated({
                  value: Redacted.make(value),
                }),
              onToggleVisibility:
                ResetPasswordMessageSchema.TogglePasswordVisibility(),
              placeholder: "New password",
              showLengthHint: true,
              showPassword: model.showPassword,
              value: Redacted.value(model.password),
            }),
            h.button
              .id("submit-reset-btn")
              .attr("type", "submit")
              .attr("aria-busy", model.busy ? "true" : "false")
              .disabled(model.busy)
              .class(PRIMARY_BUTTON_CLASS)
              .children(model.busy ? "Saving…" : "Save password")
          )
      )
    );
  },
});

export const ResetPasswordPage = ResetPasswordPageNoDeps.pipe(
  Component.provide(ResetPassword.layer)
);
