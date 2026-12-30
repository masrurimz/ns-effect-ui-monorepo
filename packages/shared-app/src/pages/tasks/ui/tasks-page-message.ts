import { PrioritySchema } from "@ns-effect-ui/domain";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

export const TasksPageMessageSchema = UiSchema.TaggedEnum({
  ClickedOpenComposer: {},
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  RequestedCloseComposer: {},
  SubmittedDraft: {
    dueAt: Schema.NullOr(Schema.DateTimeUtc),
    priority: PrioritySchema,
    tag: Schema.String,
    title: Schema.String,
  },
  ToggledTask: { id: Schema.String },
  UpdatedTask: {},
});

export type TasksPageMessage = typeof TasksPageMessageSchema.Type;
