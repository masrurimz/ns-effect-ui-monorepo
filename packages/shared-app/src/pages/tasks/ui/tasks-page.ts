import { PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";
import { X } from "lucide";

import { Button } from "#ui/button";

import { TasksQuery } from "../../../shared/api/index.ts";
import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import {
  browserViewport,
  FetchSnapshot,
  watchKeyboard,
} from "../../../shared/device/index.ts";
import type { Snapshot } from "../../../shared/device/index.ts";
import {
  APP_TITLE,
  dueDraftForValue,
  isCompact,
  LucideIcon,
  PickerCombobox,
  PickerDateTime,
  PickerSelect,
  pickerSurface,
  ScrollView,
  SectionTitle,
  TextField,
} from "../../../shared/ui/blocks/index.ts";
import { CreateTaskCommand } from "./create-task.ts";
import { RefreshTasksCommand } from "./refresh-tasks.ts";
import { TaskViewSchema } from "./task-groups.ts";
import {
  HomeMain,
  priorities,
  priorityLabel,
  TaskStatus,
  UndoToast,
} from "./task-home.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import type { TasksPageMessage } from "./tasks-page-message.ts";
import { ToggleTaskCommand } from "./toggle-task.ts";

export type { TaskView } from "./task-groups.ts";

export const TasksPagePropsSchema = Schema.Struct({
  compactMode: Schema.Boolean,
  composerOpen: Schema.Boolean,
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  draftTitle: Schema.String,
  hiddenTaskIds: Schema.Array(Schema.String),
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  newInHeader: Schema.Boolean,
  priorityOpen: Schema.Boolean,
  syncCycle: Schema.Finite,
  tagOpen: Schema.Boolean,
  taskError: Schema.String,
  undoTitle: Schema.NullOr(Schema.String),
  view: TaskViewSchema,
});

export const TasksPageModelSchema = Schema.Struct({
  draftDueDate: Schema.NullOr(Schema.DateTimeUtc),
  draftDueMonth: Schema.DateTimeUtc,
  draftDueTime: Schema.NullOr(TimeOfDay),
  dueOpen: Schema.Boolean,
  justFinishedTaskId: Schema.NullOr(Schema.String),
  keyboardHeight: Schema.Finite,
  tagQuery: Schema.String,
});

export const TasksPageEventsSchema = UiSchema.TaggedEnum({
  ClickedOpenComposer: { title: Schema.String },
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  PickedDraftDueAt: { value: Schema.NullOr(Schema.DateTimeUtc) },
  PickedDraftTag: { value: Schema.String },
  RequestedCloseComposer: {},
  RequestedClosePriority: {},
  RequestedCloseTag: {},
  RequestedOpenPriority: {},
  RequestedOpenTag: {},
  SelectedDraftPriority: { priority: PrioritySchema },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedTask: {},
});

const composerCancelMessage = (input: {
  readonly dueOpen: boolean;
  readonly now: DateTime.Utc;
  readonly priorityOpen: boolean;
  readonly tagOpen: boolean;
  readonly timeZone: string;
}): TasksPageMessage => {
  if (input.dueOpen) {
    return TasksPageMessageSchema.RequestedCloseDueDate({
      now: input.now,
      timeZone: input.timeZone,
    });
  }

  if (input.priorityOpen) {
    return TasksPageMessageSchema.RequestedClosePriority();
  }

  if (input.tagOpen) {
    return TasksPageMessageSchema.RequestedCloseTag();
  }

  return TasksPageMessageSchema.RequestedCloseComposer();
};

const presentationForSnapshot = (snapshot: Snapshot | null) => {
  const isNative = snapshot?.isNative === true;

  const viewport = snapshot ?? browserViewport();

  const compactInput = {
    host: isNative ? ("device" as const) : ("web" as const),
    pointer: viewport.pointerCoarse ? ("coarse" as const) : ("fine" as const),
    width: viewport.width,
  };

  const phoneComposer = isCompact(compactInput);

  return {
    locale: snapshot?.locale,
    phoneComposer,
    renderAllRows: snapshot?.tracksScroll === false,
    sheetEdgeToEdge: isNative,
    surface: pickerSurface(compactInput),
    timeZone: snapshot?.timeZone ?? "UTC",
  };
};

const composerLooks = {
  desktopFields:
    "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto outline-none",
  desktopForm: "flex min-h-0 flex-1 flex-col gap-4 p-5",
  phoneFields: "flex flex-col gap-4",
  phoneForm: "flex flex-col gap-4",
} as const;

const defaultTag = "General";

const epochMonth = DateTime.makeUnsafe("1970-01-01T00:00:00Z");

export const TasksPageNoDeps = Html.component({
  events: TasksPageEventsSchema,
  message: TasksPageMessageSchema,
  model: TasksPageModelSchema,
  name: "TasksPage",
  props: TasksPagePropsSchema,
  queries: {
    currentUser: {
      args: () => ({ cycle: 0 }),
      query: CurrentUserQuery,
    },
    snapshot: {
      args: ({ props }) => ({ cycle: props.syncCycle }),
      query: FetchSnapshot,
    },
    tasks: {
      args: () => ({}),
      query: TasksQuery,
    },
  },
}).make({
  head: ({ queries }) => {
    if (AsyncResult.isSuccess(queries.tasks)) {
      const remaining = Arr.filter(queries.tasks.value, (t) => !t.done).length;

      return [
        Head.title(remaining > 0 ? `${APP_TITLE} (${remaining})` : APP_TITLE),
      ];
    }

    return [Head.title(APP_TITLE)];
  },
  init: () => ({
    draftDueDate: null,
    draftDueMonth: epochMonth,
    draftDueTime: null,
    dueOpen: false,
    justFinishedTaskId: null,
    keyboardHeight: 0,
    tagQuery: "",
  }),
  subscriptions: () => [
    watchKeyboard((state) =>
      TasksPageMessageSchema.KeyboardChanged({
        height: state.height,
        visible: state.visible,
      })
    ),
  ],
  update: {
    ClickedOpenComposer: ($) =>
      $.emit(TasksPageEventsSchema.ClickedOpenComposer({ title: "" })),
    ClickedUndo: ($) => $.emit(TasksPageEventsSchema.ClickedUndo()),
    ClickedSyncFeed: ($) =>
      $.run(RefreshTasksCommand.make()).emit(
        TasksPageEventsSchema.ClickedSyncFeed()
      ),
    CommittedDraftDueDate: ($, { now, timeZone, value }) => {
      const draft = dueDraftForValue(value, timeZone, now);

      return $.emit(TasksPageEventsSchema.PickedDraftDueAt({ value })).evolve({
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: false,
      });
    },
    CreatedTask: ($) =>
      $.emit(TasksPageEventsSchema.CreatedTask()).evolve({
        draftDueDate: null,
        draftDueMonth: epochMonth,
        draftDueTime: null,
        dueOpen: false,
      }),
    DeletedTask: ($, { id, title }) =>
      $.emit(TasksPageEventsSchema.DeletedTask({ id, title })),
    FailedTask: ($, { reason }) =>
      $.emit(TasksPageEventsSchema.FailedTask({ reason })),
    KeyboardChanged: ($, { height, visible }) =>
      $.evolve({ keyboardHeight: visible ? height : 0 }),
    PickedDraftTag: ($, { value }) =>
      $.emit(TasksPageEventsSchema.PickedDraftTag({ value })).evolve({
        tagQuery: "",
      }),
    PickedDueDraftDay: ($) => $.model,
    RequestedCloseComposer: ($) =>
      $.emit(TasksPageEventsSchema.RequestedCloseComposer()).evolve({
        draftDueDate: null,
        draftDueMonth: epochMonth,
        draftDueTime: null,
        dueOpen: false,
        tagQuery: "",
      }),
    RequestedCloseDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.props.draftDueAt, timeZone, now);

      return $.evolve({
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: false,
      });
    },
    RequestedClosePriority: ($) =>
      $.emit(TasksPageEventsSchema.RequestedClosePriority()),
    RequestedCloseTag: ($) =>
      $.emit(TasksPageEventsSchema.RequestedCloseTag()).evolve({
        tagQuery: "",
      }),
    RequestedOpenDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.props.draftDueAt, timeZone, now);

      return $.evolve({
        draftDueDate: draft.date,
        draftDueMonth: draft.month,
        draftDueTime: draft.time,
        dueOpen: true,
      });
    },
    RequestedOpenPriority: ($) =>
      $.emit(TasksPageEventsSchema.RequestedOpenPriority()),
    RequestedOpenTag: ($) => $.emit(TasksPageEventsSchema.RequestedOpenTag()),
    SelectedDraftPriority: ($, { priority }) =>
      $.emit(TasksPageEventsSchema.SelectedDraftPriority({ priority })),
    SubmittedComposer: ($) => {
      const title = Str.trim($.props.draftTitle);

      if (!title) {
        return $.emit(TasksPageEventsSchema.FailedTask({ reason: "" }));
      }

      const tag = Str.trim($.props.draftTag) || defaultTag;

      return $.run(
        CreateTaskCommand.make({
          dueAt: $.props.draftDueAt,
          priority: $.props.draftPriority,
          tag,
          title,
        }).pipe(
          Command.match({
            onFailure: () =>
              TasksPageMessageSchema.FailedTask({
                reason: "The task could not be created.",
              }),
            onSuccess: () => TasksPageMessageSchema.CreatedTask(),
          })
        )
      );
    },
    ToggledTask: ($, { id }) => {
      const toggle = ToggleTaskCommand.make({ id }).pipe(
        Command.match({
          onFailure: () =>
            TasksPageMessageSchema.FailedTask({
              reason: "The task could not be updated.",
            }),
          onSuccess: () => TasksPageMessageSchema.UpdatedTask(),
        })
      );

      const current = AsyncResult.isSuccess($.queries.tasks)
        ? Arr.findFirst($.queries.tasks.value, (task) => task.id === id)
        : Option.none();

      const finishing = Option.isSome(current) && !current.value.done;

      return $.run(toggle).evolve({
        justFinishedTaskId: finishing ? id : null,
      });
    },
    UpdatedDraftTag: ($, { value }) =>
      $.emit(TasksPageEventsSchema.UpdatedDraftTag({ value })),
    UpdatedDraftTitle: ($, { value }) =>
      $.emit(TasksPageEventsSchema.UpdatedDraftTitle({ value })),
    UpdatedDueDraftDate: ($, { date }) =>
      $.evolve({
        draftDueDate: date,
        draftDueMonth: date ?? $.model.draftDueMonth,
      }),
    UpdatedDueDraftMonth: ($, { month }) => $.evolve({ draftDueMonth: month }),
    UpdatedDueDraftTime: ($, { time }) => $.evolve({ draftDueTime: time }),
    UpdatedTagQuery: ($, { value }) => $.evolve({ tagQuery: value }),
    UpdatedTask: ($) => $.emit(TasksPageEventsSchema.UpdatedTask()),
  },
  view: (h, model) => {
    const taskList = AsyncResult.match(h.queries.tasks, {
      onFailure: () => ({
        error: "Tasks could not be loaded.",
        failed: true,
        items: [],
        loaded: false,
      }),
      onInitial: () => ({
        error: h.props.taskError,
        failed: false,
        items: [],
        loaded: false,
      }),
      onSuccess: ({ value, waiting }) =>
        waiting
          ? {
              error: h.props.taskError,
              failed: false,
              items: [],
              loaded: false,
            }
          : {
              error: h.props.taskError,
              failed: false,
              items: value,
              loaded: true,
            },
    });

    const hidden = new Set(h.props.hiddenTaskIds);
    const tasks = Arr.filter(taskList.items, (task) => !hidden.has(task.id));

    const snapshot = AsyncResult.match(h.queries.snapshot, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const {
      locale,
      phoneComposer,
      renderAllRows,
      sheetEdgeToEdge,
      surface,
      timeZone,
    } = presentationForSnapshot(snapshot);

    const now = DateTime.nowUnsafe();

    const tasksLoading =
      !taskList.loaded && AsyncResult.isWaiting(h.queries.tasks);

    const userName = AsyncResult.match(h.queries.currentUser, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value?.name ?? null,
    });

    const taskStatus = TaskStatus(h, {
      failed: taskList.failed,
      loading: tasksLoading,
      message: taskList.error,
    });

    const tagItems = Arr.map(
      [...new Set(Arr.map(taskList.items, (task) => task.tag))],
      (tag) => ({
        label: tag,
        value: tag,
      })
    );

    const composerForm = h.form
      .class(composerLooks[phoneComposer ? "phoneForm" : "desktopForm"])
      .on("submit", TasksPageMessageSchema.SubmittedComposer())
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
                        disabled: Str.trim(h.props.draftTitle).length === 0,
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
                      onPress: TasksPageMessageSchema.RequestedCloseComposer(),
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
                TasksPageMessageSchema.UpdatedDraftTitle({ value }),
              placeholder: "What needs doing?",
              value: h.props.draftTitle,
            }),
            PickerCombobox(h, {
              edgeToEdge: sheetEdgeToEdge,
              id: "draft-tag-combobox",
              insetBottom: h.props.insetBottom,
              items: tagItems,
              keyboardHeight: model.keyboardHeight,
              label: "Tag",
              onCleared: () =>
                TasksPageMessageSchema.PickedDraftTag({ value: "" }),
              onInputValue: (value) =>
                TasksPageMessageSchema.UpdatedDraftTag({ value }),
              onOpenChange: (open) =>
                open
                  ? TasksPageMessageSchema.RequestedOpenTag()
                  : TasksPageMessageSchema.RequestedCloseTag(),
              onPicked: (value) =>
                TasksPageMessageSchema.PickedDraftTag({ value }),
              onQuery: (value) =>
                TasksPageMessageSchema.UpdatedTagQuery({ value }),
              open: h.props.tagOpen,
              placeholder: defaultTag,
              query: model.tagQuery,
              surface,
              value: h.props.draftTag === "" ? null : h.props.draftTag,
            }),
            PickerSelect(h, {
              edgeToEdge: sheetEdgeToEdge,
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
                  ? TasksPageMessageSchema.RequestedOpenPriority()
                  : TasksPageMessageSchema.RequestedClosePriority(),
              onPicked: (value) =>
                TasksPageMessageSchema.SelectedDraftPriority({
                  priority: Option.getOrElse(
                    Schema.decodeUnknownOption(PrioritySchema)(value),
                    () => h.props.draftPriority
                  ),
                }),
              open: h.props.priorityOpen,
              placeholder: "Select priority",
              surface,
              value: h.props.draftPriority,
            }),
            PickerDateTime(h, {
              draftDate: model.draftDueDate,
              draftMonth: model.draftDueMonth,
              draftTime: model.draftDueTime,
              edgeToEdge: sheetEdgeToEdge,
              id: "draft-due-date-picker",
              insetBottom: h.props.insetBottom,
              keyboardHeight: model.keyboardHeight,
              label: "Due date",
              locale,
              onCommit: (value) =>
                TasksPageMessageSchema.CommittedDraftDueDate({
                  now,
                  timeZone,
                  value,
                }),
              onDayPicked: () => TasksPageMessageSchema.PickedDueDraftDay(),
              onDraftDate: (date) =>
                TasksPageMessageSchema.UpdatedDueDraftDate({ date }),
              onDraftMonth: (month) =>
                TasksPageMessageSchema.UpdatedDueDraftMonth({ month }),
              onDraftTime: (time) =>
                TasksPageMessageSchema.UpdatedDueDraftTime({ time }),
              onOpenChange: (open) =>
                open
                  ? TasksPageMessageSchema.RequestedOpenDueDate({
                      now,
                      timeZone,
                    })
                  : TasksPageMessageSchema.RequestedCloseDueDate({
                      now,
                      timeZone,
                    }),
              open: model.dueOpen,
              surface,
              timeZone,
              value: h.props.draftDueAt,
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
                    onPress: TasksPageMessageSchema.RequestedCloseComposer(),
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

    let composerNode;

    if (phoneComposer) {
      composerNode = h.props.composerOpen
        ? h.section.id("task-composer").class("w-full").children(composerForm)
        : undefined;
    } else {
      composerNode = h.dialog
        .id("task-composer-dialog")
        .modal(h.props.composerOpen)
        .class(
          "open:flex fixed inset-0 m-auto h-fit max-h-dvh flex-col overflow-hidden p-0 rounded-xl bg-popover text-popover-foreground border border-border shadow-float ring-1 ring-border/60 w-full max-w-md"
        )
        .on(
          "cancel",
          () =>
            composerCancelMessage({
              dueOpen: model.dueOpen,
              now,
              priorityOpen: h.props.priorityOpen,
              tagOpen: h.props.tagOpen,
              timeZone,
            }),
          { preventDefault: true }
        )
        .children(composerForm);
    }

    const scrollView = () =>
      ScrollView(h, {
        insetBottom: h.props.insetBottom,
        insetTop: h.props.insetTop,
      });

    if (phoneComposer && h.props.composerOpen) {
      return scrollView().children(
        h.main
          .class(
            "mx-auto w-full max-w-2xl bg-background px-4 pt-5 pb-28 text-foreground"
          )
          .children(composerNode)
      );
    }

    return h.div.class("relative h-full w-full").children(
      scrollView().children(
        HomeMain(h, {
          compact: phoneComposer,
          compactRows: h.props.compactMode,
          justFinishedTaskId: model.justFinishedTaskId,
          loaded: taskList.loaded,
          locale,
          newInHeader: h.props.newInHeader,
          now,
          renderAll: renderAllRows,
          status: taskStatus,
          tasks,
          timeZone,
          userName,
          view: h.props.view,
        })
      ),
      UndoToast(h, {
        bottom: h.props.insetBottom + (h.props.newInHeader ? 26 : 130),
        title: h.props.undoTitle,
      }),
      composerNode
    );
  },
});
