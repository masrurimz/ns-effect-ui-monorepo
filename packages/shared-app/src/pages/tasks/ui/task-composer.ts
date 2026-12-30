import { PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime, Predicate } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, Field, Form, TimeOfDay } from "effect/ui/kit";
import { X } from "lucide";

import { Button } from "#ui/button";
import {
  DialogBackdrop,
  DialogPopup,
  DialogTitle,
  DialogViewport,
} from "#ui/dialog";
import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
import { FormRoot } from "#ui/form";
import { Input } from "#ui/input";

import { TriggerHaptic } from "../../../shared/device/index.ts";
import {
  dueDraftForValue,
  LucideIcon,
  PickerCombobox,
  PickerDateTime,
  PickerSelect,
  priorities,
  priorityLabel,
} from "../../../shared/ui/blocks/index.ts";

export const TaskComposerValidation = Validation.make({
  title: { required: "Give the task a title" },
});

const blankComposerForm = TaskComposerValidation.init({ title: "" });

export const TaskComposerPropsSchema = Schema.Struct({
  failure: Schema.String,
  insetBottom: Schema.Finite,
  keyboardHeight: Schema.Finite,
  locale: Schema.UndefinedOr(Schema.String),
  phoneComposer: Schema.Boolean,
  sheetEdgeToEdge: Schema.Boolean,
  submitting: Schema.Boolean,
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
  dueOpen: Schema.Boolean,
  form: TaskComposerValidation.State,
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
  UpdatedFormTitle: { value: Schema.String },
  UpdatedDueDraftDate: { date: Schema.NullOr(Schema.DateTimeUtc) },
  UpdatedDueDraftMonth: { month: Schema.DateTimeUtc },
  UpdatedDueDraftTime: { time: Schema.NullOr(TimeOfDay) },
  UpdatedTagQuery: { value: Schema.String },
});

export type TaskComposerMessage = typeof TaskComposerMessageSchema.Type;

export const TaskComposerEventsSchema = UiSchema.TaggedEnum({
  FailedTask: { reason: Schema.String },
  RequestedCloseComposer: {},
  SubmittedDraft: {
    dueAt: Schema.NullOr(Schema.DateTimeUtc),
    priority: PrioritySchema,
    tag: Schema.String,
    title: Schema.String,
  },
});

const composerLooks = {
  desktopFields:
    "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto outline-none -m-1 p-1",
  desktopForm: "flex min-h-0 flex-1 flex-col gap-4",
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
    dueOpen: false,
    form: blankComposerForm,
    priorityOpen: false,
    tagOpen: false,
    tagQuery: "",
  }),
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
        TriggerHaptic.make({ style: "tick" })
      ),
    SubmittedComposer: ($) => {
      const form = TaskComposerValidation.submit($.model.form);

      return Option.match(TaskComposerValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ title }) =>
          $.props.submitting
            ? $.evolve({ form })
            : $.evolve({ form }).emit(
                TaskComposerEventsSchema.SubmittedDraft({
                  dueAt: $.model.draftDueAt,
                  priority: $.model.draftPriority,
                  tag: Str.trim($.model.draftTag) || defaultTag,
                  title: Str.trim(title),
                })
              ),
      });
    },
    UpdatedDraftTag: ($, { value }) => $.evolve({ draftTag: value }),
    UpdatedFormTitle: ($, { value }) =>
      $.evolve({
        form: TaskComposerValidation.change($.model.form, "title", value),
      }),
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

    const { fields } = TaskComposerValidation.validate(model.form);
    const titleField = fields.title;

    const composerFields = h.div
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
                    disabled: h.props.submitting,
                    type: "submit",
                  },
                  size: "touch",
                })
                  .id("submit-task-btn")
                  .children("Create task")
              )
          : null,
        Field(h, {
          key: "draft-title-input",
          props: {
            id: "draft-title-input",
            invalid: Predicate.isTagged(titleField, "Invalid"),
          },
          view: (field) =>
            FieldRoot(h, field).children(
              FieldLabel(h, field).children("Title"),
              field
                .control(
                  Input(h, {
                    onUpdate: ({ value }) =>
                      TaskComposerMessageSchema.UpdatedFormTitle({
                        value,
                      }),
                    props: { value: titleField.value },
                  })
                )
                .attrs({
                  autofocus: phoneComposer ? undefined : "",
                  name: "title",
                  placeholder: "What needs doing?",
                }),
              Predicate.isTagged(titleField, "Invalid")
                ? (FieldError(h, field)?.children(titleField.errors[0]) ?? null)
                : null
            ),
        }),
        h.props.failure === ""
          ? null
          : h.p
              .id("composer-error")
              .attr("role", "alert")
              .class("m-0 text-sm text-destructive")
              .children(h.props.failure),
        PickerCombobox(h, {
          edgeToEdge: h.props.sheetEdgeToEdge,
          id: "draft-tag-combobox",
          insetBottom: h.props.insetBottom,
          items: h.props.tagItems,
          keyboardHeight: h.props.keyboardHeight,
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
          keyboardHeight: h.props.keyboardHeight,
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
          keyboardHeight: h.props.keyboardHeight,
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
      );

    const composerForm = Form(h, {
      onEmit: {
        Submitted: () => TaskComposerMessageSchema.SubmittedComposer(),
      },
      view: (form) =>
        FormRoot(h, form, {
          class: composerLooks[phoneComposer ? "phoneForm" : "desktopForm"],
        }).children(
          composerFields,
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
                      onPress:
                        TaskComposerMessageSchema.RequestedCloseComposer(),
                      size: "touch",
                      variant: "secondary",
                    }).children("Cancel"),
                    Button(h, {
                      props: {
                        disabled: h.props.submitting,
                        type: "submit",
                      },
                      size: "touch",
                    })
                      .id("submit-task-btn")
                      .children("Create task")
                  ),
              ])
        ),
    });

    if (phoneComposer) {
      return h.section
        .id("task-composer")
        .class("w-full")
        .children(composerForm);
    }

    return Dialog(h, {
      onEmit: {
        RequestedClose: ({ reason }) => {
          if (reason === "outside-press") {
            return TaskComposerMessageSchema.RequestedCloseComposer();
          }

          return composerCancelMessage({
            dueOpen: model.dueOpen,
            now,
            priorityOpen: model.priorityOpen,
            tagOpen: model.tagOpen,
            timeZone: h.props.timeZone,
          });
        },
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
      },
      props: { id: "task-composer-dialog", open: true },
      view: (dialog) => {
        const portal = dialog.portal(h.div);

        if (portal === undefined) {
          return h.div;
        }

        return portal.children(
          DialogBackdrop(h, dialog),
          DialogViewport(h, dialog).children(
            DialogPopup(h, dialog).children(
              h.div
                .class("flex flex-row items-center justify-between gap-2")
                .children(
                  DialogTitle(h, dialog).children("New task"),
                  Button(h, {
                    class: "-my-2 -me-3",
                    onPress: TaskComposerMessageSchema.RequestedCloseComposer(),
                    size: "touch-icon",
                    variant: "ghost",
                  })
                    .id("close-composer-btn")
                    .attr("aria-label", "Close")
                    .children(
                      LucideIcon(h, { class: "size-5 shrink-0", icon: X })
                    )
                ),
              composerForm
            )
          )
        );
      },
    });
  },
});
