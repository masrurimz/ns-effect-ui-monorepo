import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Check, LogOut, MailWarning } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Switch } from "#ui/switch";

import { ResendVerification } from "../../../features/resend-verification/index.ts";
import { SwitchWorkspace, WorkspacesQuery } from "../../../shared/api/index.ts";
import type { WorkspacesView } from "../../../shared/api/index.ts";
import { CurrentUserQuery, SignOut } from "../../../shared/auth/index.ts";
import type { SessionUser } from "../../../shared/auth/index.ts";
import { FetchSnapshot } from "../../../shared/device/index.ts";
import {
  GroupedSeparator,
  LucideIcon,
  Page,
  roleLabel,
  RowText,
} from "../../../shared/ui/blocks/index.ts";

export const AccountPageModelSchema = Schema.Struct({
  error: Schema.String,
  notice: Schema.String,
});

export const AccountSectionSchema = Schema.Literals([
  "profile",
  "settings",
  "workspaces",
]);

export type AccountSection = typeof AccountSectionSchema.Type;

export const AccountEventsSchema = UiSchema.TaggedEnum({
  RequestedMembers: {},
  SignedOut: {},
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
});

export const AccountMessageSchema = UiSchema.TaggedEnum({
  ClickedMembers: {},
  ClickedResend: {},
  ClickedSignOut: {},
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
  h.div
    .class(
      "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
    )
    .children(
      RowText(h, { detail: options.detail, title: options.title }),
      h.div.class("flex min-h-11 shrink-0 items-center").children(
        Switch(h, {
          onToggle: ({ checked }) => options.onToggle(checked),
          props: { checked: options.checked, name: options.id },
        })
          .id(options.id)
          .attr("aria-label", options.title)
      )
    );

const initialsFor = (name: string): string =>
  Arr.join(
    Arr.map(
      Arr.take(
        Arr.filter(Str.split(Str.trim(name), /\s+/u), (word) => word !== ""),
        2
      ),
      (word) => Str.toUpperCase(word[0] ?? "")
    ),
    ""
  );

const ProfileCard = (
  h: Html.H<AccountPageMessage>,
  user: SessionUser | null,
  failed: boolean
) => {
  const pending = failed ? "Could not load. Reload the page." : "Loading…";

  return Card(h, { size: "list" }).children(
    h.div
      .class(
        "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
      )
      .children(
        user === null
          ? RowText(h, { detail: null, title: pending })
          : h.div
              .class("flex min-w-0 flex-1 flex-row flex-wrap items-center gap-3")
              .children(
                h.div
                  .class(
                    "flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-foreground"
                  )
                  .children(initialsFor(user.name)),
                RowText(h, { detail: user.email, title: user.name })
              )
      ),
    user === null || user.emailVerified ? null : GroupedSeparator(h),
    user === null || user.emailVerified
      ? null
      : h.div
          .class(
            "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
          )
          .children(
            LucideIcon(h, {
              class: "size-5 shrink-0 text-destructive",
              icon: MailWarning,
            }),
            RowText(h, {
              detail: "We sent a link to your inbox",
              title: "Confirm your email",
            }),
            Button(h, {
              onPress: AccountMessageSchema.ClickedResend(),
              size: "touch",
              variant: "secondary",
            })
              .id("resend-verification-btn")
              .children("Resend")
          )
  );
};

const WorkspacesNotice = (h: Html.H<AccountPageMessage>, title: string) =>
  Card(h, { size: "list" }).children(
    h.div
      .class("flex min-h-15 min-w-0 flex-row items-center px-4 py-2")
      .children(RowText(h, { detail: null, title }))
  );

const WorkspacesCard = (h: Html.H<AccountPageMessage>, view: WorkspacesView) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(view.workspaces, (workspace, index) => {
      const isCurrent = workspace.tenantId === view.currentTenantId;

      const row = Button(h, {
        onPress: AccountMessageSchema.ClickedWorkspace({
          tenantId: workspace.tenantId,
        }),
        size: "touch-row",
        variant: "option",
      })
        .id(`workspace-${workspace.tenantId}`)
        .attr("aria-label", `Switch to ${workspace.name}`)
        .children(
          RowText(h, {
            detail: roleLabel(workspace.roleKey),
            title: workspace.name,
          }),
          isCurrent
            ? LucideIcon(h, {
                class: "text-foreground size-5 shrink-0",
                icon: Check,
              })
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
    section: AccountSectionSchema,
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
    const vibrates =
      AsyncResult.isSuccess(h.queries.snapshot) &&
      h.queries.snapshot.value.isNative;

    const { section } = h.props;

    if (section === "workspaces") {
      return Page(h, {
        action: h.div.class("flex shrink-0").children(
          Button(h, {
            onPress: AccountMessageSchema.ClickedMembers(),
            size: "touch",
            variant: "secondary",
          })
            .id("members-btn")
            .children("Members")
        ),
        title: "Workspaces",
      }).children(
        AsyncResult.match(h.queries.workspaces, {
          onFailure: () =>
            WorkspacesNotice(h, "Could not load workspaces. Reload the page."),
          onInitial: () => WorkspacesNotice(h, "Loading workspaces…"),
          onSuccess: ({ value }) => WorkspacesCard(h, value),
        }),
        h.p
          .attr("role", "alert")
          .class("m-0 text-sm text-destructive")
          .children(model.error === "" ? null : model.error),
        h.p
          .attr("role", "status")
          .class("m-0 text-sm text-muted-foreground")
          .children(model.notice === "" ? null : model.notice)
      );
    }

    if (section === "settings") {
      return Page(h, { title: "Settings" }).children(
        Card(h, { size: "list" }).children(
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
      );
    }

    return Page(h, { title: "Profile" }).children(
      AsyncResult.match(h.queries.currentUser, {
        onFailure: () => ProfileCard(h, null, true),
        onInitial: () => ProfileCard(h, null, false),
        onSuccess: ({ value }) => ProfileCard(h, value, false),
      }),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground")
        .children(model.notice === "" ? null : model.notice),
      Card(h, { size: "list" }).children(
        Button(h, {
          onPress: AccountMessageSchema.ClickedSignOut(),
          size: "touch-row",
          variant: "option",
        })
          .id("sign-out-btn")
          .children(
            LucideIcon(h, {
              class: "size-5 shrink-0 text-destructive",
              icon: LogOut,
            }),
            h.span.class("font-semibold text-destructive").children("Sign out")
          )
      )
    );
  },
});
