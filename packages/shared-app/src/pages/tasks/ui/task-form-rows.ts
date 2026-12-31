import { PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { Html } from "effect/ui/html";
import type { TimeOfDay as TimeOfDayType } from "effect/ui/kit";

import {
  AddRowButton,
  ChoiceRow,
  FormActionsSpacer,
  FormCard,
  FormPair,
  PickerCombobox,
  PickerDateTime,
  TextRow,
  dueDraftForValue,
} from "../../../shared/ui/blocks/index.ts";
import type { PickerSurfaceKind } from "../../../shared/ui/blocks/index.ts";
import { TaskComposerMessageSchema } from "./task-composer-schema.ts";
import type {
  TaskComposerModelSchema,
  TaskComposerPropsSchema,
} from "./task-composer-schema.ts";

export type DueChoice = "today" | "tomorrow" | "pick";

const atNine = (wallDate: DateTime.Utc, timeZone: string): DateTime.Utc => {
  const zoned = DateTime.makeZonedUnsafe(
    `${DateTime.formatIsoDateUtc(wallDate)}T09:00:00`,
    { adjustForTimeZone: true, timeZone }
  );

  return DateTime.makeUnsafe(zoned.epochMilliseconds);
};

const todayWall = (timeZone: string, now: DateTime.Utc): DateTime.Utc =>
  dueDraftForValue(null, timeZone, now).month;

const tomorrowWall = (timeZone: string, now: DateTime.Utc): DateTime.Utc =>
  DateTime.makeUnsafe(todayWall(timeZone, now).epochMilliseconds + 86_400_000);

export const dueAtForShortcut = (
  choice: "today" | "tomorrow",
  timeZone: string,
  now: DateTime.Utc
): DateTime.Utc =>
  atNine(
    choice === "tomorrow"
      ? tomorrowWall(timeZone, now)
      : todayWall(timeZone, now),
    timeZone
  );

export const dueChoiceFor = (
  value: DateTime.Utc | null,
  timeZone: string,
  now: DateTime.Utc
): DueChoice | null => {
  if (value === null) {
    return null;
  }

  const wall = dueDraftForValue(value, timeZone, now).date;

  if (
    wall === null ||
    value.epochMilliseconds !== atNine(wall, timeZone).epochMilliseconds
  ) {
    return "pick";
  }

  if (wall.epochMilliseconds === todayWall(timeZone, now).epochMilliseconds) {
    return "today";
  }

  return wall.epochMilliseconds ===
    tomorrowWall(timeZone, now).epochMilliseconds
    ? "tomorrow"
    : "pick";
};

export const formatDuePick = (
  value: DateTime.Utc,
  timeZone: string,
  locale: string | undefined
): string =>
  new Intl.DateTimeFormat(locale, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    timeZone,
  }).format(value.epochMilliseconds);

export interface DueChoiceRowOptions<Msg> {
  readonly id: string;
  readonly locked?: boolean | undefined;
  readonly onPicked: (value: string) => Msg;
  readonly pickLabel: string;
  readonly value: DueChoice | null;
}

export const dueChoiceRow = <Msg>(
  h: Html.H<Msg>,
  options: DueChoiceRowOptions<Msg>
) =>
  h.div.id(`${options.id}-anchor`).children(
    ChoiceRow(h, {
      id: options.id,
      label: "Due",
      locked: options.locked,
      name: "due",
      onPicked: options.onPicked,
      options: [
        { label: "Today", value: "today" },
        { label: "Tomorrow", value: "tomorrow" },
        { label: options.pickLabel, repeats: true, value: "pick" },
      ],
      value: options.value,
    })
  );

export interface DueDateTimePickerOptions<Msg> {
  readonly anchorId: string;
  readonly draftDate: DateTime.Utc | null;
  readonly draftMonth: DateTime.Utc;
  readonly draftTime: TimeOfDayType | null;
  readonly edgeToEdge?: boolean | undefined;
  readonly id?: string | undefined;
  readonly insetBottom: number;
  readonly locale?: string | undefined;
  readonly locked?: boolean | undefined;
  readonly onCommit: (value: DateTime.Utc | null) => Msg;
  readonly onDayPicked?: (() => Msg) | undefined;
  readonly onDraftDate: (date: DateTime.Utc | null) => Msg;
  readonly onDraftDateTime: (date: DateTime.Utc, time: TimeOfDayType) => Msg;
  readonly onDraftMonth: (month: DateTime.Utc) => Msg;
  readonly onDraftTime: (time: TimeOfDayType | null) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly open: boolean;
  readonly surface: PickerSurfaceKind;
  readonly timeZone: string;
  readonly value: DateTime.Utc | null;
}

