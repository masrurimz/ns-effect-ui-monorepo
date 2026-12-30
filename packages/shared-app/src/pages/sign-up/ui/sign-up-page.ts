import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import {
  AuthFailureReasonSchema,
  AuthFieldError,
  AuthLayout,
  AuthPasswordField,
  AuthTextField,
  Authenticate,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
  authFailureErrors,
  emailLooksValid,
} from "../../../shared/auth/index.ts";

export const SignUpPagePropsSchema = Schema.Struct({});

export const SignUpPageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  email: Schema.String,
  emailError: Schema.String,
  formError: Schema.String,
  name: Schema.String,
  nameError: Schema.String,
  password: Schema.Redacted(Schema.String),
  passwordError: Schema.String,
  showPassword: Schema.Boolean,
});

export const SignUpPageEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedSignIn: {},
});

export const SignUpPageMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ClickedAuthenticate: {},
  ClickedSignIn: {},
  EmailUpdated: { value: Schema.String },
  NameUpdated: { value: Schema.String },
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  TogglePasswordVisibility: {},
});

export const SignUpPageNoDeps = Html.component({
  events: SignUpPageEventsSchema,
  message: SignUpPageMessageSchema,
  model: SignUpPageModelSchema,
  name: "SignUpPage",
  props: SignUpPagePropsSchema,
}).make({
  init: () => ({
    busy: false,
    email: "",
    emailError: "",
    formError: "",
    name: "",
    nameError: "",
    password: Redacted.make(""),
    passwordError: "",
    showPassword: false,
  }),
  update: {
    Authenticated: ($) => $.emit(SignUpPageEventsSchema.Authenticated()),
    AuthenticationFailed: ($, { reason }) => {
      const errors = authFailureErrors(reason);

      return $.evolve({ busy: false, ...errors });
    },
    ClickedAuthenticate: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const name = Str.trim($.model.name);

      const email = Str.trim($.model.email);

      const nameError = name === "" ? "Enter your name." : "";

      const emailError = email === "" ? "Enter your email." : "";

      const passwordError =
        Redacted.value($.model.password).length < MIN_PASSWORD_LENGTH
          ? PASSWORD_TOO_SHORT
          : "";

      if (nameError !== "" || emailError !== "" || passwordError !== "") {
        return $.evolve({
          emailError,
          formError: "",
          nameError,
          passwordError,
        });
      }

      return $.evolve({
        busy: true,
        emailError: "",
        formError: "",
        nameError: "",
        passwordError: "",
      }).run(
        Authenticate.make({
          email,
          mode: "sign-up",
          name,
          password: $.model.password,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              SignUpPageMessageSchema.AuthenticationFailed({
                reason: error.reason,
              }),
            onSuccess: () => SignUpPageMessageSchema.Authenticated(),
          })
        )
      );
    },
    ClickedSignIn: ($) => $.emit(SignUpPageEventsSchema.RequestedSignIn()),
    EmailUpdated: ($, { value }) => $.evolve({ email: value, emailError: "" }),
    NameUpdated: ($, { value }) => $.evolve({ name: value, nameError: "" }),
    PasswordUpdated: ($, { value }) =>
      $.evolve({ formError: "", password: value, passwordError: "" }),
    TogglePasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    return AuthLayout(h, {
      detail: null,
      progress:
        (Str.trim(model.name) === "" ? 0 : 2) +
        (emailLooksValid(model.email) ? 2 : 0) +
        (Redacted.value(model.password).length >= MIN_PASSWORD_LENGTH ? 2 : 0),
      title: "Create your account",
      children: [
        h.form
          .class("flex flex-col gap-5")
          .on("submit", SignUpPageMessageSchema.ClickedAuthenticate())
          .children(
            AuthTextField(h, {
              autocomplete: "name",
              error: model.nameError,
              id: "name-input",
              inputType: "text",
              label: "Name",
              name: "name",
              onInput: (value) =>
                SignUpPageMessageSchema.NameUpdated({ value }),
              placeholder: "Your name",
              value: model.name,
            }),
            AuthTextField(h, {
              autocomplete: "email",
              error: model.emailError,
              id: "email-input",
              inputType: "email",
              label: "Email",
              name: "email",
              onInput: (value) =>
                SignUpPageMessageSchema.EmailUpdated({ value }),
              placeholder: "you@example.com",
              value: model.email,
            }),
            AuthPasswordField(h, {
              autocomplete: "new-password",
              error: model.passwordError,
              id: "password-input",
              label: "Password",
              name: "password",
              onInput: (value) =>
                SignUpPageMessageSchema.PasswordUpdated({
                  value: Redacted.make(value),
                }),
              onToggleVisibility:
                SignUpPageMessageSchema.TogglePasswordVisibility(),
              placeholder: "Choose a password",
              showLengthHint: true,
              showPassword: model.showPassword,
              value: Redacted.value(model.password),
            }),
            model.formError === ""
              ? null
              : AuthFieldError(h, {
                  id: "sign-up-form-error",
                  text: model.formError,
                }),
            Button(h, {
              class: "w-full",
              props: { disabled: model.busy, type: "submit" },
              size: "touch-lg",
            })
              .id("submit-auth-btn")
              .attr("aria-busy", model.busy ? "true" : "false")
              .children(model.busy ? "Creating account…" : "Create account")
          ),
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
