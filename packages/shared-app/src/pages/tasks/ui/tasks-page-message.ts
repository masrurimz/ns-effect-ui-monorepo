import { PrioritySchema } from "@ns-effect-ui/domain";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { TimeOfDay } from "effect/ui/kit";

export const TasksPageMessageSchema = UiSchema.TaggedEnum({
  ClickedOpenComposer: {},
  ClickedUndo: {},
  ClickedSyncFeed: {},
  CommittedDraftDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
    value: Schema.NullOr(Schema.DateTimeUtc),
  },
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  KeyboardChanged: { height: Schema.Finite, visible: Schema.Boolean },
  PickedDraftTag: { value: Schema.String },
  PickedDueDraftDay: {},
  RequestedCloseComposer: {},
  RequestedCloseDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
  },
  RequestedClosePriority: {},
  RequestedCloseTag: {},
  RequestedOpenDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
  },
  RequestedOpenPriority: {},
  RequestedOpenTag: {},
  SelectedDraftPriority: { priority: PrioritySchema },
  SubmittedComposer: {},
  ToggledTask: { id: Schema.String },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedDueDraftDate: { date: Schema.NullOr(Schema.DateTimeUtc) },
  UpdatedDueDraftMonth: { month: Schema.DateTimeUtc },
  UpdatedDueDraftTime: { time: Schema.NullOr(TimeOfDay) },
  UpdatedTagQuery: { value: Schema.String },
  UpdatedTask: {},
});

export type TasksPageMessage = typeof TasksPageMessageSchema.Type;
