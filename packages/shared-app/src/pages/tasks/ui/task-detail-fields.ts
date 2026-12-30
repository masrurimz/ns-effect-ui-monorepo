import { PrioritySchema, TaskStageSchema, stageOf } from "@ns-effect-ui/domain";
import { DateTime, Predicate } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { Html } from "effect/ui/html";
import { Field } from "effect/ui/kit";

import { FieldError, FieldLabel, FieldRoot } from "#ui/field";
import { Input } from "#ui/input";
import { Textarea } from "#ui/textarea";

import {
  PickerSelect,
  PickerDateTime,
  priorityLabel,
  stageLabel,
  stages,
  priorities,
} from "../../../shared/ui/blocks/index.ts";
import type { TaskComposerValidation } from "./task-composer.ts";
import {
  TaskDetailMessageSchema,
  formatDateTime,
} from "./task-detail-schema.ts";
import type {
  TaskDetailModelSchema,
  TaskDetailPropsSchema,
} from "./task-detail-schema.ts";

export type TaskDetailMessage = typeof TaskDetailMessageSchema.Type;

export const detailFields = (
  h: Html.H<TaskDetailMessage>,
  model: typeof TaskDetailModelSchema.Type,
  props: typeof TaskDetailPropsSchema.Type,
  titleField: ReturnType<
    typeof TaskComposerValidation.validate
  >["fields"]["title"]
) =>
  h.div.class("flex flex-col gap-3").children(
    Field(h, {
      key: "detail-title-input",
      props: {
        id: "detail-title-input",
        invalid: Predicate.isTagged(titleField, "Invalid"),
      },
      view: (field) =>
        FieldRoot(h, field).children(
          FieldLabel(h, field).children("Title"),
          field
            .control(
              Input(h, {
                onUpdate: ({ value }) =>
                  TaskDetailMessageSchema.UpdatedFormTitle({ value }),
                props: { value: titleField.value },
              })
            )
            .attrs({ name: "title" }),
          Predicate.isTagged(titleField, "Invalid")
            ? (FieldError(h, field)?.children(titleField.errors[0]) ?? null)
            : null
        ),
    }),
    PickerSelect(h, {
      id: "detail-priority-select",
      key: "detail-priority-select",
      insetBottom: props.insetBottom,
      items: Arr.map(priorities, (priority) => ({
        label: priorityLabel[priority],
        value: priority,
      })),
      keyboardHeight: props.keyboardHeight,
      label: "Priority",
      onOpenChange: (open) => TaskDetailMessageSchema.ToggledPriority({ open }),
      onPicked: (value) =>
        TaskDetailMessageSchema.SelectedDraftPriority({
          priority: Option.getOrElse(
            Schema.decodeUnknownOption(PrioritySchema)(value),
            () => model.draftPriority
          ),
        }),
      open: model.priorityOpen,
      placeholder: "Select priority",
      surface: "popover",
      value: model.draftPriority,
    }),
    PickerSelect(h, {
      id: "detail-stage-select",
      key: "detail-stage-select",
      insetBottom: props.insetBottom,
      items: Arr.map(stages, (stage) => ({
        label: stageLabel[stage],
        value: stage,
      })),
      keyboardHeight: props.keyboardHeight,
      label: "Stage",
      onOpenChange: (open) => TaskDetailMessageSchema.ToggledStage({ open }),
      onPicked: (value) =>
        TaskDetailMessageSchema.SelectedDraftStage({
          stage: Option.getOrElse(
            Schema.decodeUnknownOption(TaskStageSchema)(value),
            () => model.draftStage
          ),
        }),
      open: model.stageOpen,
      placeholder: "Select stage",
      surface: "popover",
      value: model.draftStage,
    }),
    PickerDateTime(h, {
      draftDate: model.due.date,
      draftMonth: model.due.month,
      draftTime: model.due.time,
      id: "detail-due-date-picker",
      insetBottom: props.insetBottom,
      keyboardHeight: props.keyboardHeight,
      label: "Due date and time",
      locale: props.locale,
      onCommit: (value) =>
        TaskDetailMessageSchema.CommittedDue({
          now: DateTime.nowUnsafe(),
          timeZone: props.timeZone,
          value,
        }),
      onDayPicked: () => TaskDetailMessageSchema.PickedDueDay(),
      onDraftDate: (date) => TaskDetailMessageSchema.DueDraftDate({ date }),
      onDraftMonth: (month) => TaskDetailMessageSchema.DueDraftMonth({ month }),
      onDraftTime: (time) => TaskDetailMessageSchema.DueDraftTime({ time }),
      onOpenChange: (open) =>
        TaskDetailMessageSchema.ToggledDue({
          now: DateTime.nowUnsafe(),
          open,
          timeZone: props.timeZone,
        }),
      open: model.dueOpen,
      surface: props.surface,
      timeZone: props.timeZone,
      value: model.draftDueAt,
    }),
    Field(h, {
      key: "detail-tag-input",
      props: { id: "detail-tag-input" },
      view: (field) =>
        FieldRoot(h, field).children(
          FieldLabel(h, field).children("Tag"),
          field
            .control(
              Input(h, {
                onUpdate: ({ value }) =>
                  TaskDetailMessageSchema.UpdatedDraftTag({ value }),
                props: { value: model.draftTag },
              })
            )
            .attrs({ name: "tag" })
        ),
    }),
    Field(h, {
      key: "detail-notes-input",
      props: { id: "detail-notes-input" },
      view: (field) =>
        FieldRoot(h, field).children(
          FieldLabel(h, field).children("Notes"),
          field
            .control(Textarea(h))
            .value(model.draftNotes)
            .on("input", ({ value }) =>
              TaskDetailMessageSchema.UpdatedDraftNotes({ value })
            )
            .attr("placeholder", "Add a note")
        ),
    })
  );

export const detailFacts = (
  h: Html.H<TaskDetailMessage>,
  selected: NonNullable<(typeof TaskDetailPropsSchema.Type)["selected"]>,
  props: typeof TaskDetailPropsSchema.Type
) => {
  const fact = (label: string, text: string) =>
    h.div
      .class("flex flex-col gap-1")
      .children(
        h.span
          .class("text-sm leading-snug font-semibold text-muted-foreground")
          .children(label),
        h.p.class("m-0 text-sm text-foreground").children(text)
      );

  return h.div
    .class("flex flex-col gap-3")
    .children(
      fact("Title", selected.title),
      fact("Priority", priorityLabel[selected.priority]),
      fact("Stage", stageLabel[stageOf(selected)]),
      fact("Tag", selected.tag),
      fact(
        "Due",
        selected.dueAt === undefined || selected.dueAt === null
          ? "No date"
          : formatDateTime(selected.dueAt, props.locale, props.timeZone)
      ),
      fact("Notes", selected.notes === "" ? "No notes" : selected.notes)
    );
};
