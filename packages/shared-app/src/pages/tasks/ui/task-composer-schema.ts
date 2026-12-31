import { PrioritySchema } from "@ns-effect-ui/domain";
import * as Schema from "effect/Schema";
import { Router, UiSchema, Validation } from "effect/ui";
import { TimeOfDay } from "effect/ui/kit";

export const TaskComposerValidation = Validation.make({
  title: { required: "Give the task a title" },
});

export const TaskComposerPropsSchema = Schema.Struct({
  failure: Schema.String,
  insetBottom: Schema.Finite,
  keyboardHeight: Schema.Finite,
  locale: Schema.UndefinedOr(Schema.String),
  phoneComposer: Schema.Boolean,
  placement: Schema.Literals(["phone", "footer"]),
  sheetEdgeToEdge: Schema.Boolean,
  submitting: Schema.Boolean,
  surface: Schema.Literals(["popover", "sheet"]),
  tagItems: Schema.Array(
    Schema.Struct({ label: Schema.String, value: Schema.String })
  ),
  timeZone: Schema.String,
  workspaceName: Schema.String,
});

const ComposerDueDraftSchema = Schema.Struct({
  date: Schema.NullOr(Schema.DateTimeUtc),
  month: Schema.DateTimeUtc,
  time: Schema.NullOr(TimeOfDay),
});

export const TaskComposerModelSchema = Schema.Struct({
  discard: Schema.NullOr(
    Schema.Union([
      Schema.Struct({ close: Schema.Literal(true) }),
      Router.Attempt,
    ])
  ),
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  dueDraft: ComposerDueDraftSchema,
  draftNotes: Schema.String,
  notesOpen: Schema.Boolean,
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  dueOpen: Schema.Boolean,
  form: TaskComposerValidation.State,
  tagOpen: Schema.Boolean,
  tagQuery: Schema.String,
});

export const TaskComposerMessageSchema = UiSchema.TaggedEnum({
  CommittedDraftDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
    value: Schema.NullOr(Schema.DateTimeUtc),
  },
  DiscardConfirmed: {},
  DiscardKept: {},
  Leaving: { attempt: Router.Attempt },
  PickedDraftDueShortcut: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
    value: Schema.DateTimeUtc,
  },
  PickedDraftTag: { value: Schema.String },
  PickedDueDraftDay: {},
  RevealedNotes: {},
  RequestedCloseComposer: {},
  RequestedCloseDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
  },
  RequestedCloseTag: {},
  RequestedOpenDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
  },
  RequestedOpenTag: {},
  SelectedDraftPriority: { priority: PrioritySchema },
  SubmittedComposer: {},
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftNotes: { value: Schema.String },
  UpdatedFormTitle: { value: Schema.String },
  UpdatedDueDraftDate: { date: Schema.NullOr(Schema.DateTimeUtc) },
  UpdatedDueDraftDateTime: {
    date: Schema.DateTimeUtc,
    time: TimeOfDay,
  },
  UpdatedDueDraftMonth: { month: Schema.DateTimeUtc },
  UpdatedDueDraftTime: { time: Schema.NullOr(TimeOfDay) },
  UpdatedTagQuery: { value: Schema.String },
});

export const TaskComposerEventsSchema = UiSchema.TaggedEnum({
  FailedTask: { reason: Schema.String },
  RequestedCloseComposer: {},
  SubmittedDraft: {
    dueAt: Schema.NullOr(Schema.DateTimeUtc),
    notes: Schema.String,
    priority: PrioritySchema,
    tag: Schema.String,
    title: Schema.String,
  },
});
