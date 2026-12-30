import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import {
  AuthCodeForm,
  AuthLayout,
  CurrentUserQuery,
} from "../../../shared/auth/index.ts";
import { SignInNameForm } from "./sign-in-name-form.ts";
import { SignInPasswordForm } from "./sign-in-password-form.ts";
import { SignInEmailForm } from "./sign-in-steps.ts";

export const SignInPagePropsSchema = Schema.Struct({});

export const SignInPageModelSchema = Schema.Struct({
  email: Schema.String,
  passwordRemoved: Schema.Boolean,
  step: Schema.Literals(["code", "email", "name", "notice", "password"]),
});

export type SignInStep = typeof SignInPageModelSchema.Type.step;

const stepTitles: Record<SignInStep, string> = {
  code: "Check your email",
  email: "What is your email?",
  name: "What should we call you?",
  notice: "Your old password no longer works",
  password: "Welcome back",
};

export const SignInPageEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedForgotPassword: {},
  RequestedSignUp: {},
});

export const SignInPageMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  EmailFormCodeRequested: {},
  EmailFormEmailChanged: { value: Schema.String },
  EmailFormRequestedPasswordStep: {},
  EmailFormRequestedSignUp: {},
  CodeFormChangedEmail: {},
  CodeFormRequestedPasswordStep: {},
  CodeFormVerified: {
    needsName: Schema.Boolean,
    passwordRemoved: Schema.Boolean,
  },
  NameFormSaved: {},
  PasswordFormAuthenticated: {},
  PasswordFormRequestedForgotPassword: {},
  ClickedNoticeContinue: {},
});

export const SignInPageNoDeps = Html.component({
  events: SignInPageEventsSchema,
  message: SignInPageMessageSchema,
  model: SignInPageModelSchema,
  name: "SignInPage",
  props: SignInPagePropsSchema,
  queries: {
    currentUser: {
      args: () => ({}),
      query: CurrentUserQuery,
    },
  },
}).make({
  init: () => ({
    email: "",
    passwordRemoved: false,
    step: "email" as const,
  }),
  update: {
    Authenticated: ($) => $.emit(SignInPageEventsSchema.Authenticated()),
    ClickedNoticeContinue: ($) =>
      $.emit(SignInPageEventsSchema.Authenticated()),
    CodeFormChangedEmail: ($) => $.evolve({ step: "email" as const }),
    CodeFormRequestedPasswordStep: ($) =>
      $.evolve({ step: "password" as const }),
    CodeFormVerified: ($, { needsName, passwordRemoved }) => {
      if (needsName) {
        return $.evolve({
          passwordRemoved,
          step: "name" as const,
        });
      }

      if (passwordRemoved) {
        return $.evolve({
          passwordRemoved,
          step: "notice" as const,
        });
      }

      return $.emit(SignInPageEventsSchema.Authenticated());
    },
    EmailFormCodeRequested: ($) => $.evolve({ step: "code" as const }),
    EmailFormEmailChanged: ($, { value }) => $.evolve({ email: value }),
    EmailFormRequestedPasswordStep: ($) =>
      $.evolve({ step: "password" as const }),
    EmailFormRequestedSignUp: ($) =>
      $.emit(SignInPageEventsSchema.RequestedSignUp()),
    NameFormSaved: ($) =>
      $.model.passwordRemoved
        ? $.evolve({ step: "notice" as const })
        : $.emit(SignInPageEventsSchema.Authenticated()),
    PasswordFormAuthenticated: ($) =>
      $.emit(SignInPageEventsSchema.Authenticated()),
    PasswordFormRequestedForgotPassword: ($) =>
      $.emit(SignInPageEventsSchema.RequestedForgotPassword()),
  },
  view(h, model) {
    const currentUser = Option.getOrNull(
      AsyncResult.value(h.queries.currentUser)
    );

    const step: SignInStep =
      currentUser !== null && Str.trim(currentUser.name) === ""
        ? "name"
        : model.step;

    const announce = h.p
      .attr("aria-live", "polite")
      .class("sr-only")
      .children(stepTitles[step]);

    if (step === "email") {
      return AuthLayout(h, {
        detail: "We sign you in, or set you up if you are new.",
        progress: 0,
        title: stepTitles.email,
        children: [
          announce,
          SignInEmailForm(h, {
            props: { email: model.email },
            onEmit: {
              CodeRequested: () =>
                SignInPageMessageSchema.EmailFormCodeRequested(),
              EmailChanged: ({ value }) =>
                SignInPageMessageSchema.EmailFormEmailChanged({ value }),
              RequestedPasswordStep: () =>
                SignInPageMessageSchema.EmailFormRequestedPasswordStep(),
              RequestedSignUp: () =>
                SignInPageMessageSchema.EmailFormRequestedSignUp(),
            },
          }),
        ],
      });
    }

    if (step === "code") {
      return AuthLayout(h, {
        detail: "Type the 6-digit code we sent to",
        progress: 0,
        title: stepTitles.code,
        children: [
          announce,
          AuthCodeForm(h, {
            props: {
              codeId: "code-input",
              email: model.email,
              resendId: "resend-code-btn",
              showChangeEmail: true,
              usePasswordId: "use-password-from-code-btn",
            },
            onEmit: {
              ChangeEmail: () => SignInPageMessageSchema.CodeFormChangedEmail(),
              CodeVerified: ({ needsName, passwordRemoved }) =>
                SignInPageMessageSchema.CodeFormVerified({
                  needsName,
                  passwordRemoved,
                }),
              RequestedPasswordStep: () =>
                SignInPageMessageSchema.CodeFormRequestedPasswordStep(),
            },
          }),
        ],
      });
    }

    if (step === "notice") {
      return AuthLayout(h, {
        detail:
          "You signed in with an email code, so we removed the old password. Set a new one any time with Forgot password.",
        progress: 6,
        title: stepTitles.notice,
        children: [
          announce,
          Button(h, {
            class: "w-full",
            onPress: SignInPageMessageSchema.ClickedNoticeContinue(),
            size: "touch-lg",
          })
            .id("password-removed-continue-btn")
            .children("Continue"),
        ],
      });
    }

    if (step === "name") {
      return AuthLayout(h, {
        detail: "Your team sees this on tasks and in Members.",
        progress: 6,
        title: stepTitles.name,
        children: [
          announce,
          SignInNameForm(h, {
            onEmit: {
              NameSaved: () => SignInPageMessageSchema.NameFormSaved(),
            },
          }),
        ],
      });
    }

    return AuthLayout(h, {
      detail: null,
      progress: 0,
      title: stepTitles.password,
      children: [
        announce,
        SignInPasswordForm(h, {
          props: { email: model.email },
          onEmit: {
            Authenticated: () =>
              SignInPageMessageSchema.PasswordFormAuthenticated(),
            RequestedForgotPassword: () =>
              SignInPageMessageSchema.PasswordFormRequestedForgotPassword(),
          },
        }),
        h.p.class("text-center text-sm text-muted-foreground").children(
          "New here? ",
          Button(h, {
            onPress: SignInPageMessageSchema.EmailFormRequestedSignUp(),
            size: "touch-link",
            variant: "link",
          }).children("Create an account")
        ),
        h.div.class("flex justify-center").children(
          Button(h, {
            onPress: SignInPageMessageSchema.CodeFormChangedEmail(),
            size: "touch-link",
            variant: "link",
          })
            .id("use-code-btn")
            .children("Use an email code")
        ),
      ],
    });
  },
});
