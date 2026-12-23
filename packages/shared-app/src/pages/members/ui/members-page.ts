import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  MembersQuery,
  PendingInvitesQuery,
} from "../../../shared/api/index.ts";
import { watchInsets, watchKeyboard } from "../../../shared/device/index.ts";
import {
  Card,
  CardContent,
  FIELD_CLASS,
  FIELD_LABEL_CLASS,
  GroupedSeparator,
  PickerSelect,
  groupedRowClass,
} from "../../../shared/ui/index.ts";
import { InviteMember } from "./invite-member.ts";
import { RevokeInvite } from "./revoke-invite.ts";

export const MembersPageModelSchema = Schema.Struct({
  email: Schema.String,
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  keyboardHeight: Schema.Finite,
  notice: Schema.String,
  roleKey: Schema.String,
  roleOpen: Schema.Boolean,
});

export type MembersPageModel = typeof MembersPageModelSchema.Type;

export const MembersEventsSchema = UiSchema.TaggedEnum({
  RequestedClose: {},
});

export type MembersPageEvent = typeof MembersEventsSchema.Type;

export const MembersMessageSchema = UiSchema.TaggedEnum({
  ClickedBack: {},
  ClickedInvite: {},
  ClickedRevoke: { id: Schema.String },
  EmailUpdated: { value: Schema.String },
  InsetsChanged: { bottom: Schema.Finite, top: Schema.Finite },
  InviteFailed: { message: Schema.String },
  InviteSucceeded: {},
  KeyboardChanged: { height: Schema.Finite, visible: Schema.Boolean },
  RequestedCloseRole: {},
  RequestedOpenRole: {},
  RevokeFailed: { message: Schema.String },
  RevokeSucceeded: {},
  RolePicked: { value: Schema.String },
});

export type MembersPageMessage = typeof MembersMessageSchema.Type;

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

