import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Command, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { KeyRound } from "lucide";

import { Button } from "#ui/button";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  AuthAddressPill,
  AuthCodeField,
  FocusFirstFieldMount,
  AuthFailureReasonSchema,
  AuthFieldError,
  AuthLayout,
  AuthPasswordField,
  AuthTextField,
  Authenticate,
  CurrentUserQuery,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
  RequestCode,
  SessionQuery,
  SignInWithCode,
  SignOut,
  authFailureErrors,
  codeRequestErrorText,
  codeVerifyErrorText,
  emailLooksValid,
  formatWait,
} from "../../../shared/auth/index.ts";
import { LucideIcon, roleLabel } from "../../../shared/ui/blocks/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

export const InvitePagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export const InvitePageModelSchema = Schema.Struct({
  acceptError: Schema.String,
  busy: Schema.Boolean,
  code: Schema.Redacted(Schema.String),
  codeEpoch: Schema.Finite,
  codeError: Schema.String,
  email: Schema.String,
  emailError: Schema.String,
  formError: Schema.String,
  mode: Schema.Literals(["sign-in", "sign-up"]),
  name: Schema.String,
  nameError: Schema.String,
  password: Schema.String,
  passwordError: Schema.String,
  resendIn: Schema.Finite,
  showPassword: Schema.Boolean,
  showPasswordNotice: Schema.Boolean,
  step: Schema.Literals(["code", "code-email", "password"]),
});

export type InvitePageModel = typeof InvitePageModelSchema.Type;

export const InviteEventsSchema = UiSchema.TaggedEnum({
  Accepted: {},
  RequestedTasks: {},
});

export const InviteMessageSchema = UiSchema.TaggedEnum({
  AcceptFailed: { message: Schema.String },
  AcceptSucceeded: {},
  AuthSucceeded: {},
  AuthenticateFailed: { reason: AuthFailureReasonSchema },
  ChangedCode: { value: Schema.Redacted(Schema.String) },
  ChangedEmail: { value: Schema.String },
  ChangedName: { value: Schema.String },
  ChangedPassword: { value: Schema.String },
  ClickedAccept: {},
  ClickedContinueCode: {},
  ClickedMode: {},
  ClickedNoticeContinue: {},
  ClickedResendCode: {},
  ClickedSignOut: {},
  ClickedTasks: {},
  ClickedUseCode: {},
  ClickedUsePassword: {},
  CodeRequestFailed: { reason: AuthFailureReasonSchema },
  CodeRequested: {},
  CodeVerificationFailed: { reason: AuthFailureReasonSchema },
  CodeVerified: {
    needsName: Schema.Boolean,
    passwordRemoved: Schema.Boolean,
  },
  ResendTicked: {},
  SignedOut: {},
  SubmittedAuth: {},
  SubmittedCode: {},
  ToggledPasswordVisibility: {},
});

export type InvitePageMessage = typeof InviteMessageSchema.Type;

interface InvitePreview {
  readonly email: string;
  readonly roleKey: string;
  readonly status: string;
  readonly workspaceName: string;
}

const successOr = <A, E>(
  result: AsyncResult.AsyncResult<A, E>,
  fallback: A
): A => Option.getOrElse(AsyncResult.value(result), () => fallback);

const inviteMismatch = (
  preview: InvitePreview | null,
  signedIn: boolean,
  currentEmail: string | null
) =>
  preview?.status === "pending" &&
  signedIn &&
  currentEmail !== null &&
  Str.toLowerCase(currentEmail) !== Str.toLowerCase(preview.email);

const inviteSections = (input: {
  readonly mismatch: boolean;
  readonly pending: boolean;
  readonly signedIn: boolean;
}) => ({
  showAccept: input.pending && input.signedIn && !input.mismatch,
  showAuth: input.pending && !input.signedIn,
  showMismatch: input.pending && input.signedIn && input.mismatch,
});

