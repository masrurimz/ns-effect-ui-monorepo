import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  Authenticate,
  CurrentUserQuery,
  SessionQuery,
  SignOut,
} from "../../../shared/auth/index.ts";
import {
  APP_TITLE,
  Card,
  CardContent,
  FIELD_CLASS,
  FIELD_LABEL_CLASS,
  GroupedSeparator,
  groupedRowClass,
  roleLabel,
} from "../../../shared/ui/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

export const InvitePagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export type InvitePageProps = typeof InvitePagePropsSchema.Type;

export const InvitePageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  email: Schema.String,
  error: Schema.String,
  mode: Schema.Literals(["sign-in", "sign-up"]),
  notice: Schema.String,
  password: Schema.String,
});

export type InvitePageModel = typeof InvitePageModelSchema.Type;

export const InviteEventsSchema = UiSchema.TaggedEnum({
  Accepted: {},
  RequestedTasks: {},
});

export type InvitePageEvent = typeof InviteEventsSchema.Type;

export const InviteMessageSchema = UiSchema.TaggedEnum({
  AcceptFailed: { message: Schema.String },
  AcceptSucceeded: {},
  AuthFailed: { message: Schema.String },
  AuthSucceeded: {},
  ChangedEmail: { value: Schema.String },
  ChangedPassword: { value: Schema.String },
  ClickedAccept: {},
  ClickedMode: {},
  ClickedSignOut: {},
  ClickedTasks: {},
  SignedOut: {},
  SubmittedAuth: {},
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
  currentEmail.toLowerCase() !== preview.email.toLowerCase();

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

  return "Loading…";
};

const InvitePreviewCard = (
  h: Html.H<InvitePageMessage>,
  preview: InvitePreview | null,
  bodyText: string
) =>
  Card(h, { class: "min-w-0 gap-0 py-0" }).children(
    CardContent(h, { class: "px-0 py-1.5" }).children(
      preview?.status === "pending"
        ? [
            h.div
              .class(`${groupedRowClass} min-h-12 py-3`)
              .children(
                h.div
                  .class("flex flex-col flex-1 min-w-0")
                  .children(
                    h.p
                      .class("text-sm font-semibold truncate")
                      .children(preview.workspaceName),
                    h.p
                      .class("text-xs text-muted-foreground")
                      .children(
                        `You were invited as ${roleLabel(preview.roleKey)}.`
                      )
                  )
              ),
            GroupedSeparator(h),
            h.div
              .class(`${groupedRowClass} min-h-12 py-3`)
              .children(
                h.div
                  .class("flex flex-col flex-1 min-w-0")
                  .children(
                    h.p
                      .class("text-sm font-semibold")
                      .children("Invited email"),
                    h.p
                      .class("text-xs text-muted-foreground truncate")
                      .children(preview.email)
                  )
              ),
          ]
        : h.div
            .class(`${groupedRowClass} min-h-12 py-3`)
            .children(h.p.class("text-sm").children(bodyText))
    )
  );

const authSubmitLabel = (model: InvitePageModel) => {
  if (model.busy) {
    return "Working…";
  }

  return model.mode === "sign-in" ? "Sign in" : "Create account";
};

const InviteAuthCard = (h: Html.H<InvitePageMessage>, model: InvitePageModel) =>
  Card(h, { class: "min-w-0 gap-0 py-0" }).children(
    CardContent(h, { class: "px-0 py-1.5" }).children(
      h.form
        .class("flex flex-col gap-4 px-5 py-4")
        .on("submit", InviteMessageSchema.SubmittedAuth())
        .children(
          h.div.class("flex flex-col gap-1.5").children(
            h.label
              .attr("for", "invite-email-input")
              .class(FIELD_LABEL_CLASS)
              .children("Email"),
            h.input
              .id("invite-email-input")
              .attr("aria-label", "Email")
              .attr("name", "email")
              .attr("type", "email")
              .attr("inputmode", "email")
              .attr("autocapitalize", "off")
              .attr("autocomplete", "email")
              .class(FIELD_CLASS)
              .value(model.email)
              .on("input", ({ value }) =>
                InviteMessageSchema.ChangedEmail({ value })
              )
          ),
          h.div.class("flex flex-col gap-1.5").children(
            h.label
              .attr("for", "invite-password-input")
              .class(FIELD_LABEL_CLASS)
              .children("Password"),
            h.input
              .id("invite-password-input")
              .attr("aria-label", "Password")
              .attr("name", "password")
              .attr("type", "password")
              .attr(
                "autocomplete",
                model.mode === "sign-in" ? "current-password" : "new-password"
              )
              .class(FIELD_CLASS)
              .value(model.password)
              .on("input", ({ value }) =>
                InviteMessageSchema.ChangedPassword({ value })
              )
          ),
          model.error === ""
            ? h.p.class("hidden")
            : h.p
                .id("invite-auth-error")
                .attr("role", "alert")
                .class("text-sm text-destructive")
                .children(model.error),
          h.button
            .id("invite-auth-btn")
            .attr("type", "submit")
            .disabled(model.busy)
            .class(
              "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
            )
            .children(authSubmitLabel(model)),
          h.button
            .id("invite-mode-btn")
            .attr("type", "button")
            .class("min-h-11 text-sm text-primary underline")
            .on("click", InviteMessageSchema.ClickedMode())
            .children(
              model.mode === "sign-in"
                ? "Create an account instead"
                : "Sign in instead"
            )
        )
    )
  );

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
    busy: false,
    email: "",
    error: "",
    mode: "sign-in" as const,
    notice: "",
    password: "",
  }),
  update: {
    AcceptFailed: ($, { message }) => $.evolve({ busy: false, error: message }),
    AcceptSucceeded: ($) => $.emit(InviteEventsSchema.Accepted()),
    AuthFailed: ($, { message }) => $.evolve({ busy: false, error: message }),
    AuthSucceeded: ($) => $.evolve({ busy: false, error: "", password: "" }),
    ChangedEmail: ($, { value }) => $.evolve({ email: value }),
    ChangedPassword: ($, { value }) => $.evolve({ password: value }),
    ClickedAccept: ($) => {
      const { token } = $.props;

      if (token === null || $.model.busy) {
        return $.model;
      }

      return $.evolve({ busy: true, error: "", notice: "" }).run(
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
        error: "",
        mode: $.model.mode === "sign-in" ? "sign-up" : "sign-in",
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
    SignedOut: ($) => $.evolve({ busy: false, error: "", notice: "" }),
    SubmittedAuth: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      return $.evolve({ busy: true, error: "", notice: "" }).run(
        Authenticate.make({
          email: $.model.email,
          mode: $.model.mode,
          password: Redacted.make($.model.password),
        }).pipe(
          Command.match({
            onFailure: (error) =>
              InviteMessageSchema.AuthFailed({
                message: Match.value(error.reason).pipe(
                  Match.tag(
                    "Network",
                    () => "Cannot reach the server. Check your connection."
                  ),
                  Match.tag("RateLimited", (reason) => reason.message),
                  Match.tag("Rejected", (reason) => reason.message),
                  Match.tag("Unauthorized", (reason) => reason.message),
                  Match.tag("Forbidden", () => "Could not sign in. Try again."),
                  Match.tag(
                    "DecodeFailed",
                    () => "Could not sign in. Try again."
                  ),
                  Match.exhaustive
                ),
              }),
            onSuccess: () => InviteMessageSchema.AuthSucceeded(),
          })
        )
      );
    },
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

    return h.main
      .class(
        "grid grid-cols-1 items-start gap-4 w-full max-w-md mx-auto p-4 pb-24 md:pt-12 bg-background text-foreground"
      )
      .children(
        h.section
          .class("ep-hero-banner flex flex-col gap-3 p-5 rounded-2xl")
          .children(
            h.h1.class("text-2xl font-bold").children(APP_TITLE),
            h.p.class("ep-hero-subtitle text-sm").children("Your invitation.")
          ),
        h.h2.class("ml-5 text-lg font-semibold").children("Workspace invite"),
        InvitePreviewCard(h, preview, bodyText),
        sections.showAuth ? InviteAuthCard(h, model) : h.span.class("hidden"),
        sections.showMismatch
          ? [
              h.p
                .id("invite-mismatch")
                .attr("role", "alert")
                .class("ml-5 text-sm text-destructive")
                .children(
                  `This invite is for ${preview?.email ?? ""}. You are signed in as ${currentEmail}.`
                ),
              h.button
                .id("invite-sign-out-btn")
                .attr("type", "button")
                .class(
                  "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
                )
                .on("click", InviteMessageSchema.ClickedSignOut())
                .children("Sign out"),
            ]
          : h.span.class("hidden"),
        sections.showAccept
          ? h.button
              .id("accept-invite-btn")
              .attr("type", "button")
              .disabled(model.busy)
              .class(
                "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
              )
              .on("click", InviteMessageSchema.ClickedAccept())
              .children(model.busy ? "Accepting…" : "Accept invite")
          : h.span.class("hidden"),
        model.error !== "" && pending && signedIn
          ? h.p
              .id("invite-accept-error")
              .attr("role", "alert")
              .class("ml-5 text-sm text-destructive")
              .children(model.error)
          : h.span.class("hidden"),
        signedIn
          ? h.button
              .id("invite-tasks-btn")
              .attr("type", "button")
              .class("min-h-11 text-sm text-primary underline")
              .on("click", InviteMessageSchema.ClickedTasks())
              .children("Back to tasks")
          : h.span.class("hidden")
      );
  },
});

export const InvitePage = InvitePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(AcceptInvite.layer, Authenticate.layer, SignOut.layer)
  )
);
