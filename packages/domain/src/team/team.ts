import * as Schema from "effect/Schema";

export const TeamMemberSchema = Schema.Struct({
  inherited: Schema.Boolean,
  name: Schema.String,
  roleKey: Schema.String,
  userId: Schema.String,
});

export type TeamMember = typeof TeamMemberSchema.Type;

export const TeamCandidateSchema = Schema.Struct({
  email: Schema.String,
  name: Schema.String,
  userId: Schema.String,
});

export type TeamCandidate = typeof TeamCandidateSchema.Type;

export const TeamViewSchema = Schema.Struct({
  assignableRoles: Schema.Array(Schema.String),
  candidates: Schema.Array(TeamCandidateSchema),
  members: Schema.Array(TeamMemberSchema),
  myRoleKey: Schema.String,
});

export type TeamView = typeof TeamViewSchema.Type;

export const TeamRoleSchema = Schema.Literals(["chair", "officer", "member"]);

export type TeamRole = typeof TeamRoleSchema.Type;

export const TeamAddSchema = Schema.Struct({
  orgId: Schema.String,
  roleKey: TeamRoleSchema,
  userId: Schema.String,
});

export type TeamAdd = typeof TeamAddSchema.Type;

export const TeamSetRoleSchema = Schema.Struct({
  orgId: Schema.String,
  roleKey: TeamRoleSchema,
  userId: Schema.String,
});

export type TeamSetRole = typeof TeamSetRoleSchema.Type;

export const TeamRemoveSchema = Schema.Struct({
  orgId: Schema.String,
  userId: Schema.String,
});

export type TeamRemove = typeof TeamRemoveSchema.Type;

export const TeamInviteSchema = Schema.Struct({
  email: Schema.String.pipe(
    Schema.check(Schema.isPattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/u))
  ),
  orgId: Schema.String,
  roleKey: TeamRoleSchema,
});

export type TeamInvite = typeof TeamInviteSchema.Type;
