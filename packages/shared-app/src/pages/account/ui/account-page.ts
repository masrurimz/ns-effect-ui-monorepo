import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Switch as KitSwitch } from "effect/ui/kit";
import { Check } from "lucide";

import { Card } from "#ui/card";

import { SwitchWorkspace, WorkspacesQuery } from "../../../shared/api/index.ts";
import type { WorkspacesView } from "../../../shared/api/index.ts";
import { CurrentUserQuery, SignOut } from "../../../shared/auth/index.ts";
import type { SessionUser } from "../../../shared/auth/index.ts";
import { FetchSnapshot } from "../../../shared/device/index.ts";
import {
  BackButton,
  GroupedSeparator,
  LINK_BUTTON_CLASS,
  LucideIcon,
  PAGE_CARD_CLASS,
  PAGE_CLASS,
  PageTitle,
  roleLabel,
  RowText,
  SECONDARY_BUTTON_CLASS,
  SectionTitle,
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
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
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
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  WorkspaceSwitched: {},
  WorkspaceSwitchFailed: {},
});

export type AccountPageMessage = typeof AccountMessageSchema.Type;

const rowClass = "flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2";

const rowButtonClass = `${rowClass} w-full text-left outline-none hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset`;

const SettingRow = (
  h: Html.H<AccountPageMessage>,
  options: {
    readonly checked: boolean;
    readonly detail: string;
    readonly id: string;
    readonly onToggle: (checked: boolean) => AccountPageMessage;
    readonly title: string;
  }
) =>
  h.div.class(rowClass).children(
    RowText(h, options.title, options.detail),
    KitSwitch(h, {
      onToggle: ({ checked }) => options.onToggle(checked),
      props: { checked: options.checked, name: options.id },
      view: (parts) =>
        parts
          .root(
            h.button
              .id(options.id)
              .attr("aria-label", options.title)
              .class(
                "group/switch inline-flex min-h-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
              )
          )
          .children(
            h.div
              .class(
                "flex h-7 w-[46px] items-center justify-start rounded-full bg-input p-[3px] transition-colors duration-150 group-data-[checked]/switch:bg-brand"
              )
              .children(
                parts.thumb(
                  h.span.class(
                    "size-5.5 rounded-full bg-background shadow-sm transition-[translate,background-color] duration-150 data-[checked]:translate-x-4.5 data-[checked]:bg-brand-foreground dark:bg-foreground dark:data-[checked]:bg-brand-foreground"
                  )
                )
              )
          ),
    })
  );

const ProfileCard = (
  h: Html.H<AccountPageMessage>,
  user: SessionUser | null,
  failed: boolean
) => {
  const pending = failed ? "Could not load. Reload the page." : "Loading…";

  return Card(h, { class: PAGE_CARD_CLASS }).children(
    h.div
      .class(rowClass)
      .children(
        user === null
          ? RowText(h, pending, null)
          : RowText(h, user.name, user.email)
      ),
    user === null || user.emailVerified ? null : GroupedSeparator(h),
    user === null || user.emailVerified
      ? null
      : h.div
          .class(rowClass)
          .children(
            RowText(h, "Email not verified", "Check your inbox for the link"),
            h.button
              .id("resend-verification-btn")
              .attr("type", "button")
              .class(SECONDARY_BUTTON_CLASS)
              .on("click", AccountMessageSchema.ClickedResend())
              .children("Resend")
          )
  );
};

const WorkspacesCard = (h: Html.H<AccountPageMessage>, view: WorkspacesView) =>
  Card(h, { class: PAGE_CARD_CLASS }).children(
    Arr.flatMap(view.workspaces, (workspace, index) => {
      const isCurrent = workspace.tenantId === view.currentTenantId;

      const row = h.button
        .id(`workspace-${workspace.tenantId}`)
        .attr("type", "button")
        .attr("aria-label", `Switch to ${workspace.name}`)
        .class(rowButtonClass)
        .on(
          "click",
          AccountMessageSchema.ClickedWorkspace({
            tenantId: workspace.tenantId,
          })
        )
        .children(
          RowText(h, workspace.name, roleLabel(workspace.roleKey)),
          isCurrent
            ? LucideIcon(h, Check, "text-foreground size-5 shrink-0")
            : null
        );

      return [
        index === 0 ? null : GroupedSeparator(h),
        isCurrent ? row.attr("aria-current", "true") : row,
      ];
    })
  );

