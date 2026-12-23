import type { InviteRole } from "@ns-effect-ui/contracts";
import { InviteRoleSchema } from "@ns-effect-ui/contracts";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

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
  Card,
  CardContent,
  FIELD_CLASS,
  FIELD_LABEL_CLASS,
  GroupedSeparator,
  PickerSelect,
  groupedRowClass,
  pickerSurface,
  roleLabel,
} from "../../../shared/ui/index.ts";
import type { PickerSurfaceKind } from "../../../shared/ui/index.ts";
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
  roles.flatMap((role) => {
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
  );

const PendingCard = (
  h: Html.H<MembersPageMessage>,
  pending: readonly PendingRow[]
) =>
  Card(h, { class: "min-w-0 gap-0 py-0" }).children(
    CardContent(h, { class: "px-0 py-1.5" }).children(
      pending.flatMap((invite, index) => [
        ...(index === 0 ? [] : [GroupedSeparator(h)]),
        h.div.class(`${groupedRowClass} min-h-12 py-3`).children(
          h.div
            .class("flex flex-col flex-1 min-w-0")
            .children(
              h.p.class("text-sm font-semibold truncate").children(invite.email)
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
            .on("click", MembersMessageSchema.ClickedRevoke({ id: invite.id }))
            .children("Revoke")
        ),
      ])
    )
  );

const InviteFormCard = (
  h: Html.H<MembersPageMessage>,
  model: MembersPageModel,
  roles: readonly InviteRole[],
  roleKey: InviteRole,
  surface: PickerSurfaceKind
) =>
  Card(h, { class: "min-w-0 gap-0 py-0" }).children(
    CardContent(h, { class: "px-5 py-4" }).children(
      h.form
        .class("flex flex-col gap-4")
        .on("submit", MembersMessageSchema.ClickedInvite())
        .children(
          h.div.class("flex flex-col gap-1.5").children(
            h.label
              .class(FIELD_LABEL_CLASS)
              .attr("for", "invite-email-input")
              .children("Email"),
            h.input
              .id("invite-email-input")
              .attr("name", "email")
              .attr("type", "email")
              .attr("inputmode", "email")
              .attr("autocapitalize", "off")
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
            onPicked: (value) => MembersMessageSchema.RolePicked({ value }),
            open: model.roleOpen,
            placeholder: "Select role",
            surface,
            value: roleKey,
          }),
          h.button
            .id("send-invite-btn")
            .attr("type", "submit")
            .disabled(model.busy)
            .class(
              "min-h-12 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
            )
            .children(model.busy ? "Sending…" : "Send invite")
        )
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
        loading
          ? h.p
              .class("ml-5 text-sm text-muted-foreground")
              .children("Loading members…")
          : h.span.class("hidden"),
        failed || loading ? h.span.class("hidden") : MembersCard(h, members),
        showPending
          ? [
              h.h2
                .class("ml-5 text-lg font-semibold")
                .children("Pending invites"),
              PendingCard(h, pending),
            ]
          : h.span.class("hidden"),
        showForm
          ? InviteFormCard(h, model, roles, roleKey, surface)
          : h.span.class("hidden"),
        model.error === ""
          ? h.p.class("hidden")
          : h.p
              .id("invite-error")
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
          .on("click", MembersMessageSchema.ClickedBack())
          .children("Back to account")
      );
  },
});

export const MembersPage = MembersPageNoDeps.pipe(
  Component.provide(InviteMember.layer),
  Component.provide(RevokeInvite.layer),
  Component.provide(FetchSnapshot.layer)
);
