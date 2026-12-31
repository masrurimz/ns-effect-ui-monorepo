import { PrioritySchema } from "@ns-effect-ui/domain";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

export const TasksPageMessageSchema = UiSchema.TaggedEnum({
  ClickedOpenComposer: {},
  ClickedSyncFeed: {},
  ClosedTaskDetail: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  OpenedTaskDetail: { id: Schema.String },
  RequestedCloseComposer: {},
  SubmittedDraft: {
    dueAt: Schema.NullOr(Schema.DateTimeUtc),
    notes: Schema.String,
    priority: PrioritySchema,
    tag: Schema.String,
    title: Schema.String,
  },
  ToggledTask: { id: Schema.String },
  UpdatedTask: {},
});

export type TasksPageMessage = typeof TasksPageMessageSchema.Type;
