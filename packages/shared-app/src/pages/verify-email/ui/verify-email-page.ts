import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";

import { AuthMark } from "../../../shared/auth/index.ts";
import { Page, PageTitle } from "../../../shared/ui/blocks/index.ts";
import { VerifyEmailQuery } from "./verify-email-query.ts";

export const VerifyEmailPagePropsSchema = Schema.Struct({
  token: Schema.NullOr(Schema.String),
});

export type VerifyEmailPageProps = typeof VerifyEmailPagePropsSchema.Type;

export const VerifyEmailPageModelSchema = Schema.Struct({});

export type VerifyEmailPageModel = typeof VerifyEmailPageModelSchema.Type;

export const VerifyEmailEventsSchema = UiSchema.TaggedEnum({
  RequestedSignIn: {},
});

export type VerifyEmailPageEvent = typeof VerifyEmailEventsSchema.Type;

export const VerifyEmailMessageSchema = UiSchema.TaggedEnum({
  ClickedSignIn: {},
});

export type VerifyEmailPageMessage = typeof VerifyEmailMessageSchema.Type;

export const VerifyEmailPageNoDeps = Html.component({
  events: VerifyEmailEventsSchema,
  message: VerifyEmailMessageSchema,
  model: VerifyEmailPageModelSchema,
  name: "VerifyEmailPage",
  props: VerifyEmailPagePropsSchema,
  queries: {
    verification: {
      args: ({ props }) => ({ token: props.token ?? "" }),
      query: VerifyEmailQuery,
    },
  },
}).make({
  init: () => ({}),
  update: {
    ClickedSignIn: ($) => $.emit(VerifyEmailEventsSchema.RequestedSignIn()),
  },
  view(h) {
    const result = h.queries.verification;
    const tokenMissing = h.props.token === null || h.props.token === "";

    let body = "";
    let statusRole: "status" | "alert" = "status";

    if (tokenMissing) {
      body = "This link is missing its verification token.";
      statusRole = "alert";
    } else if (AsyncResult.isSuccess(result)) {
      body = "Your email is verified.";
    } else if (AsyncResult.isFailure(result)) {
      body = "It has expired or was already used.";
      statusRole = "alert";
    }

    const status = h.p
      .attr("role", statusRole)
      .class("text-base text-muted-foreground")
      .children(body === "" ? "Verifying your email…" : body);

    const layout = (
      mark: Html.Element<
        VerifyEmailPageMessage,
        never,
        Html.EventsOf<"div">,
        HTMLDivElement,
        "div"
      >,
      title: Html.Element<
        VerifyEmailPageMessage,
        never,
        Html.EventsOf<"h1">,
        HTMLHeadingElement,
        "h1"
      >
    ) =>
      Page(h).children(
        mark,
        h.div.class("flex flex-col gap-5").children(
          h.div.class("flex flex-col gap-2").children(title, status),
          Button(h, {
            class: "w-full",
            onPress: VerifyEmailMessageSchema.ClickedSignIn(),
            size: "touch-lg",
          }).children("Continue to sign in")
        )
      );

    if (tokenMissing) {
      return layout(
        AuthMark(h, "warn"),
        PageTitle(h, "This link no longer works")
      );
    }

    if (AsyncResult.isSuccess(result)) {
      return layout(AuthMark(h, "brand"), PageTitle(h, "Email verified"));
    }

    if (AsyncResult.isFailure(result)) {
      return layout(
        AuthMark(h, "warn"),
        PageTitle(h, "This link no longer works")
      );
    }

    return layout(AuthMark(h, "mail"), PageTitle(h, "Verifying your email"));
  },
});

export const VerifyEmailPage = VerifyEmailPageNoDeps;
