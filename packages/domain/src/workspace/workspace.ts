import * as Schema from "effect/Schema";

import { HueSchema, NameSchema } from "../projects/project.ts";

export const WorkspaceSummarySchema = Schema.Struct({
  hue: Schema.NullOr(HueSchema),
  name: Schema.String,
  roleKey: Schema.String,
  tenantId: Schema.String,
});

export type WorkspaceSummary = typeof WorkspaceSummarySchema.Type;

export const UpdateWorkspaceSchema = Schema.Struct({
  hue: Schema.optionalKey(Schema.NullOr(HueSchema)),
  name: Schema.optionalKey(NameSchema),
});

export type UpdateWorkspace = typeof UpdateWorkspaceSchema.Type;

export const WorkspaceViewSchema = Schema.Struct({
  can: Schema.Struct({
    createProject: Schema.Boolean,
    update: Schema.Boolean,
  }),
  hue: Schema.NullOr(HueSchema),
  name: Schema.String,
  tenantId: Schema.String,
});

export type WorkspaceView = typeof WorkspaceViewSchema.Type;
