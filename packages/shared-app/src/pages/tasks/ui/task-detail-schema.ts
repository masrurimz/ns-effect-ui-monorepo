import { PrioritySchema, TaskStageSchema } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import * as Schema from "effect/Schema";
import { Router, UiSchema } from "effect/ui";
import { TimeOfDay } from "effect/ui/kit";

import { TaskComposerValidation } from "./task-composer.ts";

export const TaskDetailSelectedSchema = Schema.Struct({
  canDelete: Schema.Boolean,
  canEdit: Schema.Boolean,
  createdAt: Schema.DateTimeUtc,
  done: Schema.Boolean,
  dueAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc)),
  id: Schema.String,
  notes: Schema.String,
  orgId: Schema.String,
  priority: PrioritySchema,
  startedAt: Schema.NullOr(Schema.DateTimeUtc),
  tag: Schema.String,
  title: Schema.String,
});

export const TaskDetailPropsSchema = Schema.Struct({
  insetBottom: Schema.Finite,
  keyboardHeight: Schema.Finite,
  locale: Schema.UndefinedOr(Schema.String),
  panel: Schema.Boolean,
  placement: Schema.Literals(["phone", "footer"]),
  selected: Schema.NullOr(TaskDetailSelectedSchema),
  selectedTaskId: Schema.String,
  surface: Schema.Literals(["popover", "sheet"]),
  tasksState: Schema.Literals(["failed", "loading", "ready"]),
  timeZone: Schema.String,
});

const DueDraftSchema = Schema.Struct({
  date: Schema.NullOr(Schema.DateTimeUtc),
  month: Schema.DateTimeUtc,
  time: Schema.NullOr(TimeOfDay),
});

export const TaskDetailModelSchema = Schema.Struct({
  discard: Schema.NullOr(
    Schema.Union([
      Schema.Struct({ close: Schema.Literal(true) }),
      Router.Attempt,
    ])
  ),
  due: DueDraftSchema,
  dueOpen: Schema.Boolean,
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftNotes: Schema.String,
  draftPriority: PrioritySchema,
  draftStage: TaskStageSchema,
  draftTag: Schema.String,
  notesOpen: Schema.Boolean,
  error: Schema.String,
  form: TaskComposerValidation.State,
  saving: Schema.Boolean,
});

export const TaskDetailMessageSchema = UiSchema.TaggedEnum({
  ClosedDetail: {},
  DiscardConfirmed: {},
  DiscardKept: {},
  Leaving: { attempt: Router.Attempt },
  CommittedDue: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
    value: Schema.NullOr(Schema.DateTimeUtc),
  },
  DueDraftDate: { date: Schema.NullOr(Schema.DateTimeUtc) },
  DueDraftDateTime: { date: Schema.DateTimeUtc, time: TimeOfDay },
  DueDraftMonth: { month: Schema.DateTimeUtc },
  DueDraftTime: { time: Schema.NullOr(TimeOfDay) },
  PickedDueDay: {},
  RevealedNotes: {},
  RequestedDelete: {},
  SaveFailed: { reason: Schema.String },
  Saved: { task: TaskDetailSelectedSchema },
  SelectedDraftPriority: { priority: PrioritySchema },
  SelectedDraftStage: { stage: TaskStageSchema },
  SelectedTaskChanged: {
    selected: Schema.NullOr(TaskDetailSelectedSchema),
  },
  SubmittedDetail: {},
  UpdatedDraftNotes: { value: Schema.String },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedFormTitle: { value: Schema.String },
  ToggledDue: {
    now: Schema.DateTimeUtc,
    open: Schema.Boolean,
    timeZone: Schema.String,
  },
});

export const TaskDetailEventsSchema = UiSchema.TaggedEnum({
  Closed: {},
  Deleted: { id: Schema.String, title: Schema.String },
  Updated: { task: TaskDetailSelectedSchema },
});

export const formatDateTime = (
  value: DateTime.Utc,
  locale: string | undefined,
  timeZone: string
): string =>
  new Intl.DateTimeFormat(locale, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone,
    year: "numeric",
  }).format(value.epochMilliseconds);
