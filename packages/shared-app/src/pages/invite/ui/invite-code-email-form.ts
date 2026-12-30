import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { KeyRound } from "lucide";

import { Button } from "#ui/button";

import {
  AuthAddressPill,
  AuthFailureReasonSchema,
  AuthFieldError,
  RequestCode,
  codeRequestErrorText,
} from "../../../shared/auth/index.ts";
import { LucideIcon } from "../../../shared/ui/blocks/index.ts";

export const InviteCodeEmailFormModelSchema = Schema.Struct({
  error: Schema.String,
  saving: Schema.Boolean,
});

export const InviteCodeEmailFormEventsSchema = UiSchema.TaggedEnum({
  CodeRequested: {},
  RequestedPasswordStep: {},
});

export const InviteCodeEmailFormMessageSchema = UiSchema.TaggedEnum({
  ClickedContinue: {},
  ClickedUsePassword: {},
  CodeRequestFailed: { reason: AuthFailureReasonSchema },
  CodeRequested: {},
});

export const InviteCodeEmailFormNoDeps = Html.component({
  events: InviteCodeEmailFormEventsSchema,
  message: InviteCodeEmailFormMessageSchema,
  model: InviteCodeEmailFormModelSchema,
  name: "InviteCodeEmailForm",
  props: Schema.Struct({
    email: Schema.String,
  }),
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({ error: "", saving: false }),
  update: {
    ClickedContinue: ($) => {
      if ($.model.saving) {
        return $.model;
      }

      return $.evolve({ error: "", saving: true }).run(
        RequestCode.make({ email: Str.trim($.props.email) }).pipe(
          Command.match({
            onFailure: (error) =>
              InviteCodeEmailFormMessageSchema.CodeRequestFailed({
                reason: error.reason,
              }),
            onSuccess: () => InviteCodeEmailFormMessageSchema.CodeRequested(),
          })
        )
      );
    },
    ClickedUsePassword: ($) =>
      $.emit(InviteCodeEmailFormEventsSchema.RequestedPasswordStep()),
    CodeRequestFailed: ($, { reason }) =>
      $.evolve({
        error: codeRequestErrorText(reason).text,
        saving: false,
      }),
    CodeRequested: ($) =>
      $.emit(InviteCodeEmailFormEventsSchema.CodeRequested()),
  },
  view(h, model) {
    return h.div.class("flex flex-col gap-5").children(
      AuthAddressPill(h, { email: h.props.email }),
      model.error === ""
        ? null
        : AuthFieldError(h, {
            id: "invite-form-error",
            text: model.error,
          }),
      Button(h, {
        class: "w-full",
        loading: model.saving,
        onPress: InviteCodeEmailFormMessageSchema.ClickedContinue(),
        size: "touch-lg",
      })
        .id("invite-continue-btn")
        .children(model.saving ? "Sending code…" : "Continue"),
      h.p
        .class("text-sm text-muted-foreground")
        .children("We send a 6-digit code to this address."),
      h.div.class("flex justify-center").children(
        Button(h, {
          onPress: InviteCodeEmailFormMessageSchema.ClickedUsePassword(),
          size: "touch-link",
          variant: "ghost",
        })
          .id("invite-use-password-btn")
          .children(
            LucideIcon(h, { class: "size-4 shrink-0", icon: KeyRound }),
            "Use a password"
          )
      )
    );
  },
});

export const InviteCodeEmailForm = InviteCodeEmailFormNoDeps.pipe(
  Component.provide(RequestCode.layer)
);
