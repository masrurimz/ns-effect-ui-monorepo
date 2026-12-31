import type { InvitePlace, InviteRole } from "@ns-effect-ui/contracts";
import * as Arr from "effect/Array";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { MailWarning } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "#ui/empty";
import { Skeleton } from "#ui/skeleton";

import {
  ConfirmDialog,
  FormActions,
  FormActionsSpacer,
  FormCard,
  GroupedSeparator,
  LucideIcon,
  PersonAvatar,
  PickerSelect,
  roleLabel,
  RowText,
  SectionTitle,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import type { PickerSurfaceKind } from "../../../shared/ui/blocks/index.ts";
import { InviteValidation, MembersMessageSchema } from "./members-schema.ts";
import type {
  InviteRoleValue,
  MemberRow,
  MembersPageMessage,
  MembersPageModel,
  MembersSection,
  MembersSectionsState,
  PendingRow,
} from "./members-schema.ts";

interface MembersInviteOptions {
  readonly insetBottom: number;
  readonly keyboardHeight: number;
  readonly model: MembersPageModel;
  readonly pending: readonly PendingRow[];
  readonly placeId: string;
  readonly places: readonly InvitePlace[];
  readonly roleKey: InviteRoleValue;
  readonly roles: readonly InviteRole[];
  readonly section: MembersSection;
  readonly sections: MembersSectionsState;
  readonly surface: PickerSurfaceKind;
}

const roleDescriptions: Readonly<Record<InviteRole, string>> = {
  chair: "Runs the workspace, including its settings and roles",
  member: "Adds tasks and finishes their own",
  officer: "Helps run projects and can invite members",
};

export const InviteFormCard = (
  h: Html.H<MembersPageMessage>,
  options: MembersInviteOptions
) => {
  const { model, roleKey, roles, surface } = options;
  const { fields } = InviteValidation.validate(model.form);
  const { email } = fields;

  return Form(h, {
    onEmit: { Submitted: () => MembersMessageSchema.ClickedInvite() },
    view: (form) =>
      form.root(h.form.class("flex flex-col gap-4")).children(
        FormCard(h, {
          children: [
            TextRow(h, {
              autocomplete: "email",
              error: Predicate.isTagged("Invalid")(email)
                ? email.errors[0]
                : undefined,
              id: "invite-email-input",
              inputType: "email",
              label: "Email",
              name: "email",
              onInput: (value) => MembersMessageSchema.EmailUpdated({ value }),
              placeholder: "person@example.com",
              size: "hero",
              value: email.value,
            }),
          ],
        }),
        FormCard(h, {
          children: [
            ...(options.sections.showPlace
              ? [
                  PickerSelect(h, {
                    id: "invite-place-select",
                    insetBottom: options.insetBottom,
                    items: Arr.map(options.places, (place) => ({
                      label: place.name,
                      value: place.orgId,
                    })),
                    key: "invite-place",
                    keyboardHeight: options.keyboardHeight,
                    label: "Invite to",
                    look: "row",
                    onOpenChange: (open) =>
                      open
                        ? MembersMessageSchema.RequestedOpenPlace()
                        : MembersMessageSchema.RequestedClosePlace(),
                    onPicked: (value) =>
                      MembersMessageSchema.PlacePicked({ value }),
                    open: model.placeOpen,
                    placeholder: "Select place",
                    surface,
                    value: options.placeId,
                  }),
                ]
              : []),
            PickerSelect(h, {
              id: "invite-role-select",
              insetBottom: options.insetBottom,
              items: Arr.map(roles, (role) => ({
                description: roleDescriptions[role],
                label: roleLabel(role),
                value: role,
              })),
              key: "invite-role",
              keyboardHeight: options.keyboardHeight,
              label: "Role",
              look: "row",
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
          ],
        }),
        FormActionsSpacer(h, {
          insetBottom: options.insetBottom,
          keyboardHeight: options.keyboardHeight,
          placement: "footer",
        }),
        FormActions(h, {
          placement: "footer",
          submit: {
            busy: model.sending,
            busyLabel: "Sending…",
            id: "send-invite-btn",
            label: "Send invite",
          },
        })
      ),
  });
};

export const MembersCard = (
  h: Html.H<MembersPageMessage>,
  members: readonly MemberRow[]
) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(members, (member, index) => [
      index === 0 ? null : GroupedSeparator(h),
      h.div
        .key(member.userId)
        .class(
          "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
        )
        .children(
          PersonAvatar(h, { id: member.userId, name: member.name }),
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

export const PendingCard = (
  h: Html.H<MembersPageMessage>,
  model: MembersPageModel,
  pending: readonly PendingRow[],
  showPlace: boolean
) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(pending, (invite, index) => [
      index === 0 ? null : GroupedSeparator(h),
      h.div
        .key(invite.id)
        .class(
          "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
        )
        .children(
          PersonAvatar(h, { id: invite.id, name: invite.email }),
          RowText(h, {
            detail: showPlace
              ? `${roleLabel(invite.roleKey)} · ${invite.place}`
              : roleLabel(invite.roleKey),
            title: invite.email,
          }),
          ConfirmDialog(h, {
            confirmLabel: "Revoke invite",
            description: `${invite.email} will no longer be invited.`,
            id: `revoke-invite-${invite.id}`,
            onCancel: MembersMessageSchema.CancelRevoke(),
            onConfirm: MembersMessageSchema.RevokeConfirmed({
              id: invite.id,
            }),
            onOpen: MembersMessageSchema.ClickedRevoke({ id: invite.id }),
            open: model.confirmingRevokeId === invite.id,
            saving: model.revoking,
            title: "Revoke this invite?",
            trigger: Button(h, {
              size: "touch",
              variant: "brand",
            })
              .id(`revoke-invite-${invite.id}`)
              .attr("aria-label", `Revoke invite for ${invite.email}`)
              .children("Revoke"),
          })
        ),
    ])
  );

export const ConfirmEmailCard = (h: Html.H<MembersPageMessage>) =>
  Card(h, { size: "list" }).children(
    h.div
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
          title: "Confirm your email to invite people.",
        }),
        Button(h, {
          onPress: MembersMessageSchema.ClickedResend(),
          size: "touch",
          variant: "secondary",
        })
          .id("resend-confirmation-btn")
          .children("Resend")
      )
  );

export const MembersFailedState = (h: Html.H<MembersPageMessage>) =>
  Card(h, { size: "list" }).children(
    h.div
      .class(
        "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
      )
      .children(
        RowText(h, {
          detail: "Try again in a moment.",
          title: "Could not load members.",
        }),
        Button(h, {
          onPress: MembersMessageSchema.Retried(),
          size: "touch",
          variant: "secondary",
        })
          .id("retry-members-btn")
          .children("Retry")
      )
  );

export const MembersLoadingState = (h: Html.H<MembersPageMessage>) =>
  Card(h, { size: "list" }).children(
    Arr.map(Arr.make(3), () =>
      h.div
        .class("flex min-h-15 min-w-0 flex-row items-center gap-3 px-4 py-2")
        .children(
          Skeleton(h, { class: "size-10", shape: "circle" }),
          Skeleton(h, { class: "h-5 w-40" })
        )
    )
  );

export const MembersEmptyState = (h: Html.H<MembersPageMessage>) =>
  Empty(h, { variant: "outline" }).children(
    EmptyHeader(h).children(
      EmptyTitle(h).children("No one here yet"),
      EmptyDescription(h).children(
        "People you invite will show here with their role."
      )
    )
  );

export const MembersNoInviteState = (h: Html.H<MembersPageMessage>) =>
  Card(h, { size: "list" }).children(
    h.div
      .class(
        "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2"
      )
      .children(
        RowText(h, {
          detail: "Only people who can invite can add members.",
          title: "You cannot invite people.",
        })
      )
  );

export const MembersStatusSections = (
  h: Html.H<MembersPageMessage>,
  options: {
    readonly failed: boolean;
    readonly inviteBlocked: boolean;
    readonly loaded: boolean;
    readonly loading: boolean;
    readonly members: readonly MemberRow[];
    readonly section: MembersSection;
  }
) => {
  const sections = [
    options.failed ? MembersFailedState(h) : null,
    options.loading ? MembersLoadingState(h) : null,
  ];

  if (options.section === "people" && options.loaded) {
    sections.push(
      options.members.length === 0
        ? MembersEmptyState(h)
        : MembersCard(h, options.members)
    );
  }

  if (options.section === "invites" && options.inviteBlocked) {
    sections.push(MembersNoInviteState(h));
  }

  return sections;
};

export const MembersInviteSections = (
  h: Html.H<MembersPageMessage>,
  options: MembersInviteOptions
) => {
  const { model, pending, section, sections } = options;

  if (section !== "invites") {
    return [];
  }

  return [
    sections.showForm ? InviteFormCard(h, options) : null,
    sections.showConfirm ? ConfirmEmailCard(h) : null,
    sections.showPending
      ? h.section
          .class("flex flex-col gap-2.5")
          .children(
            SectionTitle(h, "Waiting"),
            PendingCard(h, model, pending, sections.showPlace)
          )
      : null,
  ];
};