export const AccountPageNoDeps = Html.component({
  events: AccountEventsSchema,
  message: AccountMessageSchema,
  model: AccountPageModelSchema,
  name: "AccountPage",
  props: Schema.Struct({
    compactMode: Schema.Boolean,
    hapticsEnabled: Schema.Boolean,
  }),
  queries: {
    currentUser: {
      args: () => ({ cycle: 0 }),
      query: CurrentUserQuery,
    },
    snapshot: {
      args: () => ({ cycle: 0 }),
      query: FetchSnapshot,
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
    ToggledCompactMode: ($, { checked }) =>
      $.emit(AccountEventsSchema.ToggledCompactMode({ checked })),
    ToggledHaptics: ($, { checked }) =>
      $.emit(AccountEventsSchema.ToggledHaptics({ checked })),
    WorkspaceSwitched: ($) =>
      $.evolve({ error: "", notice: "Workspace switched." }),
    WorkspaceSwitchFailed: ($) =>
      $.evolve({ error: "Could not switch workspace. Try again." }),
  },
  view(h, model) {
    const user = AsyncResult.isSuccess(h.queries.currentUser)
      ? h.queries.currentUser.value
      : null;

    const workspaces = AsyncResult.isSuccess(h.queries.workspaces)
      ? h.queries.workspaces.value
      : null;

    const vibrates =
      AsyncResult.isSuccess(h.queries.snapshot) &&
      h.queries.snapshot.value.isNative;

    return h.main.class(PAGE_CLASS).children(
      h.header.class("flex flex-col items-start gap-3").children(
        BackButton(h, {
          id: "back-to-tasks-btn",
          label: "Back to tasks",
          onClick: AccountMessageSchema.ClickedTasks(),
        }),
        PageTitle(h, "Account")
      ),
      h.section
        .class("flex flex-col gap-3")
        .children(
          SectionTitle(h, "Profile"),
          ProfileCard(h, user, AsyncResult.isFailure(h.queries.currentUser)),
          model.notice === ""
            ? null
            : h.p
                .attr("role", "status")
                .class("m-0 text-sm text-muted-foreground")
                .children(model.notice)
        ),
      h.section
        .class("flex flex-col gap-3")
        .children(
          h.div
            .class("flex min-h-11 flex-row items-center justify-between gap-3")
            .children(
              SectionTitle(h, "Workspaces"),
              h.button
                .id("members-btn")
                .attr("type", "button")
                .class(LINK_BUTTON_CLASS)
                .on("click", AccountMessageSchema.ClickedMembers())
                .children("Members")
            ),
          workspaces === null ? null : WorkspacesCard(h, workspaces),
          model.error === ""
            ? null
            : h.p
                .attr("role", "alert")
                .class("m-0 text-sm text-destructive")
                .children(model.error)
        ),
      h.section.class("flex flex-col gap-3").children(
        SectionTitle(h, "Settings"),
        Card(h, { class: PAGE_CARD_CLASS }).children(
          vibrates
            ? SettingRow(h, {
                checked: h.props.hapticsEnabled,
                detail: "Vibrate when you tap",
                id: "switch-haptics",
                onToggle: (checked) =>
                  AccountMessageSchema.ToggledHaptics({ checked }),
                title: "Haptics",
              })
            : null,
          vibrates ? GroupedSeparator(h) : null,
          SettingRow(h, {
            checked: h.props.compactMode,
            detail: "Show more tasks at once",
            id: "switch-compact",
            onToggle: (checked) =>
              AccountMessageSchema.ToggledCompactMode({ checked }),
            title: "Compact list",
          })
        )
      ),
      Card(h, { class: PAGE_CARD_CLASS }).children(
        h.button
          .id("sign-out-btn")
          .attr("type", "button")
          .class(`${rowButtonClass} text-[15px] font-semibold text-destructive`)
          .on("click", AccountMessageSchema.ClickedSignOut())
          .children("Sign out")
      )
    );
  },
});

export const AccountPage = AccountPageNoDeps.pipe(
  Component.provide(SignOut.layer),
  Component.provide(ResendVerification.layer),
  Component.provide(SwitchWorkspace.layer)
);
