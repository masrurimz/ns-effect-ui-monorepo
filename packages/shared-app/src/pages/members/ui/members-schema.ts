import type { InviteRole } from "@ns-effect-ui/contracts";
import { InviteRoleSchema } from "@ns-effect-ui/contracts";
import * as Schema from "effect/Schema";
import { UiSchema, Validation } from "effect/ui";

export const InviteValidation = Validation.make({
  email: {
    required: "Enter an email address",
    rules: [
      Validation.Rule.pattern(
        /^[^@\s]+@[^@\s]+\.[^@\s]+$/u,
        "Enter a valid email address"
      ),
    ],
  },
});

export const blankInviteForm = InviteValidation.init({ email: "" });

export const MembersPageModelSchema = Schema.Struct({
  confirmingRevokeId: Schema.NullOr(Schema.String),
  error: Schema.String,
  form: InviteValidation.State,
  notice: Schema.String,
  placeId: Schema.NullOr(Schema.String),
  placeOpen: Schema.Boolean,
  revoking: Schema.Boolean,
  roleKey: InviteRoleSchema,
  roleOpen: Schema.Boolean,
  sending: Schema.Boolean,
});

export type MembersPageModel = typeof MembersPageModelSchema.Type;

export const MembersSectionSchema = Schema.Literals(["people", "invites"]);

export type MembersSection = typeof MembersSectionSchema.Type;

export const MembersEventsSchema = UiSchema.TaggedEnum({});

export const MembersMessageSchema = UiSchema.TaggedEnum({
  CancelRevoke: {},
  ClickedInvite: {},
  ClickedResend: {},
  ClickedRevoke: { id: Schema.String },
  EmailUpdated: { value: Schema.String },
  InviteFailed: { message: Schema.String },
  InviteSucceeded: {},
  PlacePicked: { value: Schema.String },
  RequestedClosePlace: {},
  RequestedCloseRole: {},
  RequestedOpenPlace: {},
  RequestedOpenRole: {},
  ResendFailed: {},
  ResendSucceeded: {},
  Retried: {},
  RevokeConfirmed: { id: Schema.String },
  RevokeFailed: { message: Schema.String },
  RevokeSucceeded: {},
  RolePicked: { value: Schema.String },
});

export type MembersPageMessage = typeof MembersMessageSchema.Type;

export interface MemberRow {
  readonly email: string;
  readonly name: string;
  readonly roleKey: string;
  readonly userId: string;
}

export interface PendingRow {
  readonly email: string;
  readonly id: string;
  readonly place: string;
  readonly roleKey: string;
}

export interface MembersSectionsState {
  readonly showConfirm: boolean;
  readonly showForm: boolean;
  readonly showPlace: boolean;
  readonly showPending: boolean;
}

export type InviteRoleValue = InviteRole;
