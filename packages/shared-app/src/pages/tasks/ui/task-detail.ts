import { stageOf } from "@ns-effect-ui/domain";
import type { Task, UpdateTask } from "@ns-effect-ui/domain";
import { DateTime, Predicate } from "effect";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Command, Router } from "effect/ui";
import { Html } from "effect/ui/html";
import { Form } from "effect/ui/kit";
import { Check, X } from "lucide";

import { Button } from "#ui/button";
import { FormRoot } from "#ui/form";

import { UpdateTaskCommand } from "../../../shared/api/index.ts";
import {
  DiscardDialog,
  FormActions,
  FormActionsSpacer,
  LucideIcon,
  dueDraftForOpen,
  dueDraftForValue,
} from "../../../shared/ui/blocks/index.ts";
import { TaskComposerValidation } from "./task-composer.ts";
import { detailFields } from "./task-detail-fields.ts";
import type { TaskDetailMessage } from "./task-detail-fields.ts";
import {
  TaskDetailEventsSchema,
  TaskDetailMessageSchema,
  TaskDetailModelSchema,
  TaskDetailPropsSchema,
  formatDateTime,
} from "./task-detail-schema.ts";

export {
  TaskDetailEventsSchema,
  TaskDetailMessageSchema,
} from "./task-detail-schema.ts";

const epochMonth = DateTime.makeUnsafe("1970-01-01T00:00:00Z");

const dueParts = (
  selected: (typeof TaskDetailPropsSchema.Type)["selected"],
  timeZone: string
) => {
  if (selected === null) {
    return {
      draftDueAt: null,
      due: { date: null, month: epochMonth, time: null },
    };
  }

  return {
    draftDueAt: selected.dueAt ?? null,
    due: dueDraftForValue(
      selected.dueAt ?? null,
      timeZone,
      DateTime.nowUnsafe()
    ),
  };
};

const initialModel = (
  selected: (typeof TaskDetailPropsSchema.Type)["selected"],
  timeZone: string
) => ({
  ...dueParts(selected, timeZone),
  discard: null,
  dueOpen: false,
  draftNotes: selected?.notes ?? "",
  draftPriority: selected?.priority ?? "normal",
  draftStage: selected === null ? "todo" : stageOf(selected),
  draftTag: selected?.tag ?? "",
  notesOpen: (selected?.notes ?? "") !== "",
  error: "",
  form: TaskComposerValidation.init({ title: selected?.title ?? "" }),
  saving: false,
});

type DetailModel = typeof TaskDetailModelSchema.Type;

type DetailSelected = NonNullable<
  (typeof TaskDetailPropsSchema.Type)["selected"]
>;

const detailDirty = (selected: DetailSelected, model: DetailModel): boolean =>
  Str.trim(model.form.values.title) !== selected.title ||
  model.draftNotes !== selected.notes ||
  model.draftPriority !== selected.priority ||
  model.draftStage !== stageOf(selected) ||
  Str.trim(model.draftTag) !== selected.tag ||
  (model.draftDueAt ?? null)?.epochMilliseconds !==
    (selected.dueAt ?? null)?.epochMilliseconds;

const partialUpdate = (
  selected: DetailSelected,
  model: DetailModel,
  title: string
): UpdateTask => {
  let update: UpdateTask = { id: selected.id };

  if (Str.trim(title) !== selected.title) {
    update = { ...update, title: Str.trim(title) };
  }

  if (model.draftNotes !== selected.notes) {
    update = { ...update, notes: model.draftNotes };
  }

  if (model.draftPriority !== selected.priority) {
    update = { ...update, priority: model.draftPriority };
  }

  if (model.draftStage !== stageOf(selected)) {
    update = { ...update, stage: model.draftStage };
  }

  if (Str.trim(model.draftTag) !== selected.tag) {
    update = { ...update, tag: Str.trim(model.draftTag) };
  }

  if (
    (model.draftDueAt ?? null)?.epochMilliseconds !==
    (selected.dueAt ?? null)?.epochMilliseconds
  ) {
    update = { ...update, dueAt: model.draftDueAt };
  }

  return update;
};

const MissingTask = (h: Html.H<TaskDetailMessage>) =>
  h.div.class("flex flex-col gap-4").children(
    h.h1.class("m-0 text-title text-foreground").children("Task not found"),
    h.p
      .class("m-0 text-sm text-muted-foreground")
      .children("This task no longer exists."),
    Button(h, {
      onPress: TaskDetailMessageSchema.ClosedDetail(),
      size: "touch",
      variant: "secondary",
    }).children("Back to tasks")
  );

