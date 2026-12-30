import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Command, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { KeyRound } from "lucide";

import { Button } from "#ui/button";

import {
  AuthAddressPill,
  AuthCodeField,
  FocusFirstFieldMount,
  AuthFailureReasonSchema,
  AuthFieldError,
  AuthLayout,
  AuthStepPasswordField,
  AuthStepTextField,
  Authenticate,
  CurrentUserQuery,
  RequestCode,
  SetName,
  SignInWithCode,
  authFailureErrors,
  codeRequestErrorText,
  codeVerifyErrorText,
  emailLooksValid,
  formatWait,
} from "../../../shared/auth/index.ts";
import { LucideIcon } from "../../../shared/ui/blocks/index.ts";

const RESEND_SECONDS = 30;

export const SignInPagePropsSchema = Schema.Struct({});

export const SignInPageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  code: Schema.Redacted(Schema.String),
  codeEpoch: Schema.Finite,
  codeError: Schema.String,
  email: Schema.String,
  emailError: Schema.String,
  formError: Schema.String,
  name: Schema.String,
  nameError: Schema.String,
  password: Schema.Redacted(Schema.String),
  passwordError: Schema.String,
  passwordRemoved: Schema.Boolean,
  resendIn: Schema.Finite,
  showPassword: Schema.Boolean,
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

const passwordStepSummary = (email: string, hasPassword: boolean) => {
  const address = Str.trim(email);

  return {
    detail: address === "" ? null : `Sign in with ${address}.`,
    progress: (emailLooksValid(email) ? 3 : 0) + (hasPassword ? 3 : 0),
  };
};

export const SignInPageEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  RequestedForgotPassword: {},
  RequestedSignUp: {},
});

export const SignInPageMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ClickedAuthenticate: {},
  ClickedChangeEmail: {},
  ClickedContinue: {},
  ClickedForgotPassword: {},
  ClickedNoticeContinue: {},
  ClickedResendCode: {},
  ClickedSignUp: {},
  ClickedSubmitCode: {},
  ClickedSubmitName: {},
  ClickedUseCode: {},
  ClickedUsePassword: {},
  CodeRequestFailed: { reason: AuthFailureReasonSchema },
  CodeRequested: {},
  CodeUpdated: { value: Schema.Redacted(Schema.String) },
  CodeVerificationFailed: { reason: AuthFailureReasonSchema },
  CodeVerified: {
    needsName: Schema.Boolean,
    passwordRemoved: Schema.Boolean,
  },
  EmailUpdated: { value: Schema.String },
  NameSaveFailed: { reason: AuthFailureReasonSchema },
  NameSaved: {},
  NameUpdated: { value: Schema.String },
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  ResendTicked: {},
  TogglePasswordVisibility: {},
});

