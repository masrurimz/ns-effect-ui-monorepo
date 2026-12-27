import type { InviteRole } from "@ns-effect-ui/contracts";
import { InviteRoleSchema } from "@ns-effect-ui/contracts";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "#ui/button";
import { Card } from "#ui/card";

import type { AccessApiFailure } from "../../../shared/api/index.ts";
import {
  MembersQuery,
  PendingInvitesQuery,
} from "../../../shared/api/index.ts";
import {
  FetchSnapshot,
  browserViewport,
  watchInsets,
  watchKeyboard,
} from "../../../shared/device/index.ts";
import {
  BackButton,
  GroupedSeparator,
  Page,
  PageTitle,
  PickerSelect,
  pickerSurface,
  roleLabel,
  RowText,
  SectionTitle,
  TextField,
} from "../../../shared/ui/blocks/index.ts";
import type { PickerSurfaceKind } from "../../../shared/ui/blocks/index.ts";
import { InviteMember } from "./invite-member.ts";
import { RevokeInvite } from "./revoke-invite.ts";

export const MembersPageModelSchema = Schema.Struct({
  busy: Schema.Boolean,
  email: Schema.String,
  error: Schema.String,
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  keyboardHeight: Schema.Finite,
  notice: Schema.String,
  roleKey: InviteRoleSchema,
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

interface MemberRow {
  readonly email: string;
  readonly name: string;
  readonly roleKey: string;
}

interface PendingRow {
  readonly email: string;
  readonly id: string;
  readonly roleKey: string;
}

const successOr = <A, E>(
  result: AsyncResult.AsyncResult<A, E>,
  fallback: A
): A => Option.getOrElse(AsyncResult.value(result), () => fallback);

const membersSurface = (
  snapshot:
    | {
        readonly isNative: boolean;
        readonly pointerCoarse: boolean;
        readonly width: number;
      }
    | undefined
) => {
  const viewport = snapshot ?? browserViewport();

  return pickerSurface({
    host: snapshot?.isNative === true ? "device" : "web",
    pointer: viewport.pointerCoarse ? "coarse" : "fine",
    width: viewport.width,
  });
};

const decodeRole = (value: string): InviteRole | undefined =>
  Option.getOrUndefined(Schema.decodeUnknownOption(InviteRoleSchema)(value));

const assignableRoles = (roles: readonly string[]): readonly InviteRole[] =>
  Arr.flatMap(roles, (role) => {
    const decoded = decodeRole(role);

    return decoded === undefined ? [] : [decoded];
  });

const pickRole = (roles: readonly InviteRole[], current: InviteRole) =>
  roles.includes(current) ? current : (roles[0] ?? current);

const membersSections = (input: {
  readonly canInvite: boolean;
  readonly pendingCount: number;
  readonly roleCount: number;
}) => ({
  showForm: input.canInvite && input.roleCount > 0,
  showPending: input.pendingCount > 0 && input.canInvite,
});

const MembersCard = (
  h: Html.H<MembersPageMessage>,
  members: readonly MemberRow[]
) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(members, (member, index) => [
      index === 0 ? null : GroupedSeparator(h),
      h.div
        .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
        .children(
          RowText(h, {
            detail: member.name === member.email ? null : member.email,
            title: member.name,
          }),
          h.p
            .class("m-0 shrink-0 text-sm text-muted-foreground")
            .children(roleLabel(member.roleKey))
        ),
    ])
  );

const PendingCard = (
  h: Html.H<MembersPageMessage>,
  pending: readonly PendingRow[]
) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(pending, (invite, index) => [
      index === 0 ? null : GroupedSeparator(h),
      h.div
        .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
        .children(
          RowText(h, {
            detail: roleLabel(invite.roleKey),
            title: invite.email,
          }),
          Button(h, {
            onPress: MembersMessageSchema.ClickedRevoke({ id: invite.id }),
            size: "touch",
            variant: "secondary",
          })
            .id(`revoke-invite-${invite.id}`)
            .attr("aria-label", `Revoke invite for ${invite.email}`)
            .children("Revoke")
        ),
    ])
  );

