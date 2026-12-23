import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import {
  APP_TITLE,
  Card,
  CardContent,
  GroupedSeparator,
  groupedRowClass,
} from "../../../shared/ui/index.ts";
import { ResendVerification } from "./resend-verification.ts";
import { SignOut } from "./sign-out.ts";

export const AccountPageModelSchema = Schema.Struct({
  notice: Schema.String,
});

export type AccountPageModel = typeof AccountPageModelSchema.Type;

export const AccountEventsSchema = UiSchema.TaggedEnum({
  RequestedTasks: {},
  SignedOut: {},
});

export type AccountPageEvent = typeof AccountEventsSchema.Type;

export const AccountMessageSchema = UiSchema.TaggedEnum({
  ClickedResend: {},
  ClickedSignOut: {},
  ClickedTasks: {},
  ResendFailed: {},
  ResendSucceeded: {},
  SignOutSucceeded: {},
});

export type AccountPageMessage = typeof AccountMessageSchema.Type;

export const AccountPageNoDeps = Html.component({
  events: AccountEventsSchema,
  message: AccountMessageSchema,
  model: AccountPageModelSchema,
  name: "AccountPage",
  props: Schema.Struct({}),
  queries: {
    currentUser: {
      args: () => ({ cycle: 0 }),
      query: CurrentUserQuery,
    },
  },
}).make({
  init: () => ({ notice: "" }),
  update: {
    ClickedResend: ($) => {
      const user = AsyncResult.isSuccess($.queries.currentUser)
        ? $.queries.currentUser.value
        : null;

      return user === null
        ? $.model
        : $.run(
            ResendVerification.make({ email: user.email }).pipe(
              Command.match({
                onFailure: () => AccountMessageSchema.ResendFailed(),
                onSuccess: () => AccountMessageSchema.ResendSucceeded(),
              })
            )
          );
    },
    ClickedSignOut: ($) =>
      $.run(
        SignOut.make({}).pipe(
          Command.match({
            onFailure: () => AccountMessageSchema.SignOutSucceeded(),
            onSuccess: () => AccountMessageSchema.SignOutSucceeded(),
          })
        )
      ),
    ClickedTasks: ($) => $.emit(AccountEventsSchema.RequestedTasks()),
    ResendFailed: ($) =>
      $.evolve({ notice: "Could not send the email. Try again." }),
    ResendSucceeded: ($) => $.evolve({ notice: "Verification email sent." }),
    SignOutSucceeded: ($) => $.emit(AccountEventsSchema.SignedOut()),
  },
  view(h, model) {
    const user = AsyncResult.isSuccess(h.queries.currentUser)
      ? h.queries.currentUser.value
      : null;

    let statusText = "Loading…";

    if (user !== null) {
      statusText = user.emailVerified ? "Verified" : "Not verified";
    }

    return h.main
      .class(
        "grid grid-cols-1 items-start gap-4 w-full max-w-md mx-auto p-4 pb-24 md:pt-12 bg-background text-foreground"
      )
      .children(
        h.section
          .class("ep-hero-banner flex flex-col gap-3 p-5 rounded-2xl")
          .children(
            h.h1.class("text-2xl font-bold").children(APP_TITLE),
            h.p.class("ep-hero-subtitle text-sm").children("Your account.")
          ),
        h.h2.class("ml-1 text-lg font-semibold").children("Account"),
        Card(h, { class: "min-w-0 gap-0 py-0" }).children(
          CardContent(h, { class: "px-0 py-1.5" }).children(
            h.div
              .class(`${groupedRowClass} py-3`)
              .children(
                h.div
                  .class("flex flex-col flex-1 min-w-0")
                  .children(
                    h.p.class("text-sm font-semibold").children("Email"),
                    h.p
                      .class("text-xs text-muted-foreground")
                      .children(user?.email ?? "…")
                  )
              ),
            GroupedSeparator(h),
            h.div
              .class(`${groupedRowClass} py-3`)
              .children(
                h.div
                  .class("flex flex-col flex-1 min-w-0")
                  .children(
                    h.p.class("text-sm font-semibold").children("Email status"),
                    h.p
                      .class("text-xs text-muted-foreground")
                      .children(statusText)
                  ),
                user !== null && !user.emailVerified
                  ? h.button
                      .id("resend-verification-btn")
                      .attr("type", "button")
                      .class(
                        "min-h-11 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                      )
                      .on("click", AccountMessageSchema.ClickedResend())
                      .children("Resend")
                  : h.span.class("hidden")
              ),
            GroupedSeparator(h),
            h.div
              .class(`${groupedRowClass} py-3`)
              .children(
                h.button
                  .id("sign-out-btn")
                  .attr("type", "button")
                  .class(
                    "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                  )
                  .on("click", AccountMessageSchema.ClickedSignOut())
                  .children("Sign out")
              )
          )
        ),
        model.notice === ""
          ? h.p.class("hidden")
          : h.p
              .attr("role", "status")
              .class("text-xs text-muted-foreground")
              .children(model.notice),
        h.button
          .attr("type", "button")
          .class("text-xs text-primary underline")
          .on("click", AccountMessageSchema.ClickedTasks())
          .children("Back to tasks")
      );
  },
});

export const AccountPage = AccountPageNoDeps.pipe(
  Component.provide(SignOut.layer),
  Component.provide(ResendVerification.layer)
);