const statusMessage = (status: string) => {
  if (status === "revoked") {
    return "This invite was revoked.";
  }

  if (status === "used") {
    return "This invite was already used.";
  }

  if (status === "expired") {
    return "This invite has expired.";
  }

  return "This invite is not valid.";
};

const checkingInvite = "Checking your invite…";

const RESEND_SECONDS = 30;

const inviteBodyText = (input: {
  readonly preview: InvitePreview | null;
  readonly previewErrorCode: string | null;
  readonly previewLoaded: boolean;
  readonly token: string | null;
}) => {
  if (input.token === null) {
    return "This invite is not valid.";
  }

  if (input.previewErrorCode !== null) {
    return input.previewErrorCode === "network"
      ? "Could not check this invite. Check your connection and reload the page."
      : "This invite is not valid.";
  }

  if (input.preview !== null && input.preview.status !== "pending") {
    return statusMessage(input.preview.status);
  }

  if (input.previewLoaded) {
    return "This invite is not valid.";
  }

  return checkingInvite;
};

interface InviteLayoutInput {
  readonly model: InvitePageModel;
  readonly pending: boolean;
  readonly preview: InvitePreview | null;
  readonly showAccept: boolean;
  readonly showAuth: boolean;
}

const inviteLayout = (input: InviteLayoutInput) => {
  if (!input.pending || input.preview === null) {
    return { detail: null, progress: 0, title: "Workspace invite" };
  }

  const role = Str.toLowerCase(roleLabel(input.preview.roleKey));

  const article = /^[aeiou]/u.test(role) ? "an" : "a";

  const detail = `You're invited as ${article} ${role}. This invite is for ${input.preview.email}.`;

  if (input.showAccept) {
    return {
      detail,
      progress: 3,
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  if (!input.showAuth) {
    return {
      detail,
      progress: 0,
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  if (input.model.step === "code-email") {
    return {
      detail,
      progress: 0,
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  if (input.model.step === "code") {
    return {
      detail,
      progress: Redacted.value(input.model.code).length,
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  if (input.model.mode === "sign-up") {
    return {
      detail,
      progress:
        2 +
        (Str.trim(input.model.name) === "" ? 0 : 2) +
        (input.model.password.length >= MIN_PASSWORD_LENGTH ? 2 : 0),
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  return {
    detail,
    progress:
      (emailLooksValid(input.model.email) ? 3 : 0) +
      (input.model.password === "" ? 0 : 3),
    title: `Join ${input.preview.workspaceName}`,
  };
};

const authModes = {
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
} as const satisfies Record<
  InvitePageModel["mode"],
  {
    readonly busy: string;
    readonly passwordAutocomplete: string;
    readonly passwordPlaceholder: string;
    readonly showLengthHint: boolean;
    readonly submit: string;
    readonly switchLabel: string;
    readonly switchPrompt: string;
  }
>;

const InviteAuthCard = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel
) => {
  const mode = authModes[model.mode];

  return h.form
    .class("flex flex-col gap-5")
    .on("submit", InviteMessageSchema.SubmittedAuth())
    .children(
      model.mode === "sign-up"
        ? AuthTextField(h, {
            autocomplete: "name",
            error: model.nameError,
            id: "invite-name-input",
            inputType: "text",
            label: "Name",
            name: "name",
            onInput: (value) => InviteMessageSchema.ChangedName({ value }),
            placeholder: "Your name",
            value: model.name,
          })
        : AuthTextField(h, {
            autocomplete: "email",
            error: model.emailError,
            id: "invite-email-input",
            inputType: "email",
            label: "Email",
            name: "email",
            onInput: (value) => InviteMessageSchema.ChangedEmail({ value }),
            placeholder: "you@example.com",
            value: model.email,
          }),
      AuthPasswordField(h, {
        autocomplete: mode.passwordAutocomplete,
        error: model.passwordError,
        id: "invite-password-input",
        label: "Password",
        name: "password",
        onInput: (value) => InviteMessageSchema.ChangedPassword({ value }),
        onToggleVisibility: InviteMessageSchema.ToggledPasswordVisibility(),
        placeholder: mode.passwordPlaceholder,
        showLengthHint: mode.showLengthHint,
        showPassword: model.showPassword,
        value: model.password,
      }),
      model.formError !== "" &&
        AuthFieldError(h, {
          id: "invite-form-error",
          text: model.formError,
        }),
      Button(h, {
        class: "w-full",
        props: { disabled: model.busy, type: "submit" },
        size: "touch-lg",
      })
        .id("invite-auth-btn")
        .attr("aria-busy", model.busy ? "true" : "false")
        .children(model.busy ? mode.busy : mode.submit),
      h.p.class("text-center text-sm text-muted-foreground").children(
        mode.switchPrompt,
        Button(h, {
          onPress: InviteMessageSchema.ClickedMode(),
          size: "touch-link",
          variant: "link",
        })
          .id("invite-mode-btn")
          .children(mode.switchLabel)
      ),
      h.div.class("flex justify-center").children(
        Button(h, {
          onPress: InviteMessageSchema.ClickedUseCode(),
          size: "touch-link",
          variant: "link",
        })
          .id("invite-use-code-btn")
          .children("Use an email code")
      )
    );
};

const InviteCodeEmailCard = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel,
  email: string
) =>
  h.div.class("flex flex-col gap-5").children(
    AuthAddressPill(h, { email }),
    model.formError === ""
      ? null
      : AuthFieldError(h, {
          id: "invite-form-error",
          text: model.formError,
        }),
    Button(h, {
      class: "w-full",
      onPress: InviteMessageSchema.ClickedContinueCode(),
      props: { disabled: model.busy },
      size: "touch-lg",
    })
      .id("invite-continue-btn")
      .attr("aria-busy", model.busy ? "true" : "false")
      .children(model.busy ? "Sending code…" : "Continue"),
    h.p
      .class("text-sm text-muted-foreground")
      .children("We send a 6-digit code to this address."),
    h.div.class("flex justify-center").children(
      Button(h, {
        onPress: InviteMessageSchema.ClickedUsePassword(),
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

const InviteCodeCard = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel,
  email: string
) =>
  h.div.class("flex flex-col gap-5").children(
    AuthAddressPill(h, { email }),
    h.form
      .class("flex flex-col gap-5")
      .onMount(FocusFirstFieldMount)
      .on("submit", InviteMessageSchema.SubmittedCode())
      .children(
        AuthCodeField(h, {
          disabled: model.busy,
          epoch: model.codeEpoch,
          id: "invite-code-input",
          invalid: model.codeError !== "",
          onCompleted: InviteMessageSchema.SubmittedCode(),
          onUpdate: (value) => InviteMessageSchema.ChangedCode({ value }),
          value: model.code,
        }),
        model.codeError === ""
          ? null
          : AuthFieldError(h, {
              id: "invite-code-error",
              text: model.codeError,
            })
      ),
    h.p.class("text-sm text-muted-foreground").children(
      "Nothing yet? Check spam or ",
      Button(h, {
        onPress: InviteMessageSchema.ClickedResendCode(),
        props: { disabled: model.busy || model.resendIn > 0, type: "button" },
        size: "touch-link",
        variant: "link",
      })
        .id("invite-resend-code-btn")
        .children(
          model.resendIn > 0
            ? `send a new code in ${formatWait(model.resendIn)}`
            : "send a new code"
        ),
      "."
    ),
    h.div.class("flex justify-center").children(
      Button(h, {
        onPress: InviteMessageSchema.ClickedUsePassword(),
        size: "touch-link",
        variant: "ghost",
      })
        .id("invite-use-password-from-code-btn")
        .children("Use a password")
    )
  );

const InviteAuthSection = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel,
  email: string
) => {
  if (model.step === "code-email") {
    return InviteCodeEmailCard(h, model, email);
  }

  if (model.step === "code") {
    return InviteCodeCard(h, model, email);
  }

  return InviteAuthCard(h, model);
};

const InviteJoin = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel,
  input: {
    readonly pending: boolean;
    readonly showAccept: boolean;
    readonly signedIn: boolean;
  }
) => {
  if (model.showPasswordNotice && input.pending && input.signedIn) {
    return [
      h.p
        .id("invite-password-removed-notice")
        .class("text-sm text-muted-foreground")
        .children(
          "Your old password no longer works. You signed in with an email code, so we removed it. Set a new one any time with Forgot password."
        ),
      Button(h, {
        class: "w-full",
        onPress: InviteMessageSchema.ClickedNoticeContinue(),
        size: "touch-lg",
      })
        .id("invite-password-removed-continue-btn")
        .children("Continue"),
    ];
  }

  if (!input.showAccept || model.showPasswordNotice) {
    return [h.span.class("hidden")];
  }

  return [
    Button(h, {
      class: "w-full",
      onPress: InviteMessageSchema.ClickedAccept(),
      props: { disabled: model.busy },
      size: "touch-lg",
    })
      .id("accept-invite-btn")
      .attr("aria-busy", model.busy ? "true" : "false")
      .children(model.busy ? "Accepting…" : "Accept invite"),
  ];
};

const InviteExit = (
  h: Html.H<InvitePageMessage>,
  settled: boolean,
  signedIn: boolean
) => {
  const exitButton = settled
    ? Button(h, {
        class: "w-full",
        onPress: InviteMessageSchema.ClickedTasks(),
        size: "touch-lg",
      })
    : Button(h, {
        onPress: InviteMessageSchema.ClickedTasks(),
        size: "touch-link",
        variant: "link",
      });

  return signedIn || settled
    ? exitButton
        .id("invite-tasks-btn")
        .children(signedIn ? "Back to tasks" : "Go to sign in")
    : h.span.class("hidden");
};

export const InvitePageNoDeps = Html.component({
  events: InviteEventsSchema,
  message: InviteMessageSchema,
  model: InvitePageModelSchema,
  name: "InvitePage",
  props: InvitePagePropsSchema,
  queries: {
    currentUser: {
      args: () => ({ cycle: 0 }),
      query: CurrentUserQuery,
    },
    preview: {
      args: ({ props }) => ({ token: props.token ?? "" }),
      query: InvitePreviewQuery,
    },
    session: {
      args: () => ({ cycle: 0 }),
      query: SessionQuery,
    },
  },
}).make({
  init: () => ({
    acceptError: "",
    busy: false,
    code: Redacted.make(""),
    codeEpoch: 0,
    codeError: "",
    email: "",
    emailError: "",
    formError: "",
    mode: "sign-up" as const,
    name: "",
    nameError: "",
    password: "",
    passwordError: "",
    resendIn: 0,
    showPassword: false,
    showPasswordNotice: false,
    step: "code-email" as const,
  }),
  subscriptions: () => [
    Subscription.make(
      "invite/resend-timer",
      Stream.tick("1 second").pipe(
        Stream.map(() => InviteMessageSchema.ResendTicked())
      )
    ),
  ],
  update: {
    AcceptFailed: ($, { message }) =>
      $.evolve({ acceptError: message, busy: false }),
    AcceptSucceeded: ($) => $.emit(InviteEventsSchema.Accepted()),
    AuthenticateFailed: ($, { reason }) => {
      const errors = authFailureErrors(reason);

      return $.evolve({ busy: false, ...errors });
    },
    AuthSucceeded: ($) =>
      $.evolve({ busy: false, formError: "", password: "", passwordError: "" }),
    ChangedCode: ($, { value }) =>
      $.evolve({
        code: value,
        codeError: Redacted.value(value) === "" ? $.model.codeError : "",
      }),
    ChangedEmail: ($, { value }) => $.evolve({ email: value, emailError: "" }),
    ChangedName: ($, { value }) => $.evolve({ name: value, nameError: "" }),
    ChangedPassword: ($, { value }) =>
      $.evolve({ formError: "", password: value, passwordError: "" }),
    ClickedAccept: ($) => {
      const { token } = $.props;

      if (token === null || $.model.busy) {
        return $.model;
      }

      return $.evolve({ acceptError: "", busy: true }).run(
        AcceptInvite.make({ token }).pipe(
          Command.match({
            onFailure: (error: AccessApiFailure) =>
              InviteMessageSchema.AcceptFailed({ message: error.message }),
            onSuccess: () => InviteMessageSchema.AcceptSucceeded(),
          })
        )
      );
    },
    ClickedContinueCode: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const preview = successOr($.queries.preview, null);

      if (preview === null) {
        return $.model;
      }

      return $.evolve({ busy: true, formError: "" }).run(
        RequestCode.make({ email: preview.email }).pipe(
          Command.match({
            onFailure: (error) =>
              InviteMessageSchema.CodeRequestFailed({
                reason: error.reason,
              }),
            onSuccess: () => InviteMessageSchema.CodeRequested(),
          })
        )
      );
    },
    ClickedMode: ($) =>
      $.evolve({
        emailError: "",
        formError: "",
        mode: $.model.mode === "sign-in" ? "sign-up" : "sign-in",
        nameError: "",
        passwordError: "",
      }),
    ClickedSignOut: ($) =>
      $.run(
        SignOut.make({}).pipe(
          Command.match({
            onFailure: () => InviteMessageSchema.SignedOut(),
            onSuccess: () => InviteMessageSchema.SignedOut(),
          })
        )
      ),
    ClickedResendCode: ($) => {
      if ($.model.busy || $.model.resendIn > 0) {
        return $.model;
      }

      const preview = successOr($.queries.preview, null);

      if (preview === null) {
        return $.model;
      }

      return $.evolve({ busy: true, codeError: "", formError: "" }).run(
        RequestCode.make({ email: preview.email }).pipe(
          Command.match({
            onFailure: (error) =>
              InviteMessageSchema.CodeRequestFailed({
                reason: error.reason,
              }),
            onSuccess: () => InviteMessageSchema.CodeRequested(),
          })
        )
      );
    },
    ClickedTasks: ($) => $.emit(InviteEventsSchema.RequestedTasks()),
    ClickedUseCode: ($) =>
      $.evolve({
        code: Redacted.make(""),
        codeError: "",
        emailError: "",
        formError: "",
        nameError: "",
        passwordError: "",
        resendIn: 0,
        step: "code-email" as const,
      }),
    ClickedUsePassword: ($) =>
      $.evolve({
        codeError: "",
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
    ClickedNoticeContinue: ($) => $.evolve({ showPasswordNotice: false }),
    CodeVerified: ($, { passwordRemoved }) =>
      $.evolve({
        busy: false,
        code: Redacted.make(""),
        codeError: "",
        formError: "",
        password: "",
        passwordError: "",
        showPasswordNotice: passwordRemoved,
      }),
    ResendTicked: ($) =>
      $.model.resendIn > 0
        ? $.evolve({ resendIn: $.model.resendIn - 1 })
        : $.model,
    SignedOut: ($) =>
      $.evolve({
        acceptError: "",
        busy: false,
        code: Redacted.make(""),
        codeError: "",
        emailError: "",
        formError: "",
        nameError: "",
        passwordError: "",
        resendIn: 0,
        step: "code-email" as const,
      }),
    SubmittedAuth: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      const name = Str.trim($.model.name);

      const email = Str.trim($.model.email);

      const nameError =
        $.model.mode === "sign-up" && name === "" ? "Enter your name." : "";

      const emailError =
        $.model.mode === "sign-in" && email === "" ? "Enter your email." : "";

      let passwordError = "";

      if ($.model.mode === "sign-up") {
        passwordError =
          $.model.password.length < MIN_PASSWORD_LENGTH
            ? PASSWORD_TOO_SHORT
            : "";
      } else if ($.model.password === "") {
        passwordError = "Enter your password.";
      }

      if (nameError !== "" || emailError !== "" || passwordError !== "") {
        return $.evolve({
          emailError,
          formError: "",
          nameError,
          passwordError,
        });
      }

      const preview = successOr($.queries.preview, null);

      const signUpEmail =
        $.model.mode === "sign-up" ? (preview?.email ?? email) : email;

      return $.evolve({
        busy: true,
        emailError: "",
        formError: "",
        nameError: "",
        passwordError: "",
      }).run(
        Authenticate.make({
          email: signUpEmail,
          mode: $.model.mode,
          name,
          password: Redacted.make($.model.password),
        }).pipe(
          Command.match({
            onFailure: (error) =>
              InviteMessageSchema.AuthenticateFailed({
                reason: error.reason,
              }),
            onSuccess: () => InviteMessageSchema.AuthSucceeded(),
          })
        )
      );
    },
    SubmittedCode: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      if (Redacted.value($.model.code).length < 6) {
        return $.evolve({ codeError: "Enter the 6-digit code." });
      }

      const preview = successOr($.queries.preview, null);

      if (preview === null) {
        return $.model;
      }

      return $.evolve({ busy: true, codeError: "" }).run(
        SignInWithCode.make({
          code: Redacted.value($.model.code),
          email: preview.email,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              InviteMessageSchema.CodeVerificationFailed({
                reason: error.reason,
              }),
            onSuccess: (result) =>
              InviteMessageSchema.CodeVerified({
                needsName: result.needsName,
                passwordRemoved: result.passwordRemoved,
              }),
          })
        )
      );
    },
    ToggledPasswordVisibility: ($) =>
      $.evolve({ showPassword: !$.model.showPassword }),
  },
  view(h, model) {
    const previewResult = h.queries.preview;

    const preview = successOr(previewResult, null);

    const previewError = Option.getOrNull(AsyncResult.error(previewResult));

    const signedIn = successOr(h.queries.session, false);

    const currentUser = successOr(h.queries.currentUser, null);

    const currentEmail = currentUser?.email ?? null;

    const pending = preview?.status === "pending";

    const mismatch = inviteMismatch(preview, signedIn, currentEmail);

    const sections = inviteSections({ mismatch, pending, signedIn });

    const bodyText = inviteBodyText({
      preview,
      previewErrorCode: previewError?.code ?? null,
      previewLoaded: AsyncResult.isSuccess(previewResult),
      token: h.props.token,
    });

    const settled = !pending && bodyText !== checkingInvite;

    const layout = inviteLayout({
      model,
      pending,
      preview,
      showAccept: sections.showAccept,
      showAuth: sections.showAuth,
    });

    return AuthLayout(h, {
      detail: layout.detail,
      progress: layout.progress,
      title: layout.title,
      children: [
        h.p
          .id("invite-status")
          .attr("role", "status")
          .class("text-base text-muted-foreground")
          .children(pending ? "" : bodyText),
        sections.showAuth && preview !== null
          ? InviteAuthSection(h, model, preview.email)
          : h.span.class("hidden"),
        ...(sections.showMismatch
          ? [
              h.p
                .id("invite-mismatch")
                .attr("role", "alert")
                .class("text-sm text-destructive")
                .children(
                  `This invite is for ${preview?.email ?? ""}. You are signed in as ${currentEmail}.`
                ),
              Button(h, {
                class: "w-full",
                onPress: InviteMessageSchema.ClickedSignOut(),
                size: "touch-lg",
              })
                .id("invite-sign-out-btn")
                .children("Sign out"),
            ]
          : [h.span.class("hidden")]),
        ...InviteJoin(h, model, {
          pending,
          showAccept: sections.showAccept,
          signedIn,
        }),
        model.acceptError !== "" && pending && signedIn
          ? h.p
              .id("invite-accept-error")
              .attr("role", "alert")
              .class("text-sm text-destructive")
              .children(model.acceptError)
          : h.span.class("hidden"),
        InviteExit(h, settled, signedIn),
      ],
    });
  },
});