export const SignInPageNoDeps = Html.component({
  events: SignInPageEventsSchema,
  message: SignInPageMessageSchema,
  model: SignInPageModelSchema,
  name: "SignInPage",
  props: SignInPagePropsSchema,
  queries: {
    currentUser: {
      args: () => ({ cycle: 0 }),
      query: CurrentUserQuery,
    },
  },
}).make({
  init: () => ({
    busy: false,
    code: Redacted.make(""),
    codeEpoch: 0,
    codeError: "",
    email: "",
    emailError: "",
    formError: "",
    name: "",
    nameError: "",
    password: Redacted.make(""),
    passwordError: "",
    passwordRemoved: false,
    resendIn: 0,
    showPassword: false,
    step: "email" as const,
  }),
  subscriptions: () => [
    Subscription.make(
      "sign-in/resend-timer",
      Stream.tick("1 second").pipe(
        Stream.map(() => SignInPageMessageSchema.ResendTicked())
      )
    ),
  ],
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
    ClickedChangeEmail: ($) =>
      $.evolve({
        code: Redacted.make(""),
        codeError: "",
        emailError: "",
        formError: "",
        resendIn: 0,
        step: "email" as const,
      }),
    ClickedContinue: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const email = Str.trim($.model.email);

      let emailError = "";

      if (email === "") {
        emailError = "Enter your email.";
      } else if (!emailLooksValid(email)) {
        emailError = "Enter a valid email address.";
      }

      if (emailError !== "") {
        return $.evolve({ emailError, formError: "" });
      }

      return $.evolve({ busy: true, emailError: "", formError: "" }).run(
        RequestCode.make({ email }).pipe(
          Command.match({
            onFailure: (error) =>
              SignInPageMessageSchema.CodeRequestFailed({
                reason: error.reason,
              }),
            onSuccess: () => SignInPageMessageSchema.CodeRequested(),
          })
        )
      );
    },
    ClickedForgotPassword: ($) =>
      $.emit(SignInPageEventsSchema.RequestedForgotPassword()),
    ClickedNoticeContinue: ($) =>
      $.emit(SignInPageEventsSchema.Authenticated()),
    ClickedResendCode: ($) => {
      if ($.model.busy || $.model.resendIn > 0) {
        return $.model;
      }

      return $.evolve({ busy: true, codeError: "", formError: "" }).run(
        RequestCode.make({ email: Str.trim($.model.email) }).pipe(
          Command.match({
            onFailure: (error) =>
              SignInPageMessageSchema.CodeRequestFailed({
                reason: error.reason,
              }),
            onSuccess: () => SignInPageMessageSchema.CodeRequested(),
          })
        )
      );
    },
    ClickedSignUp: ($) => $.emit(SignInPageEventsSchema.RequestedSignUp()),
    ClickedSubmitCode: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      if (Redacted.value($.model.code).length < 6) {
        return $.evolve({ codeError: "Enter the 6-digit code." });
      }

      return $.evolve({ busy: true, codeError: "" }).run(
        SignInWithCode.make({
          code: Redacted.value($.model.code),
          email: Str.trim($.model.email),
        }).pipe(
          Command.match({
            onFailure: (error) =>
              SignInPageMessageSchema.CodeVerificationFailed({
                reason: error.reason,
              }),
            onSuccess: (result) =>
              SignInPageMessageSchema.CodeVerified({
                needsName: result.needsName,
                passwordRemoved: result.passwordRemoved,
              }),
          })
        )
      );
    },
    ClickedSubmitName: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const name = Str.trim($.model.name);

      if (name === "") {
        return $.evolve({ nameError: "Enter your name." });
      }

      return $.evolve({ busy: true, nameError: "" }).run(
        SetName.make({ name }).pipe(
          Command.match({
            onFailure: (error) =>
              SignInPageMessageSchema.NameSaveFailed({
                reason: error.reason,
              }),
            onSuccess: () => SignInPageMessageSchema.NameSaved(),
          })
        )
      );
    },
    ClickedUseCode: ($) =>
      $.evolve({
        emailError: "",
        formError: "",
        passwordError: "",
        step: "email" as const,
      }),
    ClickedUsePassword: ($) =>
      $.evolve({
        codeError: "",
        emailError: "",
        formError: "",
        step: "password" as const,
      }),
    CodeRequestFailed: ($, { reason }) => {
      const failure = codeRequestErrorText(reason);

      return $.evolve({ busy: false, formError: failure.text });
    },
    CodeRequested: ($) =>
      $.evolve({
        busy: false,
        code: Redacted.make(""),
        codeError: "",
        formError: "",
        resendIn: RESEND_SECONDS,
        step: "code" as const,
      }),
    CodeUpdated: ($, { value }) =>
      $.evolve({
        code: value,
        codeError: Redacted.value(value) === "" ? $.model.codeError : "",
      }),
    CodeVerificationFailed: ($, { reason }) => {
      const failure = codeVerifyErrorText(reason);

      return failure.clearsCode
        ? $.evolve({
            busy: false,
            code: Redacted.make(""),
            codeEpoch: (epoch) => epoch + 1,
            codeError: failure.text,
          })
        : $.evolve({ busy: false, codeError: failure.text });
    },
    CodeVerified: ($, { needsName, passwordRemoved }) => {
      if (needsName) {
        return $.evolve({
          busy: false,
          code: Redacted.make(""),
          codeError: "",
          passwordRemoved,
          step: "name" as const,
        });
      }

      if (passwordRemoved) {
        return $.evolve({
          busy: false,
          code: Redacted.make(""),
          codeError: "",
          passwordRemoved,
          step: "notice" as const,
        });
      }

      return $.evolve({
        busy: false,
        code: Redacted.make(""),
        codeError: "",
      }).emit(SignInPageEventsSchema.Authenticated());
    },
    EmailUpdated: ($, { value }) => $.evolve({ email: value, emailError: "" }),
    NameSaveFailed: ($, { reason }) => {
      const errors = authFailureErrors(reason);

      let text = "We could not save your name. Try again.";

      if (Predicate.isTagged("Network")(reason)) {
        text = "Cannot reach the server. Check your connection.";
      } else if (errors.formError !== "") {
        text = errors.formError;
      } else if (errors.passwordError !== "") {
        text = errors.passwordError;
      }

      return $.evolve({ busy: false, nameError: text });
    },
    NameSaved: ($) =>
      $.model.passwordRemoved
        ? $.evolve({ step: "notice" as const })
        : $.emit(SignInPageEventsSchema.Authenticated()),
    NameUpdated: ($, { value }) => $.evolve({ name: value, nameError: "" }),
    PasswordUpdated: ($, { value }) =>
      $.evolve({ formError: "", password: value, passwordError: "" }),
    ResendTicked: ($) =>
      $.model.resendIn > 0
        ? $.evolve({ resendIn: $.model.resendIn - 1 })
        : $.model,
    TogglePasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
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
          h.form
            .class("flex flex-col gap-5")
            .onMount(FocusFirstFieldMount)
            .on("submit", SignInPageMessageSchema.ClickedContinue())
            .children(
              AuthStepTextField(h, {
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
                .id("sign-in-continue-btn")
                .attr("aria-busy", model.busy ? "true" : "false")
                .children(model.busy ? "Sending code…" : "Continue")
            ),
          h.div.class("flex justify-center").children(
            Button(h, {
              onPress: SignInPageMessageSchema.ClickedUsePassword(),
              size: "touch-link",
              variant: "ghost",
            })
              .id("use-password-btn")
              .children(
                LucideIcon(h, { class: "size-4 shrink-0", icon: KeyRound }),
                "Use a password"
              )
          ),
        ],
      });
    }

    if (step === "code") {
      return AuthLayout(h, {
        detail: "Type the 6-digit code we sent to",
        progress: Redacted.value(model.code).length,
        title: stepTitles.code,
        children: [
          announce,
          AuthAddressPill(h, {
            email: Str.trim(model.email),
            onChange: SignInPageMessageSchema.ClickedChangeEmail(),
          }),
          h.form
            .class("flex flex-col gap-5")
            .onMount(FocusFirstFieldMount)
            .on("submit", SignInPageMessageSchema.ClickedSubmitCode())
            .children(
              AuthCodeField(h, {
                disabled: model.busy,
                epoch: model.codeEpoch,
                id: "code-input",
                invalid: model.codeError !== "",
                onCompleted: SignInPageMessageSchema.ClickedSubmitCode(),
                onUpdate: (value) =>
                  SignInPageMessageSchema.CodeUpdated({ value }),
                value: model.code,
              }),
              model.codeError === ""
                ? null
                : AuthFieldError(h, {
                    id: "sign-in-code-error",
                    text: model.codeError,
                  })
            ),
          h.p.class("text-sm text-muted-foreground").children(
            "Nothing yet? Check spam or ",
            Button(h, {
              onPress: SignInPageMessageSchema.ClickedResendCode(),
              props: {
                disabled: model.busy || model.resendIn > 0,
                type: "button",
              },
              size: "touch-link",
              variant: "link",
            })
              .id("resend-code-btn")
              .children(
                model.resendIn > 0
                  ? `send a new code in ${formatWait(model.resendIn)}`
                  : "send a new code"
              ),
            "."
          ),
          h.div.class("flex justify-center").children(
            Button(h, {
              onPress: SignInPageMessageSchema.ClickedUsePassword(),
              size: "touch-link",
              variant: "ghost",
            })
              .id("use-password-from-code-btn")
              .children(
                LucideIcon(h, { class: "size-4 shrink-0", icon: KeyRound }),
                "Use a password"
              )
          ),
        ],
      });
    }

    const noticeView = () =>
      AuthLayout(h, {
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

    if (step === "notice") {
      return noticeView();
    }

    if (step === "name") {
      return AuthLayout(h, {
        detail: "Your team sees this on tasks and in Members.",
        progress: 6,
        title: stepTitles.name,
        children: [
          announce,
          h.form
            .class("flex flex-col gap-5")
            .onMount(FocusFirstFieldMount)
            .on("submit", SignInPageMessageSchema.ClickedSubmitName())
            .children(
              AuthStepTextField(h, {
                autocomplete: "name",
                error: model.nameError,
                id: "name-input",
                inputType: "text",
                label: "Name",
                name: "name",
                onInput: (value) =>
                  SignInPageMessageSchema.NameUpdated({ value }),
                placeholder: "Your name",
                value: model.name,
              }),
              Button(h, {
                class: "w-full",
                props: { disabled: model.busy, type: "submit" },
                size: "touch-lg",
              })
                .id("sign-in-name-btn")
                .attr("aria-busy", model.busy ? "true" : "false")
                .children(model.busy ? "Starting…" : "Start")
            ),
        ],
      });
    }

    const summary = passwordStepSummary(
      model.email,
      Redacted.value(model.password) !== ""
    );

    return AuthLayout(h, {
      detail: summary.detail,
      progress: summary.progress,
      title: stepTitles.password,
      children: [
        announce,
        h.form
          .class("flex flex-col gap-5")
          .onMount(FocusFirstFieldMount)
          .on("submit", SignInPageMessageSchema.ClickedAuthenticate())
          .children(
            AuthStepTextField(h, {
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
            AuthStepPasswordField(h, {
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
        h.div.class("flex justify-center").children(
          Button(h, {
            onPress: SignInPageMessageSchema.ClickedUseCode(),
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
