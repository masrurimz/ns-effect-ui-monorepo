import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  AuthFailureReasonSchema,
  AuthFieldError,
  AuthLayout,
  AuthPasswordField,
  AuthTextField,
  Authenticate,
  CurrentUserQuery,
  MIN_PASSWORD_LENGTH,
  PASSWORD_TOO_SHORT,
  SessionQuery,
  SignOut,
  authFailureErrors,
  emailLooksValid,
} from "../../../shared/auth/index.ts";
import { roleLabel } from "../../../shared/ui/blocks/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

export const InvitePagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export const InvitePageModelSchema = Schema.Struct({
  acceptError: Schema.String,
  busy: Schema.Boolean,
  email: Schema.String,
  emailError: Schema.String,
  formError: Schema.String,
  mode: Schema.Literals(["sign-in", "sign-up"]),
  name: Schema.String,
  nameError: Schema.String,
  password: Schema.String,
  passwordError: Schema.String,
  showPassword: Schema.Boolean,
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
  ChangedEmail: { value: Schema.String },
  ChangedName: { value: Schema.String },
  ChangedPassword: { value: Schema.String },
  ClickedAccept: {},
  ClickedMode: {},
  ClickedSignOut: {},
  ClickedTasks: {},
  SignedOut: {},
  SubmittedAuth: {},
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
      )
    );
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
    email: "",
    emailError: "",
    formError: "",
    mode: "sign-up" as const,
    name: "",
    nameError: "",
    password: "",
    passwordError: "",
    showPassword: false,
  }),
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
    ClickedTasks: ($) => $.emit(InviteEventsSchema.RequestedTasks()),
    SignedOut: ($) =>
      $.evolve({
        acceptError: "",
        busy: false,
        emailError: "",
        formError: "",
        nameError: "",
        passwordError: "",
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
          ? InviteAuthCard(h, model)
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
        sections.showAccept
          ? Button(h, {
              class: "w-full",
              onPress: InviteMessageSchema.ClickedAccept(),
              props: { disabled: model.busy },
              size: "touch-lg",
            })
              .id("accept-invite-btn")
              .attr("aria-busy", model.busy ? "true" : "false")
              .children(model.busy ? "Accepting…" : "Accept invite")
          : h.span.class("hidden"),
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
