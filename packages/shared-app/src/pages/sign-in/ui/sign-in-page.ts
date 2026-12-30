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
  authFailureErrors,
  emailLooksValid,
} from "../../../shared/auth/index.ts";

export const SignInPagePropsSchema = Schema.Struct({});

export const SignInPageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  email: Schema.String,
  emailError: Schema.String,
  formError: Schema.String,
  password: Schema.Redacted(Schema.String),
  passwordError: Schema.String,
  showPassword: Schema.Boolean,
});

export const SignInPageEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedForgotPassword: {},
  RequestedSignUp: {},
});

export const SignInPageMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ClickedAuthenticate: {},
  ClickedForgotPassword: {},
  ClickedSignUp: {},
  EmailUpdated: { value: Schema.String },
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  TogglePasswordVisibility: {},
});

export const SignInPageNoDeps = Html.component({
  events: SignInPageEventsSchema,
  message: SignInPageMessageSchema,
  model: SignInPageModelSchema,
  name: "SignInPage",
  props: SignInPagePropsSchema,
}).make({
  init: () => ({
    busy: false,
    email: "",
    emailError: "",
    formError: "",
    password: Redacted.make(""),
    passwordError: "",
    showPassword: false,
  }),
  update: {
    Authenticated: ($) => $.emit(SignInPageEventsSchema.Authenticated()),
    AuthenticationFailed: ($, { reason }) => {
      const errors = authFailureErrors(reason);

      return $.evolve({ busy: false, ...errors });
    },
    ClickedAuthenticate: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const email = Str.trim($.model.email);

      const emailError = email === "" ? "Enter your email." : "";

      const passwordError =
        Redacted.value($.model.password) === "" ? "Enter your password." : "";

      if (emailError !== "" || passwordError !== "") {
        return $.evolve({ emailError, formError: "", passwordError });
      }

      return $.evolve({
        busy: true,
        emailError: "",
        formError: "",
        passwordError: "",
      }).run(
        Authenticate.make({
          email,
          mode: "sign-in",
          name: "",
          password: $.model.password,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              SignInPageMessageSchema.AuthenticationFailed({
                reason: error.reason,
              }),
            onSuccess: () => SignInPageMessageSchema.Authenticated(),
          })
        )
      );
    },
    ClickedForgotPassword: ($) =>
      $.emit(SignInPageEventsSchema.RequestedForgotPassword()),
    ClickedSignUp: ($) => $.emit(SignInPageEventsSchema.RequestedSignUp()),
    EmailUpdated: ($, { value }) => $.evolve({ email: value, emailError: "" }),
    PasswordUpdated: ($, { value }) =>
      $.evolve({ formError: "", password: value, passwordError: "" }),
    TogglePasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    return AuthLayout(h, {
      detail: null,
      progress:
        (emailLooksValid(model.email) ? 3 : 0) +
        (Redacted.value(model.password) === "" ? 0 : 3),
      title: "Sign in",
      children: [
        h.form
          .class("flex flex-col gap-5")
          .on("submit", SignInPageMessageSchema.ClickedAuthenticate())
          .children(
            AuthTextField(h, {
              autocomplete: "email",
              error: model.emailError,
              id: "email-input",
              inputType: "email",
              label: "Email",
              name: "email",
              onInput: (value) =>
                SignInPageMessageSchema.EmailUpdated({ value }),
              placeholder: "you@example.com",
              value: model.email,
            }),
            AuthPasswordField(h, {
              autocomplete: "current-password",
              error: model.passwordError,
              id: "password-input",
              label: "Password",
              labelAsideText: "Forgot password?",
              name: "password",
              onInput: (value) =>
                SignInPageMessageSchema.PasswordUpdated({
                  value: Redacted.make(value),
                }),
              onLabelAside: SignInPageMessageSchema.ClickedForgotPassword(),
              onToggleVisibility:
                SignInPageMessageSchema.TogglePasswordVisibility(),
              placeholder: "Your password",
              showLengthHint: false,
              showPassword: model.showPassword,
              value: Redacted.value(model.password),
            }),
            model.formError === ""
              ? null
              : AuthFieldError(h, {
                  id: "sign-in-form-error",
                  text: model.formError,
                }),
            Button(h, {
              class: "w-full",
              props: { disabled: model.busy, type: "submit" },
              size: "touch-lg",
            })
              .id("submit-auth-btn")
              .attr("aria-label", "Sign in")
              .attr("aria-busy", model.busy ? "true" : "false")
              .children(model.busy ? "Signing in…" : "Sign in")
          ),
        h.p.class("text-center text-sm text-muted-foreground").children(
          "New here? ",
          Button(h, {
            onPress: SignInPageMessageSchema.ClickedSignUp(),
            size: "touch-link",
            variant: "link",
          }).children("Create an account")
        ),
      ],
    });
  },
});
