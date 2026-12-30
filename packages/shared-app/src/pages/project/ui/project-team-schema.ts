import * as Schema from "effect/Schema";
import { UiSchema, Validation } from "effect/ui";

export const TeamInviteValidation = Validation.make({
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

export const blankTeamInvite = TeamInviteValidation.init({ email: "" });

export const ProjectTeamPageModelSchema = Schema.Struct({
  confirmingRemoveId: Schema.NullOr(Schema.String),
  error: Schema.String,
  form: TeamInviteValidation.State,
  inviteRole: Schema.NullOr(Schema.String),
  notice: Schema.String,
  openPicker: Schema.NullOr(Schema.String),
  saving: Schema.Boolean,
});

export type ProjectTeamPageModel = typeof ProjectTeamPageModelSchema.Type;

export const ProjectTeamPageMessageSchema = UiSchema.TaggedEnum({
  AddPicked: { roleKey: Schema.String, userId: Schema.String },
  EmailChanged: { value: Schema.String },
  InviteRolePicked: { roleKey: Schema.String },
  InviteSubmitted: {},
  InviteSucceeded: {},
  PickerOpenChanged: { id: Schema.String, open: Schema.Boolean },
  RemoveCancelled: {},
  RemoveClicked: { userId: Schema.String },
  RemoveConfirmed: {},
  Retried: {},
  RolePicked: { roleKey: Schema.String, userId: Schema.String },
  SaveFailed: { message: Schema.String },
  Saved: { notice: Schema.String },
});

export type ProjectTeamPageMessage = typeof ProjectTeamPageMessageSchema.Type;
