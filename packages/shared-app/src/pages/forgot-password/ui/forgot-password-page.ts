import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Command, Subscription, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";

import { Button } from "#ui/button";

import { RequestPasswordReset } from "../../../shared/api/index.ts";
import {
  AuthLayout,
  AuthTextField,
  emailLooksValid,
} from "../../../shared/auth/index.ts";

const RESEND_SECONDS = 60;

const ForgotPasswordValidation = Validation.make({
  email: {
    required: "Enter your email.",
    rules: [
      [(value) => emailLooksValid(value), "Enter a valid email address."],
    ],
  },
});

const blankForm = ForgotPasswordValidation.init({ email: "" });

export const ForgotPasswordPageModelSchema = Schema.Struct({
  email: Schema.String,
  form: ForgotPasswordValidation.State,
  resendIn: Schema.Finite,
  saving: Schema.Boolean,
  sendError: Schema.String,
  sent: Schema.Boolean,
});

export const ForgotPasswordEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export const ForgotPasswordMessageSchema = UiSchema.TaggedEnum({
  ChangedEmail: { value: Schema.String },
  ClickedDifferentEmail: {},
  ClickedResend: {},
  ClickedSignIn: {},
  RequestFailed: {},
  RequestSucceeded: {},
  ResendTicked: {},
  SubmittedForm: {},
});

const formatRemaining = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${Str.padStart(String(seconds % 60), 2, "0")}`;

export const ForgotPasswordPageNoDeps = Html.component({
  events: ForgotPasswordEventsSchema,
  message: ForgotPasswordMessageSchema,
  model: ForgotPasswordPageModelSchema,
  name: "ForgotPasswordPage",
  props: Schema.Struct({}),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({
    email: "",
    form: blankForm,
    resendIn: 0,
    saving: false,
    sendError: "",
    sent: false,
  }),
  subscriptions: ({ model }) => [
    model.resendIn > 0
      ? Subscription.make(
          "forgot-password/resend-timer",
          Stream.tick("1 second").pipe(
            Stream.drop(1),
            Stream.map(() => ForgotPasswordMessageSchema.ResendTicked())
          )
        )
      : null,
  ],
  update: {
    ChangedEmail: ($, { value }) =>
      $.evolve({
        email: value,
        form: ForgotPasswordValidation.change($.model.form, "email", value),
      }),
    ClickedDifferentEmail: ($) =>
      $.evolve({
        form: blankForm,
        resendIn: 0,
        saving: false,
        sendError: "",
        sent: false,
      }),
    ClickedResend: ($) => {
      if ($.model.saving || $.model.resendIn > 0) {
        return $.model;
      }

      return $.evolve({ saving: true, sendError: "" }).run(
        RequestPasswordReset.make({ email: Str.trim($.model.email) }).pipe(
          Command.match({
            onFailure: () => ForgotPasswordMessageSchema.RequestFailed(),
            onSuccess: () => ForgotPasswordMessageSchema.RequestSucceeded(),
          })
        )
      );
    },
    ClickedSignIn: ($) => $.emit(ForgotPasswordEventsSchema.RequestedSignIn()),
    RequestFailed: ($) =>
      $.model.sent
        ? $.evolve({
            saving: false,
            sendError: "Could not send the link. Try again.",
          })
        : $.evolve({
            saving: false,
            form: ForgotPasswordValidation.reject($.model.form, {
              email: ["Could not send the link. Try again."],
            }),
          }),
    RequestSucceeded: ($) =>
      $.evolve({ resendIn: RESEND_SECONDS, saving: false, sent: true }),
    ResendTicked: ($) =>
      $.model.resendIn > 0
        ? $.evolve({ resendIn: $.model.resendIn - 1 })
        : $.model,
    SubmittedForm: ($) => {
      const form = ForgotPasswordValidation.submit(
        ForgotPasswordValidation.reject($.model.form, { email: [] })
      );

      return Option.match(ForgotPasswordValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email }) =>
          $.model.saving
            ? $.model
            : $.evolve({ form, saving: true }).run(
                RequestPasswordReset.make({ email: Str.trim(email) }).pipe(
                  Command.match({
                    onFailure: () =>
                      ForgotPasswordMessageSchema.RequestFailed(),
                    onSuccess: () =>
                      ForgotPasswordMessageSchema.RequestSucceeded(),
                  })
                )
              ),
      });
    },
  },
  view(h, model) {
    const { fields } = ForgotPasswordValidation.validate(model.form);

    if (model.sent) {
      return AuthLayout(h, {
        detail: `If ${model.email} has an account, a reset link is on its way.`,
        progress: 6,
        title: "Check your email",
        children: [
          model.sendError === ""
            ? null
            : h.p
                .attr("role", "alert")
                .class("flex gap-1.5 text-sm text-destructive")
                .children(model.sendError),
          Button(h, {
            class: "w-full",
            loading: model.saving,
            onPress: ForgotPasswordMessageSchema.ClickedResend(),
            props: { disabled: model.saving || model.resendIn > 0 },
            size: "touch",
            variant: "secondary",
          })
            .id("resend-forgot-btn")
            .children(
              model.resendIn > 0
                ? `Send again in ${formatRemaining(model.resendIn)}`
                : "Send again"
            ),
          Button(h, {
            onPress: ForgotPasswordMessageSchema.ClickedDifferentEmail(),
            size: "touch-link",
            variant: "link",
          }).children("Use a different email"),
          Button(h, {
            onPress: ForgotPasswordMessageSchema.ClickedSignIn(),
            size: "touch-link",
            variant: "link",
          }).children("Back to sign in"),
        ],
      });
    }

    return AuthLayout(h, {
      detail: "Enter your email and we'll send you a link.",
      progress: emailLooksValid(model.email) ? 3 : 0,
      title: "Reset your password",
      children: [
        Form(h, {
          onEmit: {
            Submitted: () => ForgotPasswordMessageSchema.SubmittedForm(),
          },
          view: (form) =>
            form.root(h.form.class("flex flex-col gap-5")).children(
              AuthTextField(h, {
                autocomplete: "email",
                field: fields.email,
                id: "forgot-email-input",
                inputType: "email",
                label: "Email",
                name: "email",
                onInput: (value) =>
                  ForgotPasswordMessageSchema.ChangedEmail({ value }),
                placeholder: "you@example.com",
                value: fields.email.value,
              }),
              Button(h, {
                class: "w-full",
                loading: model.saving,
                props: { type: "submit" },
                size: "touch-lg",
              })
                .id("submit-forgot-btn")
                .children(model.saving ? "Sending…" : "Send link")
            ),
        }),
        Button(h, {
          onPress: ForgotPasswordMessageSchema.ClickedSignIn(),
          size: "touch-link",
          variant: "link",
        }).children("Back to sign in"),
      ],
    });
  },
});
