import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import { Button } from "#ui/button";

import {
  AuthFailureReasonSchema,
  AuthLayout,
  AuthPasswordField,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
} from "../../../shared/auth/index.ts";
import { ResetPassword } from "./reset-password.ts";

export const ResetPasswordPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

const ResetPasswordValidation = Validation.make({
  password: {
    value: Schema.Redacted(Schema.String),
    required: "Choose a new password",
    rules: [
      [
        (password) => Redacted.value(password).length >= MIN_PASSWORD_LENGTH,
        PASSWORD_TOO_SHORT,
      ],
    ],
  },
});

const blankResetPasswordForm = ResetPasswordValidation.init({
  password: Redacted.make(""),
});

export const ResetPasswordPageModelSchema = Schema.Struct({
  form: ResetPasswordValidation.State,
  linkDead: Schema.Boolean,
  saving: Schema.Boolean,
  showPassword: Schema.Boolean,
});

export const ResetPasswordEventsSchema = UiSchema.TaggedEnum({
  PasswordReset: {},
  RequestedForgotPassword: {},
  RequestedSignIn: {},
});

export const ResetPasswordMessageSchema = UiSchema.TaggedEnum({
  ChangedPassword: { value: Schema.Redacted(Schema.String) },
  ClickedForgot: {},
  ClickedSignIn: {},
  ResetFailed: { reason: AuthFailureReasonSchema },
  ResetSucceeded: {},
  SubmittedForm: {},
  ToggledPasswordVisibility: {},
});

export const ResetPasswordPageNoDeps = Html.component({
  events: ResetPasswordEventsSchema,
  message: ResetPasswordMessageSchema,
  model: ResetPasswordPageModelSchema,
  name: "ResetPasswordPage",
  props: ResetPasswordPagePropsSchema,
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({
    form: blankResetPasswordForm,
    linkDead: false,
    saving: false,
    showPassword: false,
  }),
  update: {
    ChangedPassword: ($, { value }) =>
      $.evolve({
        form: ResetPasswordValidation.change($.model.form, "password", value),
      }),
    ClickedForgot: ($) =>
      $.emit(ResetPasswordEventsSchema.RequestedForgotPassword()),
    ClickedSignIn: ($) => $.emit(ResetPasswordEventsSchema.RequestedSignIn()),
    ResetFailed: ($, { reason }) =>
      Predicate.isTagged("Rejected")(reason)
        ? $.evolve({ linkDead: true, saving: false })
        : $.evolve({
            form: ResetPasswordValidation.reject($.model.form, {
              password: ["Could not set the password. Try again."],
            }),
            saving: false,
          }),
    ResetSucceeded: ($) => $.emit(ResetPasswordEventsSchema.PasswordReset()),
    SubmittedForm: ($) => {
      const { token } = $.props;

      if (token === null || token === "") {
        return $.evolve({ linkDead: true });
      }

      const form = ResetPasswordValidation.submit(
        ResetPasswordValidation.reject($.model.form, { password: [] })
      );

      return Option.match(ResetPasswordValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ password }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                ResetPassword.make({
                  newPassword: password,
                  token,
                }).pipe(
                  Command.match({
                    onFailure: ({ reason }) =>
                      ResetPasswordMessageSchema.ResetFailed({ reason }),
                    onSuccess: () =>
                      ResetPasswordMessageSchema.ResetSucceeded(),
                  })
                )
              ),
      });
    },
    ToggledPasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    const { token } = h.props;

    const { fields } = ResetPasswordValidation.validate(model.form);

    if (token === null || token === "" || model.linkDead) {
      return AuthLayout(h, {
        detail:
          token === null || token === ""
            ? "This link is missing its reset token. We can send a new one."
            : "It has expired or was already used. We can send a new one.",
        progress: 0,
        title: "This link no longer works",
        children: [
          Button(h, {
            class: "w-full",
            onPress: ResetPasswordMessageSchema.ClickedForgot(),
            size: "touch-lg",
          }).children("Send a new link"),
          Button(h, {
            onPress: ResetPasswordMessageSchema.ClickedSignIn(),
            size: "touch-link",
            variant: "link",
          }).children("Back to sign in"),
        ],
      });
    }

    return AuthLayout(h, {
      detail: "You'll be signed out on your other devices.",
      progress:
        Redacted.value(fields.password.value).length >= MIN_PASSWORD_LENGTH
          ? 6
          : 0,
      title: "Choose a new password",
      children: [
        Form(h, {
          onEmit: {
            Submitted: () => ResetPasswordMessageSchema.SubmittedForm(),
          },
          view: (form) =>
            form.root(h.form.class("flex flex-col gap-5")).children(
              AuthPasswordField(h, {
                autocomplete: "new-password",
                field: fields.password,
                id: "reset-password-input",
                label: "New password",
                name: "password",
                onInput: (value) =>
                  ResetPasswordMessageSchema.ChangedPassword({
                    value: Redacted.make(value),
                  }),
                onToggleVisibility:
                  ResetPasswordMessageSchema.ToggledPasswordVisibility(),
                placeholder: "New password",
                showLengthHint: true,
                showPassword: model.showPassword,
                value: fields.password.value,
              }),
              Button(h, {
                class: "w-full",
                loading: model.saving,
                props: { type: "submit" },
                size: "touch-lg",
              })
                .id("submit-reset-btn")
                .children(model.saving ? "Saving…" : "Save password")
            ),
        }),
      ],
    });
  },
});
