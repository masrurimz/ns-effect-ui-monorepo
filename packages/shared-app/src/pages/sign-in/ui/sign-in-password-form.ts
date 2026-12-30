import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import { Button } from "#ui/button";

import {
  AuthFailureReasonSchema,
  AuthStepPasswordField,
  AuthStepTextField,
  Authenticate,
  authFailureMessage,
  authFailureTarget,
} from "../../../shared/auth/index.ts";

const SignInPasswordValidation = Validation.make({
  email: {
    required: "Enter your email.",
    rules: [[(value) => emailIsValid(value), "Enter a valid email address."]],
  },
  password: {
    value: Schema.Redacted(Schema.String),
    required: "Enter your password.",
  },
});

const emailIsValid = (value: string) => {
  const email = Str.trim(value);

  return email !== "" && Str.includes(email, "@");
};

const passwordFormFor = (email: string) =>
  SignInPasswordValidation.init({
    email,
    password: Redacted.make(""),
  });

export const SignInPasswordFormModelSchema = Schema.Struct({
  form: SignInPasswordValidation.State,
  saving: Schema.Boolean,
  showPassword: Schema.Boolean,
});

export const SignInPasswordFormEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedForgotPassword: {},
});

export const SignInPasswordFormMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ChangedField: {
    name: Schema.Literals(["email", "password"]),
    value: Schema.String,
  },
  ChangedPassword: { value: Schema.Redacted(Schema.String) },
  ClickedForgotPassword: {},
  SubmittedForm: {},
  ToggledPasswordVisibility: {},
});

export const SignInPasswordFormNoDeps = Html.component({
  events: SignInPasswordFormEventsSchema,
  message: SignInPasswordFormMessageSchema,
  model: SignInPasswordFormModelSchema,
  name: "SignInPasswordForm",
  props: Schema.Struct({
    email: Schema.String,
  }),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: ($) => ({
    form: passwordFormFor($.props.email),
    saving: false,
    showPassword: false,
  }),
  update: {
    Authenticated: ($) =>
      $.emit(SignInPasswordFormEventsSchema.Authenticated()),
    AuthenticationFailed: ($, { reason }) => {
      const target = authFailureTarget(reason);

      return $.evolve({
        saving: false,
        form: SignInPasswordValidation.reject($.model.form, {
          [target]: [authFailureMessage(reason)],
        }),
      });
    },
    ChangedField: ($, { name, value }) =>
      $.evolve({
        form: SignInPasswordValidation.change($.model.form, name, value),
      }),
    ChangedPassword: ($, { value }) =>
      $.evolve({
        form: SignInPasswordValidation.change($.model.form, "password", value),
      }),
    ClickedForgotPassword: ($) =>
      $.emit(SignInPasswordFormEventsSchema.RequestedForgotPassword()),
    SubmittedForm: ($) => {
      const form = SignInPasswordValidation.submit(
        SignInPasswordValidation.reject($.model.form, {
          email: [],
          password: [],
        })
      );

      return Option.match(SignInPasswordValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email, password }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                Authenticate.make({
                  email: Str.trim(email),
                  mode: "sign-in",
                  name: "",
                  password,
                }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      SignInPasswordFormMessageSchema.AuthenticationFailed({
                        reason: error.reason,
                      }),
                    onSuccess: () =>
                      SignInPasswordFormMessageSchema.Authenticated(),
                  })
                )
              ),
      });
    },
    ToggledPasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    const { fields } = SignInPasswordValidation.validate(model.form);

    return Form(h, {
      onEmit: {
        Submitted: () => SignInPasswordFormMessageSchema.SubmittedForm(),
      },
      view: (form) =>
        form.root(h.form.class("flex flex-col gap-5")).children(
          AuthStepTextField(h, {
            autocomplete: "email",
            field: fields.email,
            id: "email-input",
            inputType: "email",
            label: "Email",
            name: "email",
            onInput: (value) =>
              SignInPasswordFormMessageSchema.ChangedField({
                name: "email",
                value,
              }),
            placeholder: "you@example.com",
            value: fields.email.value,
          }),
          AuthStepPasswordField(h, {
            autocomplete: "current-password",
            field: fields.password,
            id: "password-input",
            label: "Password",
            labelAsideText: "Forgot password?",
            name: "password",
            onInput: (value) =>
              SignInPasswordFormMessageSchema.ChangedPassword({
                value: Redacted.make(value),
              }),
            onLabelAside:
              SignInPasswordFormMessageSchema.ClickedForgotPassword(),
            onToggleVisibility:
              SignInPasswordFormMessageSchema.ToggledPasswordVisibility(),
            placeholder: "Your password",
            showPassword: model.showPassword,
            value: fields.password.value,
          }),
          Button(h, {
            class: "w-full",
            loading: model.saving,
            props: { type: "submit" },
            size: "touch-lg",
          })
            .id("submit-auth-btn")
            .attr("aria-label", "Sign in")
            .children(model.saving ? "Signing in…" : "Sign in")
        ),
    });
  },
});

export const SignInPasswordForm = SignInPasswordFormNoDeps.pipe(
  Component.provide(Authenticate.layer)
);
