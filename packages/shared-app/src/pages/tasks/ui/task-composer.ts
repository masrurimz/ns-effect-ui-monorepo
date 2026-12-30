import { PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";
import { X } from "lucide";

import { Button } from "#ui/button";

import { TriggerHaptic, watchKeyboard } from "../../../shared/device/index.ts";
import {
  dueDraftForValue,
  LucideIcon,
  PickerCombobox,
  PickerDateTime,
  PickerSelect,
  SectionTitle,
  TextField,
} from "../../../shared/ui/blocks/index.ts";
import { CreateTaskCommand } from "./create-task.ts";
import { priorities, priorityLabel } from "./task-home.ts";

export const TaskComposerPropsSchema = Schema.Struct({
  hapticsEnabled: Schema.Boolean,
  insetBottom: Schema.Finite,
  locale: Schema.UndefinedOr(Schema.String),
  phoneComposer: Schema.Boolean,
  sheetEdgeToEdge: Schema.Boolean,
  surface: Schema.Literals(["popover", "sheet"]),
  tagItems: Schema.Array(
    Schema.Struct({ label: Schema.String, value: Schema.String })
  ),
  timeZone: Schema.String,
});

export const TaskComposerModelSchema = Schema.Struct({
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftDueDate: Schema.NullOr(Schema.DateTimeUtc),
  draftDueMonth: Schema.DateTimeUtc,
  draftDueTime: Schema.NullOr(TimeOfDay),
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  draftTitle: Schema.String,
  dueOpen: Schema.Boolean,
  keyboardHeight: Schema.Finite,
  priorityOpen: Schema.Boolean,
  tagOpen: Schema.Boolean,
  tagQuery: Schema.String,
});

export const TaskComposerMessageSchema = UiSchema.TaggedEnum({
  CommittedDraftDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
    value: Schema.NullOr(Schema.DateTimeUtc),
  },
  CreatedTask: {},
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
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedDueDraftDate: { date: Schema.NullOr(Schema.DateTimeUtc) },
  UpdatedDueDraftMonth: { month: Schema.DateTimeUtc },
  UpdatedDueDraftTime: { time: Schema.NullOr(TimeOfDay) },
  UpdatedTagQuery: { value: Schema.String },
});

export type TaskComposerMessage = typeof TaskComposerMessageSchema.Type;

export const TaskComposerEventsSchema = UiSchema.TaggedEnum({
  CreatedTask: {},
  FailedTask: { reason: Schema.String },
  RequestedCloseComposer: {},
});

const composerLooks = {
  desktopFields:
    "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto outline-none",
  desktopForm: "flex min-h-0 flex-1 flex-col gap-4 p-5",
  phoneFields: "flex flex-col gap-4",
  phoneForm: "flex flex-col gap-4",
} as const;

const defaultTag = "General";

const epochMonth = DateTime.makeUnsafe("1970-01-01T00:00:00Z");

const composerCancelMessage = (input: {
  readonly dueOpen: boolean;
  readonly now: DateTime.Utc;
  readonly priorityOpen: boolean;
  readonly tagOpen: boolean;
  readonly timeZone: string;
}): TaskComposerMessage => {
  if (input.dueOpen) {
    return TaskComposerMessageSchema.RequestedCloseDueDate({
      now: input.now,
      timeZone: input.timeZone,
    });
  }

  if (input.priorityOpen) {
    return TaskComposerMessageSchema.RequestedClosePriority();
  }

  if (input.tagOpen) {
    return TaskComposerMessageSchema.RequestedCloseTag();
  }

  return TaskComposerMessageSchema.RequestedCloseComposer();
};