const InviteFormCard = (
  h: Html.H<MembersPageMessage>,
  model: MembersPageModel,
  roles: readonly InviteRole[],
  roleKey: InviteRole,
  surface: PickerSurfaceKind
) =>
  Card(h, { size: "list" }).children(
    h.form
      .class("flex flex-col gap-4 p-4")
      .on("submit", MembersMessageSchema.ClickedInvite())
      .children(
        TextField(h, {
          autocomplete: "email",
          id: "invite-email-input",
          inputType: "email",
          label: "Email",
          name: "email",
          onInput: (value) => MembersMessageSchema.EmailUpdated({ value }),
          placeholder: "person@example.com",
          value: model.email,
        }),
        PickerSelect(h, {
          id: "invite-role-select",
          insetBottom: model.insetBottom,
          items: Arr.map(roles, (role) => ({
            label: roleLabel(role),
            value: role,
          })),
          keyboardHeight: model.keyboardHeight,
          label: "Role",
          onOpenChange: (open) =>
            open
              ? MembersMessageSchema.RequestedOpenRole()
              : MembersMessageSchema.RequestedCloseRole(),
          onPicked: (value) => MembersMessageSchema.RolePicked({ value }),
          open: model.roleOpen,
          placeholder: "Select role",
          surface,
          value: roleKey,
        }),
        Button(h, {
          class: "w-full",
          props: { disabled: model.busy, type: "submit" },
          size: "touch-lg",
        })
          .id("send-invite-btn")
          .children(model.busy ? "Sending…" : "Send invite")
      )
  );

export const MembersPageNoDeps = Html.component({
  events: MembersEventsSchema,
  message: MembersMessageSchema,
  model: MembersPageModelSchema,
  name: "MembersPage",
  props: Schema.Struct({}),
  queries: {
    snapshot: {
      args: () => ({ cycle: 0 }),
      query: FetchSnapshot,
    },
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
    busy: false,
    email: "",
    error: "",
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
      if ($.model.busy) {
        return $.model;
      }

      const view = AsyncResult.isSuccess($.queries.members)
        ? $.queries.members.value
        : null;

      const roles = assignableRoles(view?.assignableRoles ?? []);

      const roleKey = roles.includes($.model.roleKey)
        ? $.model.roleKey
        : (roles[0] ?? $.model.roleKey);

      return $.evolve({ busy: true, error: "", notice: "" }).run(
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
    InviteFailed: ($, { message }) =>
      $.evolve({ busy: false, error: message, notice: "" }),
    InviteSucceeded: ($) =>
      $.evolve({ busy: false, email: "", error: "", notice: "Invite sent." }),
    KeyboardChanged: ($, { height }) => $.evolve({ keyboardHeight: height }),
    RequestedCloseRole: ($) => $.evolve({ roleOpen: false }),
    RequestedOpenRole: ($) => $.evolve({ roleOpen: true }),
    RevokeFailed: ($, { message }) => $.evolve({ error: message, notice: "" }),
    RevokeSucceeded: ($) => $.evolve({ error: "", notice: "Invite revoked." }),
    RolePicked: ($, { value }) =>
      $.evolve({
        roleKey: decodeRole(value) ?? $.model.roleKey,
        roleOpen: false,
      }),
  },
  view(h, model) {
    const view = successOr(h.queries.members, null);

    const members = view?.members ?? [];

    const pending = successOr(h.queries.pendingInvites, []);

    const failed = AsyncResult.isFailure(h.queries.members);

    const loading = AsyncResult.isInitial(h.queries.members);

    const roles = assignableRoles(view?.assignableRoles ?? []);

    const snapshot = successOr(h.queries.snapshot, undefined);

    const surface = membersSurface(snapshot);

    const roleKey = pickRole(roles, model.roleKey);

    const sections = membersSections({
      canInvite: view?.canInvite === true,
      pendingCount: pending.length,
      roleCount: roles.length,
    });

    const { showForm, showPending } = sections;

    return Page(h).children(
      h.header.class("flex flex-col items-start gap-3").children(
        BackButton(h, {
          label: "Back to account",
          onClick: MembersMessageSchema.ClickedBack(),
        }),
        PageTitle(h, "Members")
      ),
      failed
        ? h.p
            .attr("role", "alert")
            .class("m-0 text-sm text-destructive")
            .children("Could not load members. Reload the page.")
        : null,
      loading
        ? h.p
            .class("m-0 text-sm text-muted-foreground")
            .children("Loading members…")
        : null,
      failed || loading ? null : MembersCard(h, members),
      showPending
        ? h.section
            .class("flex flex-col gap-3")
            .children(
              SectionTitle(h, "Pending invites"),
              PendingCard(h, pending)
            )
        : null,
      showForm
        ? h.section
            .class("flex flex-col gap-3")
            .children(
              SectionTitle(h, "Invite someone"),
              InviteFormCard(h, model, roles, roleKey, surface)
            )
        : null,
      h.p
        .id("invite-error")
        .attr("role", "alert")
        .class("m-0 text-sm text-destructive")
        .children(model.error === "" ? null : model.error),
      h.p
        .attr("role", "status")
        .class("m-0 text-sm text-muted-foreground")
        .children(model.notice === "" ? null : model.notice)
    );
  },
});

export const MembersPage = MembersPageNoDeps.pipe(
  Component.provide(InviteMember.layer),
  Component.provide(RevokeInvite.layer),
  Component.provide(FetchSnapshot.layer)
);