const TaskContent = (
  h: Html.H<TaskDetailMessage>,
  model: DetailModel,
  props: typeof TaskDetailPropsSchema.Type,
  selected: Task
) => {
  const editable = selected.canEdit;
  const dirty = editable && detailDirty(selected, model);

  const validated = TaskComposerValidation.validate(model.form);
  const titleField = validated.fields.title;

  const fields = detailFields(
    h,
    model,
    props,
    {
      error: Predicate.isTagged(titleField, "Invalid")
        ? titleField.errors[0]
        : undefined,
      value: titleField.value,
    },
    editable
  );

  const fact = (label: string, text: string) =>
    h.div
      .class("flex flex-col gap-1")
      .children(
        h.span
          .class("text-sm leading-snug font-semibold text-muted-foreground")
          .children(label),
        h.p.class("m-0 text-sm text-foreground").children(text)
      );

  return h.div.class("flex flex-col gap-5").children(
    h.div.class("flex flex-row items-start justify-end gap-2").children(
      Button(h, {
        class: "-me-2",
        onPress: TaskDetailMessageSchema.ClosedDetail(),
        size: "touch-icon",
        variant: "ghost",
      })
        .attr("aria-label", "Close task")
        .children(LucideIcon(h, { class: "size-5 shrink-0", icon: X }))
    ),
    Form(h, {
      onEmit: {
        Submitted: () => TaskDetailMessageSchema.SubmittedDetail(),
      },
      view: (form) =>
        FormRoot(h, form).children(
          fields,
          model.error === ""
            ? null
            : h.p
                .id("detail-error")
                .attr("role", "alert")
                .class("m-0 text-sm text-destructive")
                .children(model.error),
          editable
            ? FormActions(h, {
                cancel:
                  props.placement === "footer"
                    ? {
                        label: "Cancel",
                        onPress: TaskDetailMessageSchema.ClosedDetail(),
                      }
                    : undefined,
                insetBottom: props.insetBottom,
                keyboardHeight: props.keyboardHeight,
                placement: props.placement,
                submit: {
                  busy: model.saving,
                  busyLabel: "Saving…",
                  disabled: !dirty,
                  icon: Check,
                  id: "save-task-btn",
                  label: "Save",
                },
              })
            : null,
          DiscardDialog(h, {
            id: "detail-discard",
            onDiscard: TaskDetailMessageSchema.DiscardConfirmed(),
            onKeepEditing: TaskDetailMessageSchema.DiscardKept(),
            open: model.discard !== null,
          })
        ),
    }),
    fact(
      "Created",
      formatDateTime(selected.createdAt, props.locale, props.timeZone)
    ),
    selected.startedAt === null
      ? null
      : fact(
          "Started",
          formatDateTime(selected.startedAt, props.locale, props.timeZone)
        ),
    selected.canDelete
      ? Button(h, {
          onPress: TaskDetailMessageSchema.RequestedDelete(),
          size: "touch",
          variant: "destructive",
        }).children("Delete task")
      : null,
    FormActionsSpacer(h, {
      insetBottom: props.insetBottom,
      keyboardHeight: props.keyboardHeight,
      placement: props.placement,
    })
  );
};

