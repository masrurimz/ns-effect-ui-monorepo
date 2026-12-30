import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { KeyRound } from "lucide";

import { Button } from "#ui/button";

import {
  AuthFailureReasonSchema,
  AuthStepTextField,
  RequestCode,
  codeRequestErrorText,
} from "../../../shared/auth/index.ts";
import { LucideIcon } from "../../../shared/ui/blocks/index.ts";

export const SignInEmailValidation = Validation.make({
  email: {
    required: "Enter your email.",
    rules: [[(value) => emailIsValid(value), "Enter a valid email address."]],
  },
});

const emailIsValid = (value: string) => {
  const email = Str.trim(value);

  return email !== "" && Str.includes(email, "@");
};

const emailFormFor = (email: string) => SignInEmailValidation.init({ email });

export const SignInEmailFormModelSchema = Schema.Struct({
  email: Schema.String,
  form: SignInEmailValidation.State,
  saving: Schema.Boolean,
});

export const SignInEmailFormEventsSchema = UiSchema.TaggedEnum({
  CodeRequested: {},
  EmailChanged: { value: Schema.String },
  RequestedSignUp: {},
  RequestedPasswordStep: {},
});

export const SignInEmailFormMessageSchema = UiSchema.TaggedEnum({
  ChangedEmail: { value: Schema.String },
  ClickedSignUp: {},
  ClickedUsePassword: {},
  CodeRequestFailed: { reason: AuthFailureReasonSchema },
  CodeRequested: {},
  SubmittedForm: {},
});

export const SignInEmailFormNoDeps = Html.component({
  events: SignInEmailFormEventsSchema,
  message: SignInEmailFormMessageSchema,
  model: SignInEmailFormModelSchema,
  name: "SignInEmailForm",
  props: Schema.Struct({
    email: Schema.String,
  }),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: ($) => ({
    email: $.props.email,
    form: emailFormFor($.props.email),
    saving: false,
  }),
  update: {
    ChangedEmail: ($, { value }) =>
      $.evolve({
        email: value,
        form: SignInEmailValidation.change($.model.form, "email", value),
      }).emit(SignInEmailFormEventsSchema.EmailChanged({ value })),
    ClickedSignUp: ($) => $.emit(SignInEmailFormEventsSchema.RequestedSignUp()),
    ClickedUsePassword: ($) =>
      $.emit(SignInEmailFormEventsSchema.RequestedPasswordStep()),
    CodeRequestFailed: ($, { reason }) =>
      $.evolve({
        saving: false,
        form: SignInEmailValidation.reject($.model.form, {
          email: [codeRequestErrorText(reason).text],
        }),
      }),
    CodeRequested: ($) => $.emit(SignInEmailFormEventsSchema.CodeRequested()),
    SubmittedForm: ($) => {
      const form = SignInEmailValidation.submit(
        SignInEmailValidation.reject($.model.form, { email: [] })
      );

      return Option.match(SignInEmailValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                RequestCode.make({ email: Str.trim(email) }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      SignInEmailFormMessageSchema.CodeRequestFailed({
                        reason: error.reason,
                      }),
                    onSuccess: () =>
                      SignInEmailFormMessageSchema.CodeRequested(),
                  })
                )
              ),
      });
    },
  },
  view(h, model) {
    const { fields } = SignInEmailValidation.validate(model.form);

    return h.div.children(
      Form(h, {
        onEmit: {
          Submitted: () => SignInEmailFormMessageSchema.SubmittedForm(),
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
                SignInEmailFormMessageSchema.ChangedEmail({ value }),
              placeholder: "you@example.com",
              value: fields.email.value,
            }),
            Button(h, {
              class: "w-full",
              loading: model.saving,
              props: { type: "submit" },
              size: "touch-lg",
            })
              .id("sign-in-continue-btn")
              .children(model.saving ? "Sending code…" : "Continue")
          ),
      }),
      h.div.class("flex justify-center").children(
        Button(h, {
          onPress: SignInEmailFormMessageSchema.ClickedUsePassword(),
          size: "touch-link",
          variant: "ghost",
        })
          .id("use-password-btn")
          .children(
            LucideIcon(h, { class: "size-4 shrink-0", icon: KeyRound }),
            "Use a password"
          )
      )
    );
  },
});

export const SignInEmailForm = SignInEmailFormNoDeps.pipe(
  Component.provide(RequestCode.layer)
);
