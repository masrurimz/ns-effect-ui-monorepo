import { PrioritySchema, TaskStageSchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { Html } from "effect/ui/html";

import {
  ChoiceRow,
  FormCard,
  PickerDateTime,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import { TaskDetailMessageSchema } from "./task-detail-schema.ts";
import type {
  TaskDetailModelSchema,
  TaskDetailPropsSchema,
} from "./task-detail-schema.ts";

export type TaskDetailMessage = typeof TaskDetailMessageSchema.Type;

const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Normal", value: "normal" },
  { label: "High", value: "high" },
] as const;

const stageOptions = [
  { label: "To do", value: "todo" },
  { label: "Doing", value: "doing" },
  { label: "Done", value: "done" },
] as const;

export const detailFields = (
  h: Html.H<TaskDetailMessage>,
  model: typeof TaskDetailModelSchema.Type,
  props: typeof TaskDetailPropsSchema.Type,
  title: { readonly error: string | undefined; readonly value: string },
  editable: boolean
) => {
  const locked = !editable;

  return h.div.class("flex flex-col gap-4").children(
    FormCard(h, {
      children: [
        TextRow(h, {
          error: title.error,
          id: "detail-title-input",
          label: "Title",
          locked,
          name: "title",
          onInput: (value) =>
            TaskDetailMessageSchema.UpdatedFormTitle({ value }),
          placeholder: "What needs doing?",
          size: "hero",
          value: title.value,
        }),
      ],
    }),
    FormCard(h, {
      children: [
        PickerDateTime(h, {
          draftDate: model.due.date,
          draftMonth: model.due.month,
          draftTime: model.due.time,
          id: "detail-due-date-picker",
          insetBottom: props.insetBottom,
          keyboardHeight: props.keyboardHeight,
          label: "Due",
          locale: props.locale,
          locked,
          look: "row",
          onCommit: (value) =>
            TaskDetailMessageSchema.CommittedDue({
              now: DateTime.nowUnsafe(),
              timeZone: props.timeZone,
              value,
            }),
          onDayPicked: () => TaskDetailMessageSchema.PickedDueDay(),
          onDraftDate: (date) => TaskDetailMessageSchema.DueDraftDate({ date }),
          onDraftMonth: (month) =>
            TaskDetailMessageSchema.DueDraftMonth({ month }),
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
        ChoiceRow(h, {
          id: "detail-priority-select",
          label: "Priority",
          locked,
          name: "priority",
          onPicked: (value) =>
            TaskDetailMessageSchema.SelectedDraftPriority({
              priority: Option.getOrElse(
                Schema.decodeUnknownOption(PrioritySchema)(value),
                () => model.draftPriority
              ),
            }),
          options: priorityOptions,
          value: model.draftPriority,
        }),
        ChoiceRow(h, {
          id: "detail-stage-select",
          label: "Stage",
          locked,
          name: "stage",
          onPicked: (value) =>
            TaskDetailMessageSchema.SelectedDraftStage({
              stage: Option.getOrElse(
                Schema.decodeUnknownOption(TaskStageSchema)(value),
                () => model.draftStage
              ),
            }),
          options: stageOptions,
          value: model.draftStage,
        }),
        TextRow(h, {
          id: "detail-tag-input",
          label: "Tag",
          locked,
          name: "tag",
          onInput: (value) =>
            TaskDetailMessageSchema.UpdatedDraftTag({ value }),
          value: model.draftTag,
        }),
        TextRow(h, {
          id: "detail-notes-input",
          label: "Notes",
          locked,
          multiline: true,
          name: "notes",
          onInput: (value) =>
            TaskDetailMessageSchema.UpdatedDraftNotes({ value }),
          optional: true,
          placeholder: "Add a note",
          value: model.draftNotes,
        }),
      ],
    })
  );
};
