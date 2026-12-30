import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as StrModule from "effect/String";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  AuthCodeForm,
  AuthLayout,
  CurrentUserQuery,
  SessionQuery,
  SignOut,
} from "../../../shared/auth/index.ts";
import { roleLabel } from "../../../shared/ui/blocks/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InviteCodeEmailForm } from "./invite-code-email-form.ts";
import { InvitePasswordForm } from "./invite-password-form.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

export const InvitePagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export const InvitePageModelSchema = Schema.Struct({
  acceptError: Schema.String,
  busy: Schema.Boolean,
  mode: Schema.Literals(["sign-in", "sign-up"]),
  showPasswordNotice: Schema.Boolean,
  step: Schema.Literals(["code", "code-email", "password"]),
});

export type InvitePageModel = typeof InvitePageModelSchema.Type;

export const InviteEventsSchema = UiSchema.TaggedEnum({
  Accepted: {},
  RequestedTasks: {},
  SignedOut: {},
});

export const InviteMessageSchema = UiSchema.TaggedEnum({
  AcceptFailed: { message: Schema.String },
  AcceptSucceeded: {},
  AuthStepAuthenticated: {},
  ClickedAccept: {},
  ClickedNoticeContinue: {},
  ClickedSignOut: {},
  ClickedTasks: {},
  CodeEmailRequestedPasswordStep: {},
  CodeEmailSent: {},
  CodeFormChangeEmail: {},
  CodeFormRequestedPasswordStep: {},
  CodeFormVerified: { passwordRemoved: Schema.Boolean },
  PasswordFormModeSwitched: {},
  PasswordFormUseCode: {},
  SignedOut: {},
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
  StrModule.toLowerCase(currentEmail) !== StrModule.toLowerCase(preview.email);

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

const inviteLayout = (input: {
  readonly model: InvitePageModel;
  readonly pending: boolean;
  readonly preview: InvitePreview | null;
  readonly showAccept: boolean;
  readonly showAuth: boolean;
}) => {
  if (!input.pending || input.preview === null) {
    return { detail: null, progress: 0, title: "Workspace invite" };
  }

  const role = StrModule.toLowerCase(roleLabel(input.preview.roleKey));

  const article = /^[aeiou]/u.test(role) ? "an" : "a";

  const detail = `You're invited as ${article} ${role}. This invite is for ${input.preview.email}.`;

  if (input.showAccept) {
    return {
      detail,
      progress: 3,
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  if (!input.showAuth || input.model.step === "code-email") {
    return {
      detail,
      progress: 0,
      title: `Join ${input.preview.workspaceName}`,
    };
  }

  return {
    detail,
    progress: 3,
    title: `Join ${input.preview.workspaceName}`,
  };
};

const inviteAuthStep = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel,
  email: string
) => {
  if (model.step === "code-email") {
    return InviteCodeEmailForm(h, {
      props: { email },
      onEmit: {
        CodeRequested: () => InviteMessageSchema.CodeEmailSent(),
        RequestedPasswordStep: () =>
          InviteMessageSchema.CodeEmailRequestedPasswordStep(),
      },
    });
  }

  if (model.step === "code") {
    return AuthCodeForm(h, {
      props: {
        codeId: "invite-code-input",
        email,
        resendId: "invite-resend-code-btn",
        showChangeEmail: false,
        usePasswordId: "invite-use-password-from-code-btn",
      },
      onEmit: {
        ChangeEmail: () => InviteMessageSchema.CodeFormChangeEmail(),
        CodeVerified: ({ passwordRemoved }) =>
          InviteMessageSchema.CodeFormVerified({ passwordRemoved }),
        RequestedPasswordStep: () =>
          InviteMessageSchema.CodeFormRequestedPasswordStep(),
      },
    });
  }

  return InvitePasswordForm(h, {
    props: { mode: model.mode, previewEmail: email },
    onEmit: {
      Authenticated: () => InviteMessageSchema.AuthStepAuthenticated(),
      RequestedModeSwitch: () => InviteMessageSchema.PasswordFormModeSwitched(),
      RequestedUseCode: () => InviteMessageSchema.PasswordFormUseCode(),
    },
  });
};

const inviteMismatchArea = (
  h: Html.H<InvitePageMessage>,
  showMismatch: boolean,
  previewEmail: string | null,
  currentEmail: string | null
) =>
  showMismatch
    ? [
        h.p
          .id("invite-mismatch")
          .attr("role", "alert")
          .class("text-sm text-destructive")
          .children(
            `This invite is for ${previewEmail ?? ""}. You are signed in as ${currentEmail}.`
          ),
        Button(h, {
          class: "w-full",
          onPress: InviteMessageSchema.ClickedSignOut(),
          size: "touch-lg",
        })
          .id("invite-sign-out-btn")
          .children("Sign out"),
      ]
    : [h.span.class("hidden")];

const inviteNoticeArea = (h: Html.H<InvitePageMessage>, showNotice: boolean) =>
  showNotice
    ? [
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
      ]
    : [];

const inviteAcceptArea = (
  h: Html.H<InvitePageMessage>,
  model: InvitePageModel,
  input: {
    readonly pending: boolean;
    readonly showAccept: boolean;
    readonly showNotice: boolean;
    readonly signedIn: boolean;
  }
) => [
  !input.showNotice && input.showAccept && !model.showPasswordNotice
    ? Button(h, {
        class: "w-full",
        loading: model.busy,
        onPress: InviteMessageSchema.ClickedAccept(),
        size: "touch-lg",
      })
        .id("accept-invite-btn")
        .children(model.busy ? "Accepting…" : "Accept invite")
    : h.span.class("hidden"),
  model.acceptError !== "" && input.pending && input.signedIn
    ? h.p
        .id("invite-accept-error")
        .attr("role", "alert")
        .class("text-sm text-destructive")
        .children(model.acceptError)
    : h.span.class("hidden"),
];

const inviteExit = (
  h: Html.H<InvitePageMessage>,
  settled: boolean,
  signedIn: boolean
) => {
  if (settled) {
    return Button(h, {
      class: "w-full",
      onPress: InviteMessageSchema.ClickedTasks(),
      size: "touch-lg",
    })
      .id("invite-tasks-btn")
      .children(signedIn ? "Back to tasks" : "Go to sign in");
  }

  if (signedIn) {
    return Button(h, {
      onPress: InviteMessageSchema.ClickedTasks(),
      size: "touch-link",
      variant: "link",
    })
      .id("invite-tasks-btn")
      .children("Back to tasks");
  }

  return h.span.class("hidden");
};

export const InvitePageNoDeps = Html.component({
  events: InviteEventsSchema,
  message: InviteMessageSchema,
  model: InvitePageModelSchema,
  name: "InvitePage",
  props: InvitePagePropsSchema,
  queries: {
    currentUser: {
      args: () => ({}),
      query: CurrentUserQuery,
    },
    preview: {
      args: ({ props }) =>
        props.token === null ? undefined : { token: props.token },
      query: InvitePreviewQuery,
    },
    session: {
      args: () => ({}),
      query: SessionQuery,
    },
  },
  restore: (model) => ({ ...model, busy: false }),
}).make({
  init: () => ({
    acceptError: "",
    busy: false,
    mode: "sign-up" as const,
    showPasswordNotice: false,
    step: "code-email" as const,
  }),
  update: {
    AcceptFailed: ($, { message }) =>
      $.evolve({ acceptError: message, busy: false }),
    AcceptSucceeded: ($) => $.emit(InviteEventsSchema.Accepted()),
    AuthStepAuthenticated: ($) => $.model,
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
    ClickedNoticeContinue: ($) => $.evolve({ showPasswordNotice: false }),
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
    CodeEmailRequestedPasswordStep: ($) =>
      $.evolve({ step: "password" as const }),
    CodeEmailSent: ($) => $.evolve({ step: "code" as const }),
    CodeFormChangeEmail: ($) => $.model,
    CodeFormRequestedPasswordStep: ($) =>
      $.evolve({ step: "password" as const }),
    CodeFormVerified: ($, { passwordRemoved }) =>
      $.evolve({ showPasswordNotice: passwordRemoved }),
    PasswordFormModeSwitched: ($) =>
      $.evolve({
        mode: $.model.mode === "sign-in" ? "sign-up" : "sign-in",
      }),
    PasswordFormUseCode: ($) => $.evolve({ step: "code-email" as const }),
    SignedOut: ($) => $.emit(InviteEventsSchema.SignedOut()),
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

    const showNotice =
      model.showPasswordNotice && pending && signedIn && !mismatch;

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
        sections.showAuth && preview !== null && !showNotice
          ? inviteAuthStep(h, model, preview.email)
          : h.span.class("hidden"),
        ...inviteMismatchArea(
          h,
          sections.showMismatch,
          preview?.email ?? null,
          currentEmail
        ),
        ...inviteNoticeArea(h, showNotice),
        ...inviteAcceptArea(h, model, {
          pending,
          showAccept: sections.showAccept,
          showNotice,
          signedIn,
        }),
        inviteExit(h, settled, signedIn),
      ],
    });
  },
});