export const TaskDetail = Html.component({
  events: TaskDetailEventsSchema,
  message: TaskDetailMessageSchema,
  model: TaskDetailModelSchema,
  name: "TaskDetail",
  props: TaskDetailPropsSchema,
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: ($) => initialModel($.props.selected, $.props.timeZone),
  onPropsChange: (props, previous) =>
    props.selected?.id === previous.selected?.id &&
    props.tasksState === previous.tasksState
      ? undefined
      : TaskDetailMessageSchema.SelectedTaskChanged({
          selected: props.selected,
        }),
  subscriptions: ({ model, props }) =>
    props.selected !== null &&
    props.selected.canEdit &&
    !model.saving &&
    detailDirty(props.selected, model)
      ? [
          Router.blocked("task-detail", (attempt) =>
            TaskDetailMessageSchema.Leaving({ attempt })
          ),
        ]
      : [],
  update: {
    ClosedDetail: ($) => {
      const { selected } = $.props;

      if (selected === null) {
        return $.emit(TaskDetailEventsSchema.Closed());
      }

      if ($.model.discard !== null) {
        return $.model;
      }

      return detailDirty(selected, $.model)
        ? $.evolve({ discard: { close: true } })
        : $.emit(TaskDetailEventsSchema.Closed());
    },
    DiscardConfirmed: ($) => {
      const { discard } = $.model;

      if (discard === null) {
        return $.model;
      }

      const saved = initialModel($.props.selected, $.props.timeZone);

      if ("close" in discard) {
        return $.set(saved).emit(TaskDetailEventsSchema.Closed());
      }

      return $.set(saved).run(
        Router.Retry.make({ attempt: discard }).pipe(Command.asNoop)
      );
    },
    DiscardKept: ($) => $.evolve({ discard: null }),
    Leaving: ($, { attempt }) => $.evolve({ discard: attempt }),
    CommittedDue: ($, { now, timeZone, value }) =>
      $.evolve({
        draftDueAt: value,
        due: dueDraftForValue(value, timeZone, now),
        dueOpen: false,
      }),
    DueDraftDate: ($, { date }) =>
      $.evolve({
        due: { date, month: date ?? $.model.due.month, time: $.model.due.time },
      }),
    PickedDueDay: ($) => $.model,
    RevealedNotes: ($) => $.evolve({ notesOpen: true }),
    DueDraftDateTime: ($, { date, time }) =>
      $.evolve({ due: { date, month: date, time } }),
    DueDraftMonth: ($, { month }) =>
      $.evolve({ due: { ...$.model.due, month } }),
    DueDraftTime: ($, { time }) => $.evolve({ due: { ...$.model.due, time } }),
    RequestedDelete: ($) =>
      $.props.selected === null
        ? $.model
        : $.emit(
            TaskDetailEventsSchema.Deleted({
              id: $.props.selected.id,
              title: $.props.selected.title,
            })
          ),
    SaveFailed: ($, { reason }) => $.evolve({ error: reason, saving: false }),
    Saved: ($, { task }) => {
      const due = dueParts(task, $.props.timeZone);

      return $.evolve({
        discard: null,
        draftDueAt: due.draftDueAt,
        draftNotes: task.notes,
        draftPriority: task.priority,
        draftStage: stageOf(task),
        draftTag: task.tag,
        notesOpen: task.notes !== "",
        due: due.due,
        dueOpen: false,
        error: "",
        form: TaskComposerValidation.init({ title: task.title }),
        saving: false,
      }).emit(TaskDetailEventsSchema.Updated({ task }));
    },
    SelectedDraftPriority: ($, { priority }) =>
      $.evolve({ draftPriority: priority }),
    SelectedDraftStage: ($, { stage }) => $.evolve({ draftStage: stage }),
    SelectedTaskChanged: ($, { selected }) => {
      const due = dueParts(selected, $.props.timeZone);

      return $.evolve({
        discard: null,
        draftDueAt: due.draftDueAt,
        draftNotes: selected?.notes ?? "",
        draftPriority: selected?.priority ?? "normal",
        draftStage: selected === null ? "todo" : stageOf(selected),
        draftTag: selected?.tag ?? "",
        notesOpen: (selected?.notes ?? "") !== "",
        due: due.due,
        dueOpen: false,
        error: "",
        form: TaskComposerValidation.init({ title: selected?.title ?? "" }),
        saving: false,
      });
    },
    SubmittedDetail: ($) => {
      const { selected } = $.props;

      if (selected === null || !selected.canEdit || $.model.saving) {
        return $.model;
      }

      const form = TaskComposerValidation.submit($.model.form);

      return Option.match(TaskComposerValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ title }) => {
          const update = partialUpdate(selected, $.model, title);

          return update.title === undefined &&
            update.notes === undefined &&
            update.priority === undefined &&
            update.stage === undefined &&
            update.tag === undefined &&
            update.dueAt === undefined
            ? $.evolve({ form })
            : $.evolve({ error: "", form, saving: true }).run(
                UpdateTaskCommand.make(update).pipe(
                  Command.match({
                    onFailure: () =>
                      TaskDetailMessageSchema.SaveFailed({
                        reason: "The task could not be saved.",
                      }),
                    onSuccess: (task) =>
                      TaskDetailMessageSchema.Saved({ task }),
                  })
                )
              );
        },
      });
    },
    UpdatedDraftNotes: ($, { value }) => $.evolve({ draftNotes: value }),
    UpdatedDraftTag: ($, { value }) => $.evolve({ draftTag: value }),
    UpdatedFormTitle: ($, { value }) =>
      $.evolve({
        form: TaskComposerValidation.change($.model.form, "title", value),
      }),
    ToggledDue: ($, { now, open, timeZone }) =>
      $.evolve({
        due: open
          ? dueDraftForOpen($.model.draftDueAt, timeZone, now)
          : dueDraftForValue($.model.draftDueAt, timeZone, now),
        dueOpen: open,
      }),
  },
  view: (h, model) => {
    const { panel, selected, tasksState } = h.props;

    let content;

    if (selected !== null) {
      content = TaskContent(h, model, h.props, selected);
    } else if (tasksState === "loading") {
      content = h.div
        .id("task-detail")
        .class("flex flex-col gap-4")
        .children(
          h.h1.class("m-0 text-title text-foreground").children("Loading task")
        );
    } else if (tasksState === "failed") {
      content = h.div
        .id("task-detail")
        .class("flex flex-col gap-4")
        .children(
          h.h1
            .class("m-0 text-title text-foreground")
            .children("Could not load tasks"),
          h.p
            .class("m-0 text-sm text-muted-foreground")
            .children("Check your connection and reload the page.")
        );
    } else {
      content = MissingTask(h);
    }

    return panel
      ? h.aside
          .id("task-detail")
          .class(
            "flex min-h-0 w-95 shrink-0 flex-col overflow-y-auto rounded-xl border border-border bg-card p-5"
          )
          .children(content)
      : h.main
          .id("task-detail")
          .class("mx-auto w-full max-w-2xl px-4 pt-5 pb-8")
          .children(content);
  },
});
