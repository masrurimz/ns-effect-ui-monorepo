import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Command, Component, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  AuthFieldError,
  AuthMark,
  AuthTextField,
} from "../../../shared/auth/index.ts";
import {
  BackButton,
  LINK_BUTTON_CLASS,
  PAGE_CLASS,
  PageTitle,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "../../../shared/ui/index.ts";
import { RequestPasswordReset } from "./request-password-reset.ts";

const RESEND_SECONDS = 60;

export const ForgotPasswordPageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  email: Schema.String,
  emailError: Schema.String,
  resendIn: Schema.Finite,
  sent: Schema.Boolean,
  sendError: Schema.String,
});

export type ForgotPasswordPageModel = typeof ForgotPasswordPageModelSchema.Type;

export const ForgotPasswordEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export type ForgotPasswordPageEvent = typeof ForgotPasswordEventsSchema.Type;

export const ForgotPasswordMessageSchema = UiSchema.TaggedEnum({
  ClickedDifferentEmail: {},
  ClickedResend: {},
  ClickedSignIn: {},
  ClickedSubmit: {},
  EmailUpdated: { value: Schema.String },
  RequestFailed: {},
  RequestSucceeded: {},
  ResendTicked: {},
});

export type ForgotPasswordPageMessage = typeof ForgotPasswordMessageSchema.Type;

const formatRemaining = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${Str.padStart(String(seconds % 60), 2, "0")}`;

export const ForgotPasswordPageNoDeps = Html.component({
  events: ForgotPasswordEventsSchema,
  message: ForgotPasswordMessageSchema,
  model: ForgotPasswordPageModelSchema,
  name: "ForgotPasswordPage",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    busy: false,
    email: "",
    emailError: "",
    resendIn: 0,
    sent: false,
    sendError: "",
  }),
  subscriptions: () => [
    Subscription.make(
      "forgot-password/resend-timer",
      Stream.tick("1 second").pipe(
        Stream.map(() => ForgotPasswordMessageSchema.ResendTicked())
      )
    ),
  ],
  update: {
    ClickedDifferentEmail: ($) =>
      $.evolve({ resendIn: 0, sent: false, sendError: "" }),
    ClickedResend: ($) => {
      if ($.model.busy || $.model.resendIn > 0) {
        return $.model;
      }

      return $.evolve({ busy: true, sendError: "" }).run(
        RequestPasswordReset.make({ email: Str.trim($.model.email) }).pipe(
          Command.match({
            onFailure: () => ForgotPasswordMessageSchema.RequestFailed(),
            onSuccess: () => ForgotPasswordMessageSchema.RequestSucceeded(),
          })
        )
      );
    },
    ClickedSignIn: ($) => $.emit(ForgotPasswordEventsSchema.RequestedSignIn()),
    ClickedSubmit: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      if (Str.trim($.model.email) === "") {
        return $.evolve({ emailError: "Enter your email." });
      }

      return $.evolve({ busy: true, emailError: "" }).run(
        RequestPasswordReset.make({ email: Str.trim($.model.email) }).pipe(
          Command.match({
            onFailure: () => ForgotPasswordMessageSchema.RequestFailed(),
            onSuccess: () => ForgotPasswordMessageSchema.RequestSucceeded(),
          })
        )
      );
    },
    EmailUpdated: ($, { value }) => $.evolve({ email: value, emailError: "" }),
    RequestFailed: ($) =>
      $.model.sent
        ? $.evolve({
            busy: false,
            sendError: "Could not send the link. Try again.",
          })
        : $.evolve({
            busy: false,
            emailError: "Could not send the link. Try again.",
          }),
    RequestSucceeded: ($) =>
      $.evolve({ busy: false, resendIn: RESEND_SECONDS, sent: true }),
    ResendTicked: ($) =>
      $.model.resendIn > 0
        ? $.evolve({ resendIn: $.model.resendIn - 1 })
        : $.model,
  },
  view(h, model) {
    if (model.sent) {
      return h.main.class(PAGE_CLASS).children(
        AuthMark(h, "mail"),
        h.div.class("flex flex-col gap-5").children(
          h.div
            .class("flex flex-col gap-2")
            .children(
              PageTitle(h, "Check your email"),
              h.p
                .class("text-base text-muted-foreground")
                .children(
                  "If ",
                  h.b
                    .class("font-semibold text-foreground")
                    .children(model.email),
                  " has an account, a reset link is on its way."
                )
            ),
          model.sendError === ""
            ? null
            : AuthFieldError(h, "forgot-send-error", model.sendError),
          h.button
            .id("resend-forgot-btn")
            .attr("type", "button")
            .attr("aria-busy", model.busy ? "true" : "false")
            .disabled(model.busy || model.resendIn > 0)
            .class(`${SECONDARY_BUTTON_CLASS} w-full`)
            .on("click", ForgotPasswordMessageSchema.ClickedResend())
            .children(
              model.resendIn > 0
                ? `Send again in ${formatRemaining(model.resendIn)}`
                : "Send again"
            ),
          h.button
            .attr("type", "button")
            .class(LINK_BUTTON_CLASS)
            .on("click", ForgotPasswordMessageSchema.ClickedDifferentEmail())
            .children("Use a different email"),
          h.button
            .attr("type", "button")
            .class(LINK_BUTTON_CLASS)
            .on("click", ForgotPasswordMessageSchema.ClickedSignIn())
            .children("Back to sign in")
        )
      );
    }

    return h.main.class(PAGE_CLASS).children(
      BackButton(h, {
        label: "Back to sign in",
        onClick: ForgotPasswordMessageSchema.ClickedSignIn(),
      }),
      h.div.class("flex flex-col gap-5").children(
        h.div
          .class("flex flex-col gap-2")
          .children(
            PageTitle(h, "Reset your password"),
            h.p
              .class("text-base text-muted-foreground")
              .children("Enter your email and we'll send you a link.")
          ),
        h.form
          .class("flex flex-col gap-5")
          .on("submit", ForgotPasswordMessageSchema.ClickedSubmit())
          .children(
            AuthTextField(h, {
              autocomplete: "email",
              error: model.emailError,
              id: "forgot-email-input",
              inputType: "email",
              label: "Email",
              name: "email",
              onInput: (value) =>
                ForgotPasswordMessageSchema.EmailUpdated({ value }),
              placeholder: "you@example.com",
              value: model.email,
            }),
            h.button
              .id("submit-forgot-btn")
              .attr("type", "submit")
              .attr("aria-busy", model.busy ? "true" : "false")
              .disabled(model.busy)
              .class(PRIMARY_BUTTON_CLASS)
              .children(model.busy ? "Sending…" : "Send link")
          )
      )
    );
  },
});

export const ForgotPasswordPage = ForgotPasswordPageNoDeps.pipe(
  Component.provide(RequestPasswordReset.layer)
);
