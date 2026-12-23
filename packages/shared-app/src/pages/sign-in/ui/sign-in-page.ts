import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AuthFailureReasonSchema } from "../../../shared/auth/index.ts";
import { APP_TITLE, Card, CardContent } from "../../../shared/ui/index.ts";
import { Authenticate, AuthModeSchema } from "./authenticate.ts";

export const SignInPagePropsSchema = Schema.Struct({
  authError: Schema.String,
  authMode: AuthModeSchema,
  email: Schema.String,
  password: Schema.Redacted(Schema.String),
});

export type SignInPageProps = typeof SignInPagePropsSchema.Type;

export const SignInPageModelSchema = Schema.Struct({});

export type SignInPageModel = typeof SignInPageModelSchema.Type;

export const SignInPageEventsSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  EmailUpdated: { value: Schema.String },
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  SelectedAuthMode: { mode: AuthModeSchema },
});

export type SignInPageEvent = typeof SignInPageEventsSchema.Type;

export const SignInPageMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  AuthenticationFailed: { reason: AuthFailureReasonSchema },
  ClickedAuthenticate: {},
  EmailUpdated: { value: Schema.String },
  PasswordUpdated: { value: Schema.Redacted(Schema.String) },
  SelectedAuthMode: { mode: AuthModeSchema },
});

export type SignInPageMessage = typeof SignInPageMessageSchema.Type;

export const SignInPageNoDeps = Html.component({
  events: SignInPageEventsSchema,
  message: SignInPageMessageSchema,
  model: SignInPageModelSchema,
  name: "SignInPage",
  props: SignInPagePropsSchema,
}).make({
  init: () => ({}),
  update: {
    Authenticated: ($) => $.emit(SignInPageEventsSchema.Authenticated()),
    AuthenticationFailed: ($, { reason }) =>
      $.emit(SignInPageEventsSchema.AuthenticationFailed({ reason })),
    ClickedAuthenticate: ($) =>
      $.run(
        Authenticate.make({
          email: $.props.email,
          mode: $.props.authMode,
          password: $.props.password,
        }).pipe(
          Command.match({
            onFailure: (error) =>
              SignInPageMessageSchema.AuthenticationFailed({
                reason: error.reason,
              }),
            onSuccess: () => SignInPageMessageSchema.Authenticated(),
          })
        )
      ),
    EmailUpdated: ($, { value }) =>
      $.emit(SignInPageEventsSchema.EmailUpdated({ value })),
    PasswordUpdated: ($, { value }) =>
      $.emit(SignInPageEventsSchema.PasswordUpdated({ value })),
    SelectedAuthMode: ($, { mode }) =>
      $.emit(SignInPageEventsSchema.SelectedAuthMode({ mode })),
  },
  view(h) {
    return h.main
      .class(
        "grid grid-cols-1 items-start gap-4 w-full max-w-md mx-auto p-4 pb-24 md:pt-12 landscape:max-lg:max-w-3xl landscape:max-lg:grid-cols-2 landscape:max-lg:pt-4 landscape:max-lg:pb-6 bg-background text-foreground"
      )
      .children(
        h.section
          .class("ep-hero-banner flex flex-col gap-3 p-5 rounded-2xl")
          .children(
            h.h1.class("text-2xl font-bold").children(APP_TITLE),
            h.p
              .class("ep-hero-subtitle text-sm")
              .children("Sign in to sync tasks across devices.")
          ),
        Card(h, { class: "min-w-0" }).children(
          CardContent(h).children(
            h.div.class("flex flex-col gap-4").children(
              h.div.class("flex flex-row gap-2").children(
                h.button
                  .id("auth-mode-sign-in")
                  .attr("type", "button")
                  .attr("data-active", String(h.props.authMode === "sign-in"))
                  .class(
                    `${h.props.authMode === "sign-in" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"} min-h-11 px-3 py-2 rounded-lg text-xs font-semibold`
                  )
                  .on(
                    "click",
                    SignInPageMessageSchema.SelectedAuthMode({
                      mode: "sign-in",
                    })
                  )
                  .children("Sign in"),
                h.button
                  .id("auth-mode-sign-up")
                  .attr("type", "button")
                  .attr("data-active", String(h.props.authMode === "sign-up"))
                  .class(
                    `${h.props.authMode === "sign-up" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"} min-h-11 px-3 py-2 rounded-lg text-xs font-semibold`
                  )
                  .on(
                    "click",
                    SignInPageMessageSchema.SelectedAuthMode({
                      mode: "sign-up",
                    })
                  )
                  .children("Sign up")
              ),
              h.form
                .class("flex flex-col gap-4")
                .on("submit", SignInPageMessageSchema.ClickedAuthenticate())
                .children(
                  h.div.class("flex flex-col gap-1.5").children(
                    h.label
                      .attr("for", "email-input")
                      .class("text-xs font-semibold text-muted-foreground")
                      .children("Email"),
                    h.input
                      .id("email-input")
                      .attr("aria-label", "Email")
                      .attr("name", "email")
                      .attr("type", "email")
                      .attr("autocomplete", "email")
                      .attr("placeholder", "you@example.com")
                      .class(
                        "h-11 w-full px-3 py-2.5 rounded-xl bg-background text-foreground border border-border text-sm"
                      )
                      .value(h.props.email)
                      .on("input", ({ value }) =>
                        SignInPageMessageSchema.EmailUpdated({ value })
                      )
                  ),
                  h.div.class("flex flex-col gap-1.5").children(
                    h.label
                      .attr("for", "password-input")
                      .class("text-xs font-semibold text-muted-foreground")
                      .children("Password"),
                    h.input
                      .id("password-input")
                      .attr("name", "password")
                      .attr("type", "password")
                      .attr(
                        "autocomplete",
                        h.props.authMode === "sign-in"
                          ? "current-password"
                          : "new-password"
                      )
                      .attr("placeholder", "Password")
                      .class(
                        "h-11 w-full px-3 py-2.5 rounded-xl bg-background text-foreground border border-border text-sm"
                      )
                      .value(Redacted.value(h.props.password))
                      .on("input", ({ value }) =>
                        SignInPageMessageSchema.PasswordUpdated({
                          value: Redacted.make(value),
                        })
                      )
                  ),
                  h.props.authError === ""
                    ? h.p
                        .class("text-xs text-muted-foreground")
                        .children(
                          h.props.authMode === "sign-in"
                            ? "Use your existing account."
                            : "Create an account with your email and password."
                        )
                    : h.p
                        .id("auth-error")
                        .attr("role", "alert")
                        .class("text-xs text-red-500")
                        .children(h.props.authError),
                  h.button
                    .id("submit-auth-btn")
                    .attr("type", "submit")
                    .class(
                      "min-h-11 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                    )
                    .children("Continue")
                )
            )
          )
        )
      );
  },
});

export const SignInPage = SignInPageNoDeps.pipe(
  Component.provide(Authenticate.layer)
);