export const dueDateTimePicker = <Msg>(
  h: Html.H<Msg>,
  options: DueDateTimePickerOptions<Msg>
) =>
  PickerDateTime(h, {
    anchorId: options.anchorId,
    draftDate: options.draftDate,
    draftMonth: options.draftMonth,
    draftTime: options.draftTime,
    edgeToEdge: options.edgeToEdge,
    id: options.id,
    insetBottom: options.insetBottom,
    label: "Due",
    locale: options.locale,
    locked: options.locked,
    onCommit: options.onCommit,
    onDayPicked: options.onDayPicked,
    onDraftDate: options.onDraftDate,
    onDraftDateTime: options.onDraftDateTime,
    onDraftMonth: options.onDraftMonth,
    onDraftTime: options.onDraftTime,
    onOpenChange: options.onOpenChange,
    open: options.open,
    surface: options.surface,
    timeZone: options.timeZone,
    value: options.value,
  });

export interface PriorityChoiceRowOptions<Msg> {
  readonly id: string;
  readonly locked?: boolean | undefined;
  readonly onPicked: (value: string) => Msg;
  readonly value: string;
}

export const priorityChoiceRow = <Msg>(
  h: Html.H<Msg>,
  options: PriorityChoiceRowOptions<Msg>
) =>
  ChoiceRow(h, {
    id: options.id,
    label: "Priority",
    locked: options.locked,
    name: "priority",
    onPicked: options.onPicked,
    options: [
      { label: "Low", value: "low" },
      { label: "Normal", value: "normal" },
      { label: "High", value: "high" },
    ],
    value: options.value,
  });

export interface TagPickerRowOptions<Msg> {
  readonly edgeToEdge?: boolean | undefined;
  readonly id: string;
  readonly insetBottom: number;
  readonly items: readonly { readonly label: string; readonly value: string }[];
  readonly keyboardHeight: number;
  readonly onCleared: () => Msg;
  readonly onInputValue: (value: string) => Msg;
  readonly onOpenChange: (open: boolean) => Msg;
  readonly onPicked: (value: string) => Msg;
  readonly onQuery: (value: string) => Msg;
  readonly open: boolean;
  readonly placeholder?: string | undefined;
  readonly query: string;
  readonly surface: PickerSurfaceKind;
  readonly value: string | null;
}

export const tagPickerRow = <Msg>(
  h: Html.H<Msg>,
  options: TagPickerRowOptions<Msg>
) =>
  PickerCombobox(h, {
    edgeToEdge: options.edgeToEdge,
    id: options.id,
    insetBottom: options.insetBottom,
    items: options.items,
    keyboardHeight: options.keyboardHeight,
    label: "Tag",
    look: "row",
    onCleared: options.onCleared,
    onInputValue: options.onInputValue,
    onOpenChange: options.onOpenChange,
    onPicked: options.onPicked,
    onQuery: options.onQuery,
    open: options.open,
    placeholder: options.placeholder,
    query: options.query,
    surface: options.surface,
    value: options.value,
  });

export interface NotesTextRowOptions<Msg> {
  readonly autofocus?: boolean | undefined;
  readonly id: string;
  readonly label: string;
  readonly locked?: boolean | undefined;
  readonly onInput: (value: string) => Msg;
  readonly value: string;
}

export const notesTextRow = <Msg>(
  h: Html.H<Msg>,
  options: NotesTextRowOptions<Msg>
) =>
  TextRow(h, {
    autofocus: options.autofocus,
    id: options.id,
    label: options.label,
    locked: options.locked,
    multiline: true,
    name: "notes",
    onInput: options.onInput,
    optional: true,
    placeholder: "Add a note",
    value: options.value,
  });

export const composerLooks = {
  desktopFields:
    "flex min-h-0 flex-col gap-4 overflow-y-auto outline-none -m-1 p-1",
  desktopForm: "flex max-w-none min-h-0 flex-1 flex-col gap-4",
  phoneFields: "flex flex-col gap-4",
  phoneForm: "flex max-w-180 flex-col gap-4",
} as const;

