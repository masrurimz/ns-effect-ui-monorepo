import { PrioritySchema, TaskStageSchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { Html } from "effect/ui/html";

import {
  AddRowButton,
  ChoiceRow,
  FormCard,
  TextRow,
} from "../../../shared/ui/blocks/index.ts";
import { TaskDetailMessageSchema } from "./task-detail-schema.ts";
import type {
  TaskDetailModelSchema,
  TaskDetailPropsSchema,
} from "./task-detail-schema.ts";
import {
  dueAtForShortcut,
  dueChoiceFor,
  dueChoiceRow,
  dueDateTimePicker,
  formatDuePick,
  notesTextRow,
  priorityChoiceRow,
} from "./task-form-rows.ts";

export type TaskDetailMessage = typeof TaskDetailMessageSchema.Type;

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

  const now = DateTime.nowUnsafe();
  const dueChoice = dueChoiceFor(model.draftDueAt, props.timeZone, now);
  const notesVisible = locked || model.notesOpen || model.draftNotes !== "";

  const dueRow = dueChoiceRow(h, {
    id: "detail-due-select",
    locked,
    onPicked: (value) =>
      value === "pick"
        ? TaskDetailMessageSchema.ToggledDue({
            now,
            open: true,
            timeZone: props.timeZone,
          })
        : TaskDetailMessageSchema.CommittedDue({
            now,
            timeZone: props.timeZone,
            value: dueAtForShortcut(
              value === "tomorrow" ? "tomorrow" : "today",
              props.timeZone,
              now
            ),
          }),
    pickLabel:
      dueChoice === "pick" && model.draftDueAt !== null
        ? formatDuePick(model.draftDueAt, props.timeZone, props.locale)
        : "Pick",
    value: dueChoice,
  });

  const duePicker = dueDateTimePicker(h, {
    anchorId: "detail-due-select-anchor",
    draftDate: model.due.date,
    draftMonth: model.due.month,
    draftTime: model.due.time,
    id: "detail-due-date-picker",
    insetBottom: props.insetBottom,
    locale: props.locale,
    locked,
    onCommit: (value) =>
      TaskDetailMessageSchema.CommittedDue({
        now: DateTime.nowUnsafe(),
        timeZone: props.timeZone,
        value,
      }),
    onDayPicked: () => TaskDetailMessageSchema.PickedDueDay(),
    onDraftDate: (date) => TaskDetailMessageSchema.DueDraftDate({ date }),
    onDraftDateTime: (date, time) =>
      TaskDetailMessageSchema.DueDraftDateTime({ date, time }),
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
  });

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
        dueRow,
        priorityChoiceRow(h, {
          id: "detail-priority-select",
          locked,
          onPicked: (value) =>
            TaskDetailMessageSchema.SelectedDraftPriority({
              priority: Option.getOrElse(
                Schema.decodeUnknownOption(PrioritySchema)(value),
                () => model.draftPriority
              ),
            }),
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
        ...(notesVisible
          ? [
              notesTextRow(h, {
                autofocus:
                  model.notesOpen && model.draftNotes === "" && !locked,
                id: "detail-notes-input",
                label: "Notes",
                locked,
                onInput: (value) =>
                  TaskDetailMessageSchema.UpdatedDraftNotes({ value }),
                value: model.draftNotes,
              }),
            ]
          : []),
      ],
    }),
    duePicker,
    notesVisible
      ? null
      : AddRowButton(h, {
          label: "Add notes",
          onPress: TaskDetailMessageSchema.RevealedNotes(),
        })
  );
};
