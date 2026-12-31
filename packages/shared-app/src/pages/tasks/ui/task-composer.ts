import { PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime, Predicate } from "effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Router, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, Form, TimeOfDay } from "effect/ui/kit";
import { X } from "lucide";

import { Button } from "#ui/button";
import {
  DialogBackdrop,
  DialogPopup,
  DialogTitle,
  DialogViewport,
} from "#ui/dialog";
import { FormRoot } from "#ui/form";

import { TriggerHaptic } from "../../../shared/device/index.ts";
import {
  ChoiceRow,
  DiscardDialog,
  FormActions,
  FormActionsSpacer,
  FormCard,
  dueDraftForValue,
  LucideIcon,
  PickerCombobox,
  PickerDateTime,
  TextRow,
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
  placement: Schema.Literals(["phone", "footer"]),
  sheetEdgeToEdge: Schema.Boolean,
  submitting: Schema.Boolean,
  surface: Schema.Literals(["popover", "sheet"]),
  tagItems: Schema.Array(
    Schema.Struct({ label: Schema.String, value: Schema.String })
  ),
  timeZone: Schema.String,
});

export const TaskComposerModelSchema = Schema.Struct({
  discard: Schema.NullOr(
    Schema.Union([
      Schema.Struct({ close: Schema.Literal(true) }),
      Router.Attempt,
    ])
  ),
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftDueDate: Schema.NullOr(Schema.DateTimeUtc),
  draftDueMonth: Schema.DateTimeUtc,
  draftDueTime: Schema.NullOr(TimeOfDay),
  draftNotes: Schema.String,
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
  PickedDraftTag: { value: Schema.String },
  PickedDueDraftDay: {},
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

const composerLooks = {
  desktopFields:
    "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto outline-none -m-1 p-1",
  desktopForm: "flex max-w-none min-h-0 flex-1 flex-col gap-4",
  phoneFields: "flex flex-col gap-4",
  phoneForm: "flex max-w-180 flex-col gap-4",
} as const;

const blankComposer: typeof TaskComposerModelSchema.Type = {
  discard: null,
  draftDueAt: null,
  draftDueDate: null,
  draftDueMonth: DateTime.makeUnsafe("1970-01-01T00:00:00Z"),
  draftDueTime: null,
  draftNotes: "",
  draftPriority: "normal" as const,
  draftTag: "",
  dueOpen: false,
  form: blankComposerForm,
  tagOpen: false,
  tagQuery: "",
};

const composerDirty = (model: typeof TaskComposerModelSchema.Type): boolean =>
  Str.trim(model.form.values.title) !== "" ||
  model.draftDueAt !== null ||
  model.draftPriority !== "normal" ||
  Str.trim(model.draftTag) !== "" ||
  Str.trim(model.draftNotes) !== "";

export const TaskComposer = Html.component({
  events: TaskComposerEventsSchema,
  message: TaskComposerMessageSchema,
  model: TaskComposerModelSchema,
  name: "TaskComposer",
  props: TaskComposerPropsSchema,
  restore: false,
}).make({
  init: () => blankComposer,
  subscriptions: ({ model, props }) =>
    composerDirty(model) && !props.submitting
      ? [
          Router.blocked("task-composer", (attempt) =>
            TaskComposerMessageSchema.Leaving({ attempt })
          ),
        ]
      : [],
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
    DiscardConfirmed: ($) => {
      const { discard } = $.model;

      if (discard === null) {
        return $.model;
      }

      if ("close" in discard) {
        return $.set(blankComposer).emit(
          TaskComposerEventsSchema.RequestedCloseComposer()
        );
      }

      return $.set(blankComposer).run(
        Router.Retry.make({ attempt: discard }).pipe(Command.asNoop)
      );
    },
    DiscardKept: ($) => $.evolve({ discard: null }),
    Leaving: ($, { attempt }) => $.evolve({ discard: attempt }),
    PickedDraftTag: ($, { value }) =>
      $.evolve({ draftTag: value, tagOpen: false, tagQuery: "" }),
    PickedDueDraftDay: ($) => $.model,
    RequestedCloseComposer: ($) => {
      if ($.model.discard !== null) {
        return $.model;
      }

      return composerDirty($.model)
        ? $.evolve({ discard: { close: true } })
        : $.emit(TaskComposerEventsSchema.RequestedCloseComposer());
    },
    RequestedCloseDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.model.draftDueAt, timeZone, now);

      return $.evolve({
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: false,
      });
    },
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
    RequestedOpenTag: ($) => $.evolve({ tagOpen: true }),
    SelectedDraftPriority: ($, { priority }) =>
      $.evolve({ draftPriority: priority }).run(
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
                  notes: $.model.draftNotes,
                  priority: $.model.draftPriority,
                  tag: Str.trim($.model.draftTag) || "General",
                  title: Str.trim(title),
                })
              ),
      });
    },
    UpdatedDraftTag: ($, { value }) => $.evolve({ draftTag: value }),
    UpdatedDraftNotes: ($, { value }) => $.evolve({ draftNotes: value }),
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
    const placement = phoneComposer ? h.props.placement : "footer";

    const titleField = TaskComposerValidation.validate(model.form).fields.title;

    const composerFields = h.div
      .class(composerLooks[phoneComposer ? "phoneFields" : "desktopFields"])
      .attr("tabindex", phoneComposer ? undefined : "0")
      .children(
        phoneComposer
          ? h.h1.class("m-0 text-title text-foreground").children("New task")
          : null,
        FormCard(h, {
          children: [
            TextRow(h, {
              autofocus: !phoneComposer,
              error: Predicate.isTagged(titleField, "Invalid")
                ? titleField.errors[0]
                : undefined,
              id: "draft-title-input",
              label: "Title",
              name: "title",
              onInput: (value) =>
                TaskComposerMessageSchema.UpdatedFormTitle({ value }),
              placeholder: "What needs doing?",
              size: "hero",
              value: titleField.value,
            }),
          ],
        }),
        FormCard(h, {
          children: [
            PickerDateTime(h, {
              draftDate: model.draftDueDate,
              draftMonth: model.draftDueMonth,
              draftTime: model.draftDueTime,
              edgeToEdge: h.props.sheetEdgeToEdge,
              id: "draft-due-date-picker",
              insetBottom: h.props.insetBottom,
              keyboardHeight: h.props.keyboardHeight,
              label: "Due",
              locale: h.props.locale,
              look: "row",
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
            }),
            ChoiceRow(h, {
              id: "draft-priority-select",
              label: "Priority",
              name: "priority",
              onPicked: (value) =>
                TaskComposerMessageSchema.SelectedDraftPriority({
                  priority: Option.getOrElse(
                    Schema.decodeUnknownOption(PrioritySchema)(value),
                    () => model.draftPriority
                  ),
                }),
              options: [
                { label: "Low", value: "low" },
                { label: "Normal", value: "normal" },
                { label: "High", value: "high" },
              ],
              value: model.draftPriority,
            }),
            PickerCombobox(h, {
              edgeToEdge: h.props.sheetEdgeToEdge,
              id: "draft-tag-combobox",
              insetBottom: h.props.insetBottom,
              items: h.props.tagItems,
              keyboardHeight: h.props.keyboardHeight,
              label: "Tag",
              look: "row",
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
              placeholder: "General",
              query: model.tagQuery,
              surface: h.props.surface,
              value: model.draftTag === "" ? null : model.draftTag,
            }),
            TextRow(h, {
              id: "draft-notes-input",
              label: "Notes",
              multiline: true,
              name: "notes",
              onInput: (value) =>
                TaskComposerMessageSchema.UpdatedDraftNotes({ value }),
              optional: true,
              placeholder: "Add a note",
              value: model.draftNotes,
            }),
          ],
        }),
        FormActionsSpacer(h, {
          insetBottom: h.props.insetBottom,
          keyboardHeight: h.props.keyboardHeight,
          placement,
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
          h.props.failure === ""
            ? null
            : h.p
                .id("composer-error")
                .attr("role", "alert")
                .class("m-0 text-sm text-destructive")
                .children(h.props.failure),
          FormActions(h, {
            cancel:
              placement === "footer"
                ? {
                    label: "Cancel",
                    onPress: TaskComposerMessageSchema.RequestedCloseComposer(),
                  }
                : undefined,
            insetBottom: h.props.insetBottom,
            keyboardHeight: h.props.keyboardHeight,
            placement,
            submit: {
              busy: h.props.submitting,
              busyLabel: "Creating…",
              id: "submit-task-btn",
              label: "Create",
            },
          }),
          DiscardDialog(h, {
            id: "composer-discard",
            onDiscard: TaskComposerMessageSchema.DiscardConfirmed(),
            onKeepEditing: TaskComposerMessageSchema.DiscardKept(),
            open: model.discard !== null,
          })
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
          if (
            reason === "outside-press" ||
            (!model.dueOpen && !model.tagOpen)
          ) {
            return TaskComposerMessageSchema.RequestedCloseComposer();
          }

          if (model.dueOpen) {
            return TaskComposerMessageSchema.RequestedCloseDueDate({
              now,
              timeZone: h.props.timeZone,
            });
          }

          return TaskComposerMessageSchema.RequestedCloseTag();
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