export const composerFields = (
  h: Html.H<typeof TaskComposerMessageSchema.Type>,
  model: typeof TaskComposerModelSchema.Type,
  props: typeof TaskComposerPropsSchema.Type,
  title: { readonly error: string | undefined; readonly value: string },
  now: DateTime.Utc
) => {
  const { phoneComposer } = props;
  const placement = phoneComposer ? props.placement : "footer";
  const dueChoice = dueChoiceFor(model.draftDueAt, props.timeZone, now);
  const notesVisible = model.notesOpen || model.draftNotes !== "";

  const dueRow = dueChoiceRow(h, {
    id: "draft-due-select",
    onPicked: (value) =>
      value === "pick"
        ? TaskComposerMessageSchema.RequestedOpenDueDate({
            now,
            timeZone: props.timeZone,
          })
        : TaskComposerMessageSchema.PickedDraftDueShortcut({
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
    anchorId: "draft-due-select-anchor",
    draftDate: model.dueDraft.date,
    draftMonth: model.dueDraft.month,
    draftTime: model.dueDraft.time,
    edgeToEdge: props.sheetEdgeToEdge,
    id: "draft-due-date-picker",
    insetBottom: props.insetBottom,
    locale: props.locale,
    onCommit: (value) =>
      TaskComposerMessageSchema.CommittedDraftDueDate({
        now,
        timeZone: props.timeZone,
        value,
      }),
    onDayPicked: () => TaskComposerMessageSchema.PickedDueDraftDay(),
    onDraftDate: (date) =>
      TaskComposerMessageSchema.UpdatedDueDraftDate({ date }),
    onDraftDateTime: (date, time) =>
      TaskComposerMessageSchema.UpdatedDueDraftDateTime({ date, time }),
    onDraftMonth: (month) =>
      TaskComposerMessageSchema.UpdatedDueDraftMonth({ month }),
    onDraftTime: (time) =>
      TaskComposerMessageSchema.UpdatedDueDraftTime({ time }),
    onOpenChange: (open) =>
      open
        ? TaskComposerMessageSchema.RequestedOpenDueDate({
            now,
            timeZone: props.timeZone,
          })
        : TaskComposerMessageSchema.RequestedCloseDueDate({
            now,
            timeZone: props.timeZone,
          }),
    open: model.dueOpen,
    surface: props.surface,
    timeZone: props.timeZone,
    value: model.draftDueAt,
  });

  const priorityRow = priorityChoiceRow(h, {
    id: "draft-priority-select",
    onPicked: (value) =>
      TaskComposerMessageSchema.SelectedDraftPriority({
        priority: Option.getOrElse(
          Schema.decodeUnknownOption(PrioritySchema)(value),
          () => model.draftPriority
        ),
      }),
    value: model.draftPriority,
  });

  const tagRow = tagPickerRow(h, {
    edgeToEdge: props.sheetEdgeToEdge,
    id: "draft-tag-combobox",
    insetBottom: props.insetBottom,
    items: props.tagItems,
    keyboardHeight: props.keyboardHeight,
    onCleared: () => TaskComposerMessageSchema.PickedDraftTag({ value: "" }),
    onInputValue: (value) =>
      TaskComposerMessageSchema.UpdatedDraftTag({ value }),
    onOpenChange: (open) =>
      open
        ? TaskComposerMessageSchema.RequestedOpenTag()
        : TaskComposerMessageSchema.RequestedCloseTag(),
    onPicked: (value) => TaskComposerMessageSchema.PickedDraftTag({ value }),
    onQuery: (value) => TaskComposerMessageSchema.UpdatedTagQuery({ value }),
    open: model.tagOpen,
    query: model.tagQuery,
    surface: props.surface,
    value: model.draftTag === "" ? null : model.draftTag,
  });

  const notesRow = notesTextRow(h, {
    autofocus: true,
    id: "draft-notes-input",
    label: "Notes",
    onInput: (value) => TaskComposerMessageSchema.UpdatedDraftNotes({ value }),
    value: model.draftNotes,
  });

  return h.div
    .class(composerLooks[phoneComposer ? "phoneFields" : "desktopFields"])
    .attr("tabindex", phoneComposer ? undefined : "0")
    .children(
      phoneComposer
        ? h.div
            .class("flex flex-col gap-1")
            .children(
              h.h1.class("m-0 text-title text-foreground").children("New task"),
              props.workspaceName === ""
                ? null
                : h.p
                    .class("m-0 text-sm text-muted-foreground")
                    .children(props.workspaceName)
            )
        : null,
      FormCard(h, {
        children: [
          TextRow(h, {
            autofocus: !phoneComposer,
            error: title.error,
            id: "draft-title-input",
            label: "Title",
            name: "title",
            onInput: (value) =>
              TaskComposerMessageSchema.UpdatedFormTitle({ value }),
            placeholder: "What needs doing?",
            size: "hero",
            value: title.value,
          }),
        ],
      }),
      FormCard(h, {
        children: phoneComposer
          ? [dueRow, priorityRow, tagRow, ...(notesVisible ? [notesRow] : [])]
          : [
              FormPair(h, { children: [dueRow, priorityRow] }),
              tagRow,
              ...(notesVisible ? [notesRow] : []),
            ],
      }),
      notesVisible
        ? null
        : AddRowButton(h, {
            label: "Add notes",
            onPress: TaskComposerMessageSchema.RevealedNotes(),
          }),
      duePicker,
      placement === "footer"
        ? null
        : FormActionsSpacer(h, {
            insetBottom: props.insetBottom,
            keyboardHeight: props.keyboardHeight,
            placement,
          })
    );
};
