import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import {
  Command,
  Component,
  Subscription,
  UiSchema,
  Validation,
} from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { KeyRound } from "lucide";

import { Button } from "#ui/button";

import { LucideIcon } from "../ui/blocks/lucide-icon.ts";
import { AuthFailureReasonSchema } from "./auth-failure.ts";
import {
  AuthAddressPill,
  AuthCodeField,
  codeRequestErrorText,
  codeVerifyErrorText,
  formatWait,
} from "./auth-step-ui.ts";
import { RequestCode } from "./request-code.ts";
import { SignInWithCode } from "./sign-in-with-code.ts";

export const AuthCodeValidation = Validation.make({
  code: {
    value: Schema.Redacted(Schema.String),
    required: "Enter the 6-digit code.",
    rules: [
      [(value) => Redacted.value(value).length >= 6, "Enter the 6-digit code."],
    ],
  },
});

const blankCodeForm = AuthCodeValidation.init({
  code: Redacted.make(""),
});

export const AuthCodeFormModelSchema = Schema.Struct({
  form: AuthCodeValidation.State,
  resendIn: Schema.Finite,
  saving: Schema.Boolean,
});

export const AuthCodeFormEventsSchema = UiSchema.TaggedEnum({
  ChangeEmail: {},
  CodeVerified: {
    needsName: Schema.Boolean,
    passwordRemoved: Schema.Boolean,
  },
  RequestedPasswordStep: {},
});

export const AuthCodeFormMessageSchema = UiSchema.TaggedEnum({
  ChangedCode: { value: Schema.Redacted(Schema.String) },
  ClickedChangeEmail: {},
  ClickedResendCode: {},
  ClickedUsePassword: {},
  CodeRequestFailed: { reason: AuthFailureReasonSchema },
  CodeRequested: {},
  CodeVerificationFailed: { reason: AuthFailureReasonSchema },
  CodeVerified: {
    needsName: Schema.Boolean,
    passwordRemoved: Schema.Boolean,
  },
  ResendTicked: {},
  SubmittedForm: {},
});

