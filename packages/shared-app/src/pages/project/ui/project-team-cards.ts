import type { TeamCandidate, TeamMember, TeamView } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Predicate from "effect/Predicate";
import type { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { UserMinus } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";

import type { DeviceModel } from "../../../shared/device/index.ts";
import {
  compactInputFor,
  ConfirmDialog,
  GroupedSeparator,
  LucideIcon,
  PersonAvatar,
  PickerSelect,
  pickerSurface,
  roleLabel,
  RowText,
  SectionTitle,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import {
  ProjectTeamPageMessageSchema,
  TeamInviteValidation,
} from "./project-team-schema.ts";
import type {
  ProjectTeamPageMessage,
  ProjectTeamPageModel,
} from "./project-team-schema.ts";

type H = Html.H<ProjectTeamPageMessage>;

interface TeamOptions {
  readonly device: DeviceModel;
  readonly model: ProjectTeamPageModel;
  readonly view: TeamView;
}

const rowLook =
  "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2";

const rolePicker = (
  h: H,
  options: TeamOptions & {
    readonly compact: boolean;
    readonly id: string;
    readonly label: string;
    readonly onPicked: (roleKey: string) => ProjectTeamPageMessage;
    readonly placeholder?: string | undefined;
    readonly value: string;
  }
) =>
  PickerSelect(h, {
    compact: options.compact,
    id: options.id,
    insetBottom: options.device.insetBottom,
    items: Arr.map(options.view.assignableRoles, (roleKey) => ({
      label: roleLabel(roleKey),
      value: roleKey,
    })),
    key: options.id,
    keyboardHeight: options.device.keyboardHeight,
    label: options.label,
    look: options.compact ? undefined : "row",
    onOpenChange: (open) =>
      ProjectTeamPageMessageSchema.PickerOpenChanged({ id: options.id, open }),
    onPicked: options.onPicked,
    open: options.model.openPicker === options.id,
    placeholder: options.placeholder,
    surface: pickerSurface(compactInputFor(options.device)),
    value: options.value,
  });

const memberControls = (h: H, options: TeamOptions, member: TeamMember) => {
  const { model } = options;

  return h.div
    .class("ms-auto flex shrink-0 flex-row items-center gap-1")
    .children(
      rolePicker(h, {
        ...options,
        compact: true,
        id: `role-${member.userId}`,
        label: `Role for ${member.name}`,
        onPicked: (roleKey) =>
          ProjectTeamPageMessageSchema.RolePicked({
            roleKey,
            userId: member.userId,
          }),
        value: member.roleKey,
      }),
      ConfirmDialog(h, {
        confirmLabel: "Remove",
        description: `${member.name} loses access to this project right away.`,
        id: `remove-${member.userId}`,
        onCancel: ProjectTeamPageMessageSchema.RemoveCancelled(),
        onConfirm: ProjectTeamPageMessageSchema.RemoveConfirmed(),
        onOpen: ProjectTeamPageMessageSchema.RemoveClicked({
          userId: member.userId,
        }),
        open: model.confirmingRemoveId === member.userId,
        saving: model.saving,
        title: `Remove ${member.name}?`,
        trigger: Button(h, { size: "touch-icon", variant: "ghost" })
          .id(`remove-${member.userId}`)
          .attr("aria-label", `Remove ${member.name}`)
          .children(
            LucideIcon(h, {
              class: "size-5 shrink-0 text-muted-foreground",
              icon: UserMinus,
            })
          ),
      })
    );
};

export const TeamCard = (h: H, options: TeamOptions) =>
  Card(h, { size: "list" }).children(
    Arr.flatMap(options.view.members, (member, index) => {
      const editable =
        !member.inherited &&
        Arr.contains(options.view.assignableRoles, member.roleKey);

      return [
        index === 0 ? null : GroupedSeparator(h),
        h.div
          .key(member.userId)
          .class(rowLook)
          .children(
            PersonAvatar(h, { id: member.userId, name: member.name }),
            RowText(h, {
              detail: member.inherited
                ? `${roleLabel(member.roleKey)} · From the workspace`
                : roleLabel(member.roleKey),
              title: member.name,
            }),
            editable ? memberControls(h, options, member) : null
          ),
      ];
    })
  );

export const CandidatesCard = (
  h: H,
  options: TeamOptions & { readonly candidates: readonly TeamCandidate[] }
) =>
  h.section.class("flex min-w-0 flex-col gap-2.5").children(
    SectionTitle(h, "Add from the workspace"),
    Card(h, { size: "list" }).children(
      Arr.flatMap(options.candidates, (candidate, index) => [
        index === 0 ? null : GroupedSeparator(h),
        h.div
          .key(candidate.userId)
          .class(rowLook)
          .children(
            PersonAvatar(h, { id: candidate.userId, name: candidate.name }),
            RowText(h, { detail: candidate.email, title: candidate.name }),
            h.div.class("ms-auto shrink-0").children(
              rolePicker(h, {
                ...options,
                compact: true,
                id: `add-${candidate.userId}`,
                label: `Add ${candidate.name} as`,
                onPicked: (roleKey) =>
                  ProjectTeamPageMessageSchema.AddPicked({
                    roleKey,
                    userId: candidate.userId,
                  }),
                placeholder: "Add as",
                value: "",
              })
            )
          ),
      ])
    )
  );

export const TeamInviteCard = (h: H, options: TeamOptions) => {
  const { model, view } = options;
  const { email } = TeamInviteValidation.validate(model.form).fields;

  return h.section.class("flex min-w-0 flex-col gap-2.5").children(
    SectionTitle(h, "Invite by email"),
    Card(h, { size: "list" }).children(
      Form(h, {
        onEmit: {
          Submitted: () => ProjectTeamPageMessageSchema.InviteSubmitted(),
        },
        view: (form) =>
          form.root(h.form.class("flex flex-col gap-4 p-4")).children(
            TextRow(h, {
              autocomplete: "email",
              error: Predicate.isTagged("Invalid")(email)
                ? email.errors[0]
                : undefined,
              id: "team-invite-email",
              inputType: "email",
              label: "Email",
              name: "email",
              onInput: (value) =>
                ProjectTeamPageMessageSchema.EmailChanged({ value }),
              value: email.value,
            }),
            rolePicker(h, {
              ...options,
              compact: false,
              id: "team-invite-role",
              label: "Role",
              onPicked: (roleKey) =>
                ProjectTeamPageMessageSchema.InviteRolePicked({ roleKey }),
              value: model.inviteRole ?? view.assignableRoles.at(-1) ?? "",
            }),
            Button(h, {
              loading: model.saving,
              props: { type: "submit" },
              size: "touch-lg",
            })
              .id("send-invite-btn")
              .children("Send invite")
          ),
      })
    )
  );
};