export const TaskComposer = Html.component({
  events: TaskComposerEventsSchema,
  message: TaskComposerMessageSchema,
  model: TaskComposerModelSchema,
  name: "TaskComposer",
  props: TaskComposerPropsSchema,
  restore: false,
}).make({
  init: () => ({
    draftDueAt: null,
    draftDueDate: null,
    draftDueMonth: epochMonth,
    draftDueTime: null,
    draftPriority: "normal" as const,
    draftTag: "",
    draftTitle: "",
    dueOpen: false,
    keyboardHeight: 0,
    priorityOpen: false,
    tagOpen: false,
    tagQuery: "",
  }),
  subscriptions: () => [
    watchKeyboard((state) =>
      TaskComposerMessageSchema.KeyboardChanged({
        height: state.height,
        visible: state.visible,
      })
    ),
  ],
  update: {
    CommittedDraftDueDate: ($, { now, timeZone, value }) => {
      const draft = dueDraftForValue(value, timeZone, now);

      return $.evolve({
        draftDueAt: value,
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: false,
      });
    },
    CreatedTask: ($) => $.emit(TaskComposerEventsSchema.CreatedTask()),
    FailedTask: ($, { reason }) =>
      $.emit(TaskComposerEventsSchema.FailedTask({ reason })),
    KeyboardChanged: ($, { height, visible }) =>
      $.evolve({ keyboardHeight: visible ? height : 0 }),
    PickedDraftTag: ($, { value }) =>
      $.evolve({ draftTag: value, tagOpen: false, tagQuery: "" }),
    PickedDueDraftDay: ($) => $.model,
    RequestedCloseComposer: ($) =>
      $.emit(TaskComposerEventsSchema.RequestedCloseComposer()),
    RequestedCloseDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.model.draftDueAt, timeZone, now);

      return $.evolve({
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: false,
      });
    },
    RequestedClosePriority: ($) => $.evolve({ priorityOpen: false }),
    RequestedCloseTag: ($) => $.evolve({ tagOpen: false, tagQuery: "" }),
    RequestedOpenDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.model.draftDueAt, timeZone, now);

      return $.evolve({
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: true,
      });
    },
    RequestedOpenPriority: ($) => $.evolve({ priorityOpen: true }),
    RequestedOpenTag: ($) => $.evolve({ tagOpen: true }),
    SelectedDraftPriority: ($, { priority }) =>
      $.evolve({ draftPriority: priority, priorityOpen: false }).run(
        TriggerHaptic.make({ enabled: $.props.hapticsEnabled, style: "tick" })
      ),
    SubmittedComposer: ($) => {
      const title = Str.trim($.model.draftTitle);

      if (!title) {
        return $.emit(TaskComposerEventsSchema.FailedTask({ reason: "" }));
      }

      const tag = Str.trim($.model.draftTag) || defaultTag;

      return $.run(
        CreateTaskCommand.make({
          dueAt: $.model.draftDueAt,
          priority: $.model.draftPriority,
          tag,
          title,
        }).pipe(
          Command.match({
            onFailure: () =>
              TaskComposerMessageSchema.FailedTask({
                reason: "The task could not be created.",
              }),
            onSuccess: () => TaskComposerMessageSchema.CreatedTask(),
          })
        )
      );
    },
    UpdatedDraftTag: ($, { value }) => $.evolve({ draftTag: value }),
    UpdatedDraftTitle: ($, { value }) => $.evolve({ draftTitle: value }),
    UpdatedDueDraftDate: ($, { date }) =>
      $.evolve({
        draftDueDate: date,
        draftDueMonth: date ?? $.model.draftDueMonth,
      }),
    UpdatedDueDraftMonth: ($, { month }) => $.evolve({ draftDueMonth: month }),
    UpdatedDueDraftTime: ($, { time }) => $.evolve({ draftDueTime: time }),
    UpdatedTagQuery: ($, { value }) => $.evolve({ tagQuery: value }),
  },
  view: (h, model) => {
    const now = DateTime.nowUnsafe();
    const { phoneComposer } = h.props;

    const composerForm = h.form
      .class(composerLooks[phoneComposer ? "phoneForm" : "desktopForm"])
      .on("submit", TaskComposerMessageSchema.SubmittedComposer())
      .children(
        h.div
          .class(composerLooks[phoneComposer ? "phoneFields" : "desktopFields"])
          .attr("tabindex", phoneComposer ? undefined : "0")
          .children(
            phoneComposer
              ? h.div
                  .class("flex min-h-14 flex-wrap items-center gap-2 py-1.5")
                  .children(
                    h.h1
                      .class(
                        "m-0 flex-1 text-bar-title font-semibold text-foreground"
                      )
                      .children("New task"),
                    Button(h, {
                      props: {
                        disabled: Str.trim(model.draftTitle).length === 0,
                        type: "submit",
                      },
                      size: "touch",
                    })
                      .id("submit-task-btn")
                      .children("Create task")
                  )
              : h.div
                  .class("flex flex-row items-center justify-between")
                  .children(
                    SectionTitle(h, "New task"),
                    Button(h, {
                      class: "-me-2",
                      onPress:
                        TaskComposerMessageSchema.RequestedCloseComposer(),
                      size: "touch-icon",
                      variant: "ghost",
                    })
                      .id("close-composer-btn")
                      .attr("aria-label", "Close")
                      .children(
                        LucideIcon(h, { class: "size-5 shrink-0", icon: X })
                      )
                  ),
            TextField(h, {
              autofocus: !phoneComposer,
              id: "draft-title-input",
              label: "Title",
              name: "title",
              onInput: (value) =>
                TaskComposerMessageSchema.UpdatedDraftTitle({ value }),
              placeholder: "What needs doing?",
              value: model.draftTitle,
            }),
            PickerCombobox(h, {
              edgeToEdge: h.props.sheetEdgeToEdge,
              id: "draft-tag-combobox",
              insetBottom: h.props.insetBottom,
              items: h.props.tagItems,
              keyboardHeight: model.keyboardHeight,
              label: "Tag",
              onCleared: () =>
                TaskComposerMessageSchema.PickedDraftTag({ value: "" }),
              onInputValue: (value) =>
                TaskComposerMessageSchema.UpdatedDraftTag({ value }),
              onOpenChange: (open) =>
                open
                  ? TaskComposerMessageSchema.RequestedOpenTag()
                  : TaskComposerMessageSchema.RequestedCloseTag(),
              onPicked: (value) =>
                TaskComposerMessageSchema.PickedDraftTag({ value }),
              onQuery: (value) =>
                TaskComposerMessageSchema.UpdatedTagQuery({ value }),
              open: model.tagOpen,
              placeholder: defaultTag,
              query: model.tagQuery,
              surface: h.props.surface,
              value: model.draftTag === "" ? null : model.draftTag,
            }),
            PickerSelect(h, {
              edgeToEdge: h.props.sheetEdgeToEdge,
              id: "draft-priority-select",
              insetBottom: h.props.insetBottom,
              items: Arr.map(priorities, (priority) => ({
                label: priorityLabel[priority],
                value: priority,
              })),
              keyboardHeight: model.keyboardHeight,
              label: "Priority",
              onOpenChange: (open) =>
                open
                  ? TaskComposerMessageSchema.RequestedOpenPriority()
                  : TaskComposerMessageSchema.RequestedClosePriority(),
              onPicked: (value) =>
                TaskComposerMessageSchema.SelectedDraftPriority({
                  priority: Option.getOrElse(
                    Schema.decodeUnknownOption(PrioritySchema)(value),
                    () => model.draftPriority
                  ),
                }),
              open: model.priorityOpen,
              placeholder: "Select priority",
              surface: h.props.surface,
              value: model.draftPriority,
            }),
            PickerDateTime(h, {
              draftDate: model.draftDueDate,
              draftMonth: model.draftDueMonth,
              draftTime: model.draftDueTime,
              edgeToEdge: h.props.sheetEdgeToEdge,
              id: "draft-due-date-picker",
              insetBottom: h.props.insetBottom,
              keyboardHeight: model.keyboardHeight,
              label: "Due date",
              locale: h.props.locale,
              onCommit: (value) =>
                TaskComposerMessageSchema.CommittedDraftDueDate({
                  now,
                  timeZone: h.props.timeZone,
                  value,
                }),
              onDayPicked: () => TaskComposerMessageSchema.PickedDueDraftDay(),
              onDraftDate: (date) =>
                TaskComposerMessageSchema.UpdatedDueDraftDate({ date }),
              onDraftMonth: (month) =>
                TaskComposerMessageSchema.UpdatedDueDraftMonth({ month }),
              onDraftTime: (time) =>
                TaskComposerMessageSchema.UpdatedDueDraftTime({ time }),
              onOpenChange: (open) =>
                open
                  ? TaskComposerMessageSchema.RequestedOpenDueDate({
                      now,
                      timeZone: h.props.timeZone,
                    })
                  : TaskComposerMessageSchema.RequestedCloseDueDate({
                      now,
                      timeZone: h.props.timeZone,
                    }),
              open: model.dueOpen,
              surface: h.props.surface,
              timeZone: h.props.timeZone,
              value: model.draftDueAt,
            })
          ),
        ...(phoneComposer
          ? []
          : [
              h.div
                .id("composer-footer")
                .class(
                  "mt-1 flex shrink-0 flex-row items-center justify-end gap-2"
                )
                .children(
                  Button(h, {
                    onPress: TaskComposerMessageSchema.RequestedCloseComposer(),
                    size: "touch",
                    variant: "secondary",
                  }).children("Cancel"),
                  Button(h, {
                    props: { type: "submit" },
                    size: "touch",
                  })
                    .id("submit-task-btn")
                    .children("Create task")
                ),
            ])
      );

    if (phoneComposer) {
      return h.section
        .id("task-composer")
        .class("w-full")
        .children(composerForm);
    }

    return h.dialog
      .id("task-composer-dialog")
      .modal(true)
      .class(
        "open:flex fixed inset-0 m-auto h-fit max-h-dvh flex-col overflow-hidden p-0 rounded-xl bg-popover text-popover-foreground border border-border shadow-float ring-1 ring-border/60 w-full max-w-md"
      )
      .on(
        "cancel",
        () =>
          composerCancelMessage({
            dueOpen: model.dueOpen,
            now,
            priorityOpen: model.priorityOpen,
            tagOpen: model.tagOpen,
            timeZone: h.props.timeZone,
          }),
        { preventDefault: true }
      )
      .children(composerForm);
  },
});
