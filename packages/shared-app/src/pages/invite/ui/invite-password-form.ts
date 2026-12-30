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
  AuthPasswordField,
  AuthStepTextField,
  Authenticate,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
  authFailureMessage,
  authFailureTarget,
} from "../../../shared/auth/index.ts";

const InvitePasswordValidation = Validation.make({
  email: {
    required: "Enter your email.",
    rules: [[(value) => emailIsValid(value), "Enter a valid email address."]],
  },
  name: {},
  password: {
    value: Schema.Redacted(Schema.String),
    required: "Enter your password.",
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

const invitePasswordFormFor = (email: string) =>
  InvitePasswordValidation.init({
    email,
    name: "",
    password: Redacted.make(""),
  });

const modeLabels = {
  "sign-in": {
    busy: "Signing in…",
    passwordAutocomplete: "current-password",
    passwordPlaceholder: "Your password",
    showLengthHint: false,
    submit: "Sign in and join",
    switchLabel: "Create an account to join",
    switchPrompt: "New here? ",
  },
  "sign-up": {
    busy: "Creating account…",
    passwordAutocomplete: "new-password",
    passwordPlaceholder: "Choose a password",
    showLengthHint: true,
    submit: "Create account and join",
    switchLabel: "Sign in to join",
    switchPrompt: "Have an account? ",
  },
} as const;

export const InvitePasswordFormModelSchema = Schema.Struct({
  form: InvitePasswordValidation.State,
  saving: Schema.Boolean,
  showPassword: Schema.Boolean,
});

export const InvitePasswordFormEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedModeSwitch: {},
  RequestedUseCode: {},
});

export const InvitePasswordFormMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ChangedField: {
    name: Schema.Literals(["email", "name"]),
    value: Schema.String,
  },
  ChangedPassword: { value: Schema.Redacted(Schema.String) },
  ClickedMode: {},
  ClickedUseCode: {},
  SubmittedForm: {},
  ToggledPasswordVisibility: {},
});

export const InvitePasswordFormNoDeps = Html.component({
  events: InvitePasswordFormEventsSchema,
  message: InvitePasswordFormMessageSchema,
  model: InvitePasswordFormModelSchema,
  name: "InvitePasswordForm",
  props: Schema.Struct({
    mode: Schema.Literals(["sign-in", "sign-up"]),
    previewEmail: Schema.String,
  }),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: ($) => ({
    form: invitePasswordFormFor($.props.previewEmail),
    saving: false,
    showPassword: false,
  }),
  update: {
    Authenticated: ($) =>
      $.emit(InvitePasswordFormEventsSchema.Authenticated()),
    AuthenticationFailed: ($, { reason }) => {
      const target = authFailureTarget(reason);

      return $.evolve({
        saving: false,
        form: InvitePasswordValidation.reject($.model.form, {
          [target]: [authFailureMessage(reason)],
        }),
      });
    },
    ChangedField: ($, { name, value }) =>
      $.evolve({
        form: InvitePasswordValidation.change($.model.form, name, value),
      }),
    ChangedPassword: ($, { value }) =>
      $.evolve({
        form: InvitePasswordValidation.change($.model.form, "password", value),
      }),
    ClickedMode: ($) =>
      $.emit(InvitePasswordFormEventsSchema.RequestedModeSwitch()),
    ClickedUseCode: ($) =>
      $.emit(InvitePasswordFormEventsSchema.RequestedUseCode()),
    SubmittedForm: ($) => {
      const cleared = InvitePasswordValidation.reject($.model.form, {
        email: [],
        name: [],
        password: [],
      });

      const form = InvitePasswordValidation.submit(cleared);

      const { mode } = $.props;

      const values = InvitePasswordValidation.validate(form).fields;

      if (mode === "sign-up" && Str.trim(values.name.value) === "") {
        return $.evolve({
          form: InvitePasswordValidation.reject(form, {
            name: ["Enter your name."],
          }),
        });
      }

      return Option.match(InvitePasswordValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email, name, password }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                Authenticate.make({
                  email:
                    mode === "sign-in"
                      ? Str.trim(email)
                      : Str.trim($.props.previewEmail),
                  mode,
                  name: mode === "sign-up" ? Str.trim(name) : "",
                  password,
                }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      InvitePasswordFormMessageSchema.AuthenticationFailed({
                        reason: error.reason,
                      }),
                    onSuccess: () =>
                      InvitePasswordFormMessageSchema.Authenticated(),
                  })
                )
              ),
      });
    },
    ToggledPasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    const mode = modeLabels[h.props.mode];

    const { fields } = InvitePasswordValidation.validate(model.form);

    return Form(h, {
      onEmit: {
        Submitted: () => InvitePasswordFormMessageSchema.SubmittedForm(),
      },
      view: (form) =>
        form.root(h.form.class("flex flex-col gap-5")).children(
          h.props.mode === "sign-up"
            ? AuthStepTextField(h, {
                autocomplete: "name",
                field: fields.name,
                id: "invite-name-input",
                inputType: "text",
                label: "Name",
                name: "name",
                onInput: (value) =>
                  InvitePasswordFormMessageSchema.ChangedField({
                    name: "name",
                    value,
                  }),
                placeholder: "Your name",
                value: fields.name.value,
              })
            : AuthStepTextField(h, {
                autocomplete: "email",
                field: fields.email,
                id: "invite-email-input",
                inputType: "email",
                label: "Email",
                name: "email",
                onInput: (value) =>
                  InvitePasswordFormMessageSchema.ChangedField({
                    name: "email",
                    value,
                  }),
                placeholder: "you@example.com",
                value: fields.email.value,
              }),
          AuthPasswordField(h, {
            autocomplete: mode.passwordAutocomplete,
            field: fields.password,
            id: "invite-password-input",
            label: "Password",
            name: "password",
            onInput: (value) =>
              InvitePasswordFormMessageSchema.ChangedPassword({
                value: Redacted.make(value),
              }),
            onToggleVisibility:
              InvitePasswordFormMessageSchema.ToggledPasswordVisibility(),
            placeholder: mode.passwordPlaceholder,
            showLengthHint: mode.showLengthHint,
            showPassword: model.showPassword,
            value: fields.password.value,
          }),
          Button(h, {
            class: "w-full",
            loading: model.saving,
            props: { type: "submit" },
            size: "touch-lg",
          })
            .id("invite-auth-btn")
            .children(model.saving ? mode.busy : mode.submit),
          h.p.class("text-center text-sm text-muted-foreground").children(
            mode.switchPrompt,
            Button(h, {
              onPress: InvitePasswordFormMessageSchema.ClickedMode(),
              size: "touch-link",
              variant: "link",
            })
              .id("invite-mode-btn")
              .children(mode.switchLabel)
          ),
          h.div.class("flex justify-center").children(
            Button(h, {
              onPress: InvitePasswordFormMessageSchema.ClickedUseCode(),
              size: "touch-link",
              variant: "link",
            })
              .id("invite-use-code-btn")
              .children("Use an email code")
          )
        ),
    });
  },
});

export const InvitePasswordForm = InvitePasswordFormNoDeps.pipe(
  Component.provide(Authenticate.layer)
);