export const AuthCodeFormNoDeps = Html.component({
  events: AuthCodeFormEventsSchema,
  message: AuthCodeFormMessageSchema,
  model: AuthCodeFormModelSchema,
  name: "AuthCodeForm",
  props: Schema.Struct({
    codeId: Schema.String,
    email: Schema.String,
    resendId: Schema.String,
    showChangeEmail: Schema.Boolean,
    usePasswordId: Schema.String,
  }),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({
    form: blankCodeForm,
    resendIn: 30,
    saving: false,
  }),
  subscriptions: ({ model }) => [
    model.resendIn > 0
      ? Subscription.make(
          "auth-code/resend-timer",
          Stream.tick("1 second").pipe(
            Stream.drop(1),
            Stream.map(() => AuthCodeFormMessageSchema.ResendTicked())
          )
        )
      : null,
  ],
  update: {
    ChangedCode: ($, { value }) =>
      $.evolve({
        form: AuthCodeValidation.change($.model.form, "code", value),
      }),
    ClickedChangeEmail: ($) => $.emit(AuthCodeFormEventsSchema.ChangeEmail()),
    ClickedResendCode: ($) => {
      if ($.model.saving || $.model.resendIn > 0) {
        return $.model;
      }

      return $.evolve({ saving: true }).run(
        RequestCode.make({ email: Str.trim($.props.email) }).pipe(
          Command.match({
            onFailure: (error) =>
              AuthCodeFormMessageSchema.CodeRequestFailed({
                reason: error.reason,
              }),
            onSuccess: () => AuthCodeFormMessageSchema.CodeRequested(),
          })
        )
      );
    },
    ClickedUsePassword: ($) =>
      $.emit(AuthCodeFormEventsSchema.RequestedPasswordStep()),
    CodeRequestFailed: ($, { reason }) =>
      $.evolve({
        saving: false,
        form: AuthCodeValidation.reject($.model.form, {
          code: [codeRequestErrorText(reason).text],
        }),
      }),
    CodeRequested: ($) =>
      $.evolve({
        saving: false,
        form: AuthCodeValidation.reject($.model.form, { code: [] }),
        resendIn: 30,
      }),
    ResendTicked: ($) =>
      $.model.resendIn > 0
        ? $.evolve({ resendIn: $.model.resendIn - 1 })
        : $.model,
    CodeVerified: ($, { needsName, passwordRemoved }) =>
      $.emit(
        AuthCodeFormEventsSchema.CodeVerified({
          needsName,
          passwordRemoved,
        })
      ),
    CodeVerificationFailed: ($, { reason }) => {
      const failure = codeVerifyErrorText(reason);

      return failure.clearsCode
        ? $.evolve({
            saving: false,
            form: AuthCodeValidation.reject(
              AuthCodeValidation.init({ code: Redacted.make("") }),
              { code: [failure.text] }
            ),
          })
        : $.evolve({
            saving: false,
            form: AuthCodeValidation.reject($.model.form, {
              code: [failure.text],
            }),
          });
    },
    SubmittedForm: ($) => {
      const cleared =
        Redacted.value(
          AuthCodeValidation.validate($.model.form).fields.code.value
        ) === ""
          ? AuthCodeValidation.init({ code: Redacted.make("") })
          : $.model.form;

      const form = AuthCodeValidation.submit(cleared);

      return Option.match(AuthCodeValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ code }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                SignInWithCode.make({
                  code,
                  email: Str.trim($.props.email),
                }).pipe(
                  Command.match({
                    onFailure: (error) =>
                      AuthCodeFormMessageSchema.CodeVerificationFailed({
                        reason: error.reason,
                      }),
                    onSuccess: (result) =>
                      AuthCodeFormMessageSchema.CodeVerified({
                        needsName: result.needsName,
                        passwordRemoved: result.passwordRemoved,
                      }),
                  })
                )
              ),
      });
    },
  },
  view(h, model) {
    const { fields } = AuthCodeValidation.validate(model.form);

    return h.div.children(
      AuthAddressPill(h, {
        email: Str.trim(h.props.email),
        onChange: h.props.showChangeEmail
          ? AuthCodeFormMessageSchema.ClickedChangeEmail()
          : undefined,
      }),
      Form(h, {
        onEmit: {
          Submitted: () => AuthCodeFormMessageSchema.SubmittedForm(),
        },
        view: (form) =>
          form.root(h.form.class("flex flex-col gap-5")).children(
            AuthCodeField(h, {
              disabled: model.saving,
              field: fields.code,
              id: h.props.codeId,
              onCompleted: AuthCodeFormMessageSchema.SubmittedForm(),
              onUpdate: (value) =>
                AuthCodeFormMessageSchema.ChangedCode({ value }),
              value: fields.code.value,
            })
          ),
      }),
      h.p.class("text-sm text-muted-foreground").children(
        "Nothing yet? Check spam or ",
        Button(h, {
          onPress: AuthCodeFormMessageSchema.ClickedResendCode(),
          props: {
            disabled: model.saving || model.resendIn > 0,
            type: "button",
          },
          size: "touch-link",
          variant: "link",
        })
          .id(h.props.resendId)
          .children(
            model.resendIn > 0
              ? `send a new code in ${formatWait(model.resendIn)}`
              : "send a new code"
          ),
        "."
      ),
      h.div.class("flex justify-center").children(
        Button(h, {
          onPress: AuthCodeFormMessageSchema.ClickedUsePassword(),
          size: "touch-link",
          variant: "ghost",
        })
          .id(h.props.usePasswordId)
          .children(
            LucideIcon(h, { class: "size-4 shrink-0", icon: KeyRound }),
            "Use a password"
          )
      )
    );
  },
});

export const AuthCodeForm = AuthCodeFormNoDeps.pipe(
  Component.provide(RequestCode.layer),
  Component.provide(SignInWithCode.layer)
);