export const MembersPageNoDeps = Html.component({
  events: MembersEventsSchema,
  message: MembersMessageSchema,
  model: MembersPageModelSchema,
  name: "MembersPage",
  props: Schema.Struct({}),
  queries: {
    members: {
      args: () => ({ cycle: 0 }),
      query: MembersQuery,
    },
    pendingInvites: {
      args: () => ({ cycle: 0 }),
      query: PendingInvitesQuery,
    },
  },
}).make({
  init: () => ({
    email: "",
    insetBottom: 0,
    insetTop: 0,
    keyboardHeight: 0,
    notice: "",
    roleKey: "member",
    roleOpen: false,
  }),
  subscriptions: () => [
    watchKeyboard((state) =>
      MembersMessageSchema.KeyboardChanged({
        height: state.height,
        visible: state.visible,
      })
    ),
    watchInsets((state) =>
      MembersMessageSchema.InsetsChanged({
        bottom: state.bottom,
        top: state.top,
      })
    ),
  ],
  update: {
    ClickedBack: ($) => $.emit(MembersEventsSchema.RequestedClose()),
    ClickedInvite: ($) => {
      const view = AsyncResult.isSuccess($.queries.members)
        ? $.queries.members.value
        : null;

      const roles = view?.assignableRoles ?? [];

      const roleKey = roles.includes($.model.roleKey)
        ? $.model.roleKey
        : (roles[0] ?? $.model.roleKey);

      return $.run(
        InviteMember.make({ email: $.model.email, roleKey }).pipe(
          Command.match({
            onFailure: (error: AccessApiFailure) =>
              MembersMessageSchema.InviteFailed({ message: error.message }),
            onSuccess: () => MembersMessageSchema.InviteSucceeded(),
          })
        )
      );
    },
    ClickedRevoke: ($, { id }) =>
      $.run(
        RevokeInvite.make({ id }).pipe(
          Command.match({
            onFailure: (error: AccessApiFailure) =>
              MembersMessageSchema.RevokeFailed({ message: error.message }),
            onSuccess: () => MembersMessageSchema.RevokeSucceeded(),
          })
        )
      ),
    EmailUpdated: ($, { value }) => $.evolve({ email: value }),
    InsetsChanged: ($, { bottom, top }) =>
      $.evolve({ insetBottom: bottom, insetTop: top }),
    InviteFailed: ($, { message }) => $.evolve({ notice: message }),
    InviteSucceeded: ($) => $.evolve({ email: "", notice: "Invite sent." }),
    KeyboardChanged: ($, { height }) => $.evolve({ keyboardHeight: height }),
    RequestedCloseRole: ($) => $.evolve({ roleOpen: false }),
    RequestedOpenRole: ($) => $.evolve({ roleOpen: true }),
    RevokeFailed: ($, { message }) => $.evolve({ notice: message }),
    RevokeSucceeded: ($) => $.evolve({ notice: "Invite revoked." }),
    RolePicked: ($, { value }) => $.evolve({ roleKey: value, roleOpen: false }),
  },
  view(h, model) {
    const view = AsyncResult.isSuccess(h.queries.members)
      ? h.queries.members.value
      : null;

    const members = view?.members ?? [];

    const pending = AsyncResult.isSuccess(h.queries.pendingInvites)
      ? h.queries.pendingInvites.value
      : [];

    const failed =
      AsyncResult.isFailure(h.queries.members) ||
      AsyncResult.isFailure(h.queries.pendingInvites);

    const roles = view?.assignableRoles ?? [];

    const roleKey = roles.includes(model.roleKey)
      ? model.roleKey
      : (roles[0] ?? model.roleKey);

    return h.main
      .class(
        "grid grid-cols-1 items-start gap-4 w-full max-w-md mx-auto p-4 pb-24 md:pt-12 bg-background text-foreground"
      )
      .children(
        h.h2.class("ml-5 text-lg font-semibold").children("Members"),
        failed
          ? h.p
              .attr("role", "alert")
              .class("ml-5 text-sm text-destructive")
              .children("Could not load members. Reload the page.")
          : h.span.class("hidden"),
        Card(h, { class: "min-w-0 gap-0 py-0" }).children(
          CardContent(h, { class: "px-0 py-1.5" }).children(
            members.flatMap((member, index) => [
              ...(index === 0 ? [] : [GroupedSeparator(h)]),
              h.div
                .class(`${groupedRowClass} min-h-12 py-3`)
                .children(
                  h.div
                    .class("flex flex-col flex-1 min-w-0")
                    .children(
                      h.p
                        .class("text-sm font-semibold truncate")
                        .children(member.name),
                      h.p
                        .class("text-xs text-muted-foreground truncate")
                        .children(member.email)
                    ),
                  h.p
                    .class("text-xs text-muted-foreground shrink-0")
                    .children(roleLabel(member.roleKey))
                ),
            ])
          )
        ),
        pending.length > 0
          ? [
              h.h2
                .class("ml-5 text-lg font-semibold")
                .children("Pending invites"),
              Card(h, { class: "min-w-0 gap-0 py-0" }).children(
                CardContent(h, { class: "px-0 py-1.5" }).children(
                  pending.flatMap((invite, index) => [
                    ...(index === 0 ? [] : [GroupedSeparator(h)]),
                    h.div.class(`${groupedRowClass} min-h-12 py-3`).children(
                      h.div
                        .class("flex flex-col flex-1 min-w-0")
                        .children(
                          h.p
                            .class("text-sm font-semibold truncate")
                            .children(invite.email)
                        ),
                      h.p
                        .class("text-xs text-muted-foreground shrink-0")
                        .children(roleLabel(invite.roleKey)),
                      h.button
                        .id(`revoke-invite-${invite.id}`)
                        .attr("type", "button")
                        .attr("aria-label", `Revoke invite for ${invite.email}`)
                        .class(
                          "min-h-11 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold shrink-0"
                        )
                        .on(
                          "click",
                          MembersMessageSchema.ClickedRevoke({
                            id: invite.id,
                          })
                        )
                        .children("Revoke")
                    ),
                  ])
                )
              ),
            ]
          : h.span.class("hidden"),
        view !== null && view.canInvite && roles.length > 0
          ? Card(h, { class: "min-w-0 gap-0 py-0" }).children(
              CardContent(h, { class: "px-5 py-4" }).children(
                h.div.class("flex flex-col gap-4").children(
                  h.div.class("flex flex-col gap-1.5").children(
                    h.label
                      .class(FIELD_LABEL_CLASS)
                      .attr("for", "invite-email-input")
                      .children("Email"),
                    h.input
                      .id("invite-email-input")
                      .attr("name", "email")
                      .attr("placeholder", "person@example.com")
                      .class(FIELD_CLASS)
                      .value(model.email)
                      .on("input", ({ value }) =>
                        MembersMessageSchema.EmailUpdated({ value })
                      )
                  ),
                  PickerSelect(h, {
                    id: "invite-role-select",
                    insetBottom: model.insetBottom,
                    items: roles.map((role) => ({
                      label: roleLabel(role),
                      value: role,
                    })),
                    keyboardHeight: model.keyboardHeight,
                    label: "Role",
                    onOpenChange: (open) =>
                      open
                        ? MembersMessageSchema.RequestedOpenRole()
                        : MembersMessageSchema.RequestedCloseRole(),
                    onPicked: (value) =>
                      MembersMessageSchema.RolePicked({ value }),
                    open: model.roleOpen,
                    placeholder: "Select role",
                    surface: "sheet",
                    value: roleKey,
                  }),
                  h.button
                    .id("send-invite-btn")
                    .attr("type", "button")
                    .class(
                      "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
                    )
                    .on("click", MembersMessageSchema.ClickedInvite())
                    .children("Send invite")
                )
              )
            )
          : h.span.class("hidden"),
        model.notice === ""
          ? h.p.class("hidden")
          : h.p
              .attr("role", "status")
              .class("ml-5 text-xs text-muted-foreground")
              .children(model.notice),
        h.button
          .attr("type", "button")
          .class("min-h-11 text-xs text-primary underline")
          .on("click", MembersMessageSchema.ClickedBack())
          .children("Back to account")
      );
  },
});

export const MembersPage = MembersPageNoDeps.pipe(
  Component.provide(InviteMember.layer),
  Component.provide(RevokeInvite.layer)
);
