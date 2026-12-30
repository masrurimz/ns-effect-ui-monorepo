import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import { Button } from "#ui/button";

import {
  AuthFailureReasonSchema,
  AuthLayout,
  AuthPasswordField,
  AuthTextField,
  Authenticate,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
  authFailureMessage,
  authFailureTarget,
} from "../../../shared/auth/index.ts";

export const SignUpPagePropsSchema = Schema.Struct({});

const SignUpValidation = Validation.make({
  email: {
    required: "Enter your email.",
    rules: [[(value) => emailIsValid(value), "Enter a valid email address."]],
  },
  name: { required: "Enter your name." },
  password: {
    value: Schema.Redacted(Schema.String),
    required: "Choose a password",
    rules: [
      [
        (password) => Redacted.value(password).length >= MIN_PASSWORD_LENGTH,
        PASSWORD_TOO_SHORT,
      ],
    ],
  },
});

const emailIsValid = (value: string) => {
  const email = Str.trim(value);

  return email !== "" && Str.includes(email, "@");
};

const blankForm = SignUpValidation.init({
  email: "",
  name: "",
  password: Redacted.make(""),
});

export const SignUpPageModelSchema = Schema.Struct({
  form: SignUpValidation.State,
  saving: Schema.Boolean,
  showPassword: Schema.Boolean,
});

export const SignUpPageEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedSignIn: {},
});

export const SignUpPageMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ChangedField: {
    name: Schema.Literals(["email", "name"]),
    value: Schema.String,
  },
  ChangedPassword: { value: Schema.Redacted(Schema.String) },
  ClickedSignIn: {},
  SubmittedForm: {},
  ToggledPasswordVisibility: {},
});

export const SignUpPageNoDeps = Html.component({
  events: SignUpPageEventsSchema,
  message: SignUpPageMessageSchema,
  model: SignUpPageModelSchema,
  name: "SignUpPage",
  props: SignUpPagePropsSchema,
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({ form: blankForm, saving: false, showPassword: false }),
  update: {
    Authenticated: ($) => $.emit(SignUpPageEventsSchema.Authenticated()),
    AuthenticationFailed: ($, { reason }) =>
      $.evolve({
        saving: false,
        form: SignUpValidation.reject($.model.form, {
          [authFailureTarget(reason)]: [authFailureMessage(reason)],
        }),
      }),
    ChangedField: ($, { name, value }) =>
      $.evolve({ form: SignUpValidation.change($.model.form, name, value) }),
    ChangedPassword: ($, { value }) =>
      $.evolve({
        form: SignUpValidation.change($.model.form, "password", value),
      }),
    ClickedSignIn: ($) => $.emit(SignUpPageEventsSchema.RequestedSignIn()),
    SubmittedForm: ($) => {
      const form = SignUpValidation.submit(
        SignUpValidation.reject($.model.form, {
          email: [],
          name: [],
          password: [],
        })
      );

      return Option.match(SignUpValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email, name, password }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                Authenticate.make({
                  email: Str.trim(email),
                  mode: "sign-up",
                  name: Str.trim(name),
                  password,
                }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      SignUpPageMessageSchema.AuthenticationFailed({
                        reason: error.reason,
                      }),
                    onSuccess: () => SignUpPageMessageSchema.Authenticated(),
                  })
                )
              ),
      });
    },
    ToggledPasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    const { fields } = SignUpValidation.validate(model.form);

    const progress =
      (Str.trim(fields.name.value) === "" ? 0 : 2) +
      (emailIsValid(fields.email.value) ? 2 : 0) +
      (Redacted.value(fields.password.value).length >= MIN_PASSWORD_LENGTH
        ? 2
        : 0);

    return AuthLayout(h, {
      detail: null,
      progress,
      title: "Create your account",
      children: [
        Form(h, {
          onEmit: { Submitted: () => SignUpPageMessageSchema.SubmittedForm() },
          view: (form) =>
            form.root(h.form.class("flex flex-col gap-5")).children(
              AuthTextField(h, {
                autocomplete: "name",
                field: fields.name,
                id: "name-input",
                inputType: "text",
                label: "Name",
                name: "name",
                onInput: (value) =>
                  SignUpPageMessageSchema.ChangedField({
                    name: "name",
                    value,
                  }),
                placeholder: "Your name",
                value: fields.name.value,
              }),
              AuthTextField(h, {
                autocomplete: "email",
                field: fields.email,
                id: "email-input",
                inputType: "email",
                label: "Email",
                name: "email",
                onInput: (value) =>
                  SignUpPageMessageSchema.ChangedField({
                    name: "email",
                    value,
                  }),
                placeholder: "you@example.com",
                value: fields.email.value,
              }),
              AuthPasswordField(h, {
                autocomplete: "new-password",
                field: fields.password,
                id: "password-input",
                label: "Password",
                name: "password",
                onInput: (value) =>
                  SignUpPageMessageSchema.ChangedPassword({
                    value: Redacted.make(value),
                  }),
                onToggleVisibility:
                  SignUpPageMessageSchema.ToggledPasswordVisibility(),
                placeholder: "Choose a password",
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
                .id("submit-auth-btn")
                .children(model.saving ? "Creating account…" : "Create account")
            ),
        }),
        h.p.class("text-center text-sm text-muted-foreground").children(
          "Have an account? ",
          Button(h, {
            onPress: SignUpPageMessageSchema.ClickedSignIn(),
            size: "touch-link",
            variant: "link",
          }).children("Sign in")
        ),
      ],
    });
  },
});
