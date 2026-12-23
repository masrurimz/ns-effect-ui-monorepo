import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Check } from "lucide";

import { SwitchWorkspace, WorkspacesQuery } from "../../../shared/api/index.ts";
import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import { SignOut } from "../../../shared/auth/index.ts";
import {
  APP_TITLE,
  Card,
  CardContent,
  GroupedSeparator,
  LucideIcon,
  groupedRowClass,
  roleLabel,
} from "../../../shared/ui/index.ts";
import { ResendVerification } from "./resend-verification.ts";

export const AccountPageModelSchema = Schema.Struct({
  error: Schema.String,
  notice: Schema.String,
});

export type AccountPageModel = typeof AccountPageModelSchema.Type;

export const AccountEventsSchema = UiSchema.TaggedEnum({
  RequestedMembers: {},
  RequestedTasks: {},
  SignedOut: {},
});

export type AccountPageEvent = typeof AccountEventsSchema.Type;

export const AccountMessageSchema = UiSchema.TaggedEnum({
  ClickedMembers: {},
  ClickedResend: {},
  ClickedSignOut: {},
  ClickedTasks: {},
  ClickedWorkspace: { tenantId: Schema.String },
  ResendFailed: {},
  ResendSucceeded: {},
  SignOutSucceeded: {},
  WorkspaceSwitched: {},
  WorkspaceSwitchFailed: {},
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
    workspaces: {
      args: () => ({ cycle: 0 }),
      query: WorkspacesQuery,
    },
  },
}).make({
  init: () => ({ error: "", notice: "" }),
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
    ClickedMembers: ($) => $.emit(AccountEventsSchema.RequestedMembers()),
    ClickedTasks: ($) => $.emit(AccountEventsSchema.RequestedTasks()),
    ClickedWorkspace: ($, { tenantId }) => {
      const current = AsyncResult.isSuccess($.queries.workspaces)
        ? $.queries.workspaces.value.currentTenantId
        : null;

      if (current === tenantId) {
        return $.model;
      }

      return $.run(
        SwitchWorkspace.make({ tenantId }).pipe(
          Command.match({
            onFailure: () => AccountMessageSchema.WorkspaceSwitchFailed(),
            onSuccess: () => AccountMessageSchema.WorkspaceSwitched(),
          })
        )
      );
    },
    ResendFailed: ($) =>
      $.evolve({ notice: "Could not send the email. Try again." }),
    ResendSucceeded: ($) => $.evolve({ notice: "Verification email sent." }),
    SignOutSucceeded: ($) => $.emit(AccountEventsSchema.SignedOut()),
    WorkspaceSwitched: ($) =>
      $.evolve({ error: "", notice: "Workspace switched." }),
    WorkspaceSwitchFailed: ($) =>
      $.evolve({ error: "Could not switch workspace. Try again." }),
  },
  view(h, model) {
    const user = AsyncResult.isSuccess(h.queries.currentUser)
      ? h.queries.currentUser.value
      : null;

    const failed = AsyncResult.isFailure(h.queries.currentUser);

    const workspacesView = AsyncResult.isSuccess(h.queries.workspaces)
      ? h.queries.workspaces.value
      : null;

    const workspaces = workspacesView?.workspaces ?? [];
    const currentTenantId = workspacesView?.currentTenantId ?? null;

    let statusText = failed ? "Could not load. Reload the page." : "Loading…";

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
        h.h2.class("ml-5 text-lg font-semibold").children("Account"),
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
                        "min-h-11 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold"
                      )
                      .on("click", AccountMessageSchema.ClickedResend())
                      .children("Resend")
                  : h.span.class("hidden")
              ),
            GroupedSeparator(h),
            h.button
              .id("members-btn")
              .attr("type", "button")
              .class(
                "flex w-full min-h-12 items-center px-5 text-left text-sm font-semibold"
              )
              .on("click", AccountMessageSchema.ClickedMembers())
              .children("Members"),
            GroupedSeparator(h),
            h.button
              .id("sign-out-btn")
              .attr("type", "button")
              .class(
                "flex w-full min-h-12 items-center px-5 text-left text-sm font-semibold text-destructive"
              )
              .on("click", AccountMessageSchema.ClickedSignOut())
              .children("Sign out")
          )
        ),
        workspaces.length >= 2
          ? [
              h.h2.class("ml-5 text-lg font-semibold").children("Workspaces"),
              Card(h, { class: "min-w-0 gap-0 py-0" }).children(
                CardContent(h, { class: "px-0 py-1.5" }).children(
                  workspaces.flatMap((workspace, index) => {
                    const isCurrent = workspace.tenantId === currentTenantId;

                    const row = h.button
                      .id(`workspace-${workspace.tenantId}`)
                      .attr("type", "button")
                      .attr("aria-label", `Switch to ${workspace.name}`)
                      .class("flex w-full min-h-12 items-center px-5 text-left")
                      .on(
                        "click",
                        AccountMessageSchema.ClickedWorkspace({
                          tenantId: workspace.tenantId,
                        })
                      )
                      .children(
                        h.span
                          .class("flex flex-col flex-1 min-w-0")
                          .children(
                            h.span
                              .class("text-sm font-semibold truncate")
                              .children(workspace.name),
                            h.span
                              .class("text-xs text-muted-foreground")
                              .children(roleLabel(workspace.roleKey))
                          ),
                        isCurrent
                          ? LucideIcon(
                              h,
                              Check,
                              "text-foreground size-4 shrink-0"
                            )
                          : h.span.class("size-4 shrink-0")
                      );

                    return [
                      ...(index === 0 ? [] : [GroupedSeparator(h)]),
                      isCurrent ? row.attr("aria-current", "true") : row,
                    ];
                  })
                )
              ),
            ]
          : h.span.class("hidden"),
        model.error === ""
          ? h.p.class("hidden")
          : h.p
              .attr("role", "alert")
              .class("ml-5 text-sm text-destructive")
              .children(model.error),
        model.notice === ""
          ? h.p.class("hidden")
          : h.p
              .attr("role", "status")
              .class("ml-5 text-xs text-muted-foreground")
              .children(model.notice),
        h.button
          .attr("type", "button")
          .class("min-h-11 text-xs text-primary underline")
          .on("click", AccountMessageSchema.ClickedTasks())
          .children("Back to tasks")
      );
  },
});

export const AccountPage = AccountPageNoDeps.pipe(
  Component.provide(SignOut.layer),
  Component.provide(ResendVerification.layer),
  Component.provide(SwitchWorkspace.layer)
);
