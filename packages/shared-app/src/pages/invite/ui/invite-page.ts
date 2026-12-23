import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import { SessionQuery } from "../../../shared/auth/index.ts";
import {
  APP_TITLE,
  Card,
  CardContent,
  GroupedSeparator,
  groupedRowClass,
} from "../../../shared/ui/index.ts";
import { AcceptInvite } from "./accept-invite.ts";
import { InvitePreviewQuery } from "./invite-preview-query.ts";

export const InvitePagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export type InvitePageProps = typeof InvitePagePropsSchema.Type;

export const InvitePageModelSchema = Schema.Struct({
  notice: Schema.String,
});

export type InvitePageModel = typeof InvitePageModelSchema.Type;

export const InviteEventsSchema = UiSchema.TaggedEnum({
  Accepted: {},
  RequestedSignIn: { token: Schema.String },
});

export type InvitePageEvent = typeof InviteEventsSchema.Type;

export const InviteMessageSchema = UiSchema.TaggedEnum({
  AcceptFailed: { message: Schema.String },
  AcceptSucceeded: {},
  ClickedAccept: {},
  ClickedSignIn: {},
});

export type InvitePageMessage = typeof InviteMessageSchema.Type;

const roleLabel = (roleKey: string) => {
  if (roleKey === "chair") {
    return "Chair";
  }

  if (roleKey === "officer") {
    return "Officer";
  }

  if (roleKey === "member") {
    return "Member";
  }

  return roleKey;
};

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

export const InvitePageNoDeps = Html.component({
  events: InviteEventsSchema,
  message: InviteMessageSchema,
  model: InvitePageModelSchema,
  name: "InvitePage",
  props: InvitePagePropsSchema,
  queries: {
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
  init: () => ({ notice: "" }),
  update: {
    AcceptFailed: ($, { message }) => $.evolve({ notice: message }),
    AcceptSucceeded: ($) => $.emit(InviteEventsSchema.Accepted()),
    ClickedAccept: ($) => {
      const { token } = $.props;

      return token === null
        ? $.model
        : $.run(
            AcceptInvite.make({ token }).pipe(
              Command.match({
                onFailure: (error: AccessApiFailure) =>
                  InviteMessageSchema.AcceptFailed({
                    message: error.message,
                  }),
                onSuccess: () => InviteMessageSchema.AcceptSucceeded(),
              })
            )
          );
    },
    ClickedSignIn: ($) =>
      $.emit(
        InviteEventsSchema.RequestedSignIn({ token: $.props.token ?? "" })
      ),
  },
  view(h, model) {
    const preview = AsyncResult.isSuccess(h.queries.preview)
      ? h.queries.preview.value
      : null;

    const signedIn = AsyncResult.isSuccess(h.queries.session)
      ? h.queries.session.value
      : false;

    const failed = AsyncResult.isFailure(h.queries.preview);
    let bodyText = "Loading…";

    if (h.props.token === null || failed) {
      bodyText = "This invite is not valid.";
    } else if (preview !== null && preview.status !== "pending") {
      bodyText = statusMessage(preview.status);
    }

    const pending = preview?.status === "pending";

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
        Card(h, { class: "min-w-0 gap-0 py-0" }).children(
          CardContent(h, { class: "px-0 py-1.5" }).children(
            pending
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
        ),
        pending && signedIn
          ? h.button
              .id("accept-invite-btn")
              .attr("type", "button")
              .class(
                "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
              )
              .on("click", InviteMessageSchema.ClickedAccept())
              .children("Accept invite")
          : h.span.class("hidden"),
        pending && !signedIn
          ? h.button
              .id("invite-sign-in-btn")
              .attr("type", "button")
              .class(
                "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
              )
              .on("click", InviteMessageSchema.ClickedSignIn())
              .children("Sign in to accept")
          : h.span.class("hidden"),
        model.notice === ""
          ? h.p.class("hidden")
          : h.p
              .attr("role", "alert")
              .class("ml-5 text-sm text-destructive")
              .children(model.notice)
      );
  },
});

export const InvitePage = InvitePageNoDeps.pipe(
  Component.provide(AcceptInvite.layer)
);
