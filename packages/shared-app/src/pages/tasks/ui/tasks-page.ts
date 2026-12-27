import { PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TimeOfDay } from "effect/ui/kit";
import { X } from "lucide";

import { TasksQuery, WorkspacesQuery } from "../../../shared/api/index.ts";
import {
  browserViewport,
  FetchSnapshot,
  watchKeyboard,
} from "../../../shared/device/index.ts";
import type { Snapshot } from "../../../shared/device/index.ts";
import {
  APP_TITLE,
  BackButton,
  dueDraftForValue,
  FIELD_CLASS,
  FIELD_LABEL_CLASS,
  isCompact,
  LucideIcon,
  PickerCombobox,
  PickerDateTime,
  PickerSelect,
  pickerSurface,
  ScrollView,
  SECONDARY_BUTTON_CLASS,
  SectionTitle,
} from "../../../shared/ui/index.ts";
import { CreateTaskCommand } from "./create-task.ts";
import { RefreshTasksCommand } from "./refresh-tasks.ts";
import {
  HomeMain,
  NewTaskFab,
  priorities,
  priorityLabel,
  TaskStatus,
  UndoToast,
} from "./task-home.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import type { TasksPageMessage } from "./tasks-page-message.ts";
import { ToggleTaskCommand } from "./toggle-task.ts";

export const TasksPagePropsSchema = Schema.Struct({
  compactMode: Schema.Boolean,
  composerOpen: Schema.Boolean,
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  draftTitle: Schema.String,
  hiddenTaskIds: Schema.Array(Schema.String),
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  priorityOpen: Schema.Boolean,
  syncCycle: Schema.Finite,
  tagOpen: Schema.Boolean,
  taskError: Schema.String,
  undoTitle: Schema.NullOr(Schema.String),
});

export type TasksPageProps = typeof TasksPagePropsSchema.Type;

export const TasksPageModelSchema = Schema.Struct({
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftDueDate: Schema.NullOr(Schema.DateTimeUtc),
  draftDueMonth: Schema.DateTimeUtc,
  draftDueTime: Schema.NullOr(TimeOfDay),
  doneOpen: Schema.Boolean,
  dueOpen: Schema.Boolean,
  keyboardHeight: Schema.Finite,
  quickTitle: Schema.String,
  tagQuery: Schema.String,
});

export type TasksPageModel = typeof TasksPageModelSchema.Type;

export const TasksPageEventsSchema = UiSchema.TaggedEnum({
  ClickedOpenAccount: {},
  ClickedOpenCharts: {},
  ClickedOpenComposer: { title: Schema.String },
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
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

export type TasksPageEvent = typeof TasksPageEventsSchema.Type;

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

const currentWorkspaceHeader = (
  view: {
    readonly currentTenantId: string | null;
    readonly workspaces: readonly {
      readonly name: string;
      readonly tenantId: string;
    }[];
  } | null
) => {
  const current =
    view === null
      ? undefined
      : Option.getOrUndefined(
          Arr.findFirst(
            view.workspaces,
            (workspace) => workspace.tenantId === view.currentTenantId
          )
        );

  return {
    name: current?.name ?? "",
    show: view !== null && view.workspaces.length >= 2 && current !== undefined,
  };
};

const presentationForSnapshot = (snapshot: Snapshot | undefined) => {
  const isNative = snapshot?.isNative === true;

  const viewport = snapshot ?? browserViewport();

  const compactInput = {
    host: isNative ? ("device" as const) : ("web" as const),
    pointer: viewport.pointerCoarse ? ("coarse" as const) : ("fine" as const),
    width: viewport.width,
  };

  const phoneComposer = isCompact(compactInput);

  return {
    composerFieldsClass: phoneComposer
      ? "flex flex-col gap-4"
      : "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto",
    composerFormClass: phoneComposer
      ? "flex flex-col gap-4"
      : "flex min-h-0 flex-1 flex-col gap-4 p-5",
    locale: snapshot?.locale,
    phoneComposer,
    renderAllRows: snapshot?.tracksScroll === false,
    sheetEdgeToEdge: isNative,
    surface: pickerSurface(compactInput),
    timeZone: snapshot?.timeZone ?? "UTC",
  };
};

const defaultTag = "General";

const epochMonth = DateTime.makeUnsafe("1970-01-01T00:00:00Z");

export const TasksPageNoDeps = Html.component({
  events: TasksPageEventsSchema,
  message: TasksPageMessageSchema,
  model: TasksPageModelSchema,
  name: "TasksPage",
  props: TasksPagePropsSchema,
  queries: {
    snapshot: {
      args: ({ props }) => ({ cycle: props.syncCycle }),
      query: FetchSnapshot,
    },
    tasks: {
      args: () => ({}),
      query: TasksQuery,
    },
    workspaces: {
      args: () => ({ cycle: 0 }),
      query: WorkspacesQuery,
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
    draftDueAt: null,
    draftDueDate: null,
    draftDueMonth: epochMonth,
    draftDueTime: null,
    doneOpen: false,
    dueOpen: false,
    keyboardHeight: 0,
    quickTitle: "",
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
    ClickedOpenAccount: ($) =>
      $.emit(TasksPageEventsSchema.ClickedOpenAccount()),
    ClickedOpenCharts: ($) => $.emit(TasksPageEventsSchema.ClickedOpenCharts()),
    ClickedOpenComposer: ($) =>
      $.emit(
        TasksPageEventsSchema.ClickedOpenComposer({
          title: Str.trim($.model.quickTitle),
        })
      ).evolve({ quickTitle: "" }),
    ClickedToggleDone: ($) => $.evolve({ doneOpen: (open) => !open }),
    ClickedUndo: ($) => $.emit(TasksPageEventsSchema.ClickedUndo()),
    ClickedSyncFeed: ($) =>
      $.run(RefreshTasksCommand.make()).emit(
        TasksPageEventsSchema.ClickedSyncFeed()
      ),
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
    CreatedTask: ($) =>
      $.emit(TasksPageEventsSchema.CreatedTask()).evolve({
        draftDueAt: null,
        draftDueDate: null,
        draftDueMonth: epochMonth,
        draftDueTime: null,
        dueOpen: false,
      }),
    DeletedTask: ($, { id, title }) =>
      $.emit(TasksPageEventsSchema.DeletedTask({ id, title })),
    FailedQuickAdd: ($, { title }) =>
      $.emit(
        TasksPageEventsSchema.FailedTask({
          reason: "The task could not be created.",
        })
      ).evolve({
        quickTitle: (current) => (current === "" ? title : current),
      }),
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
        draftDueAt: null,
        draftDueDate: null,
        draftDueMonth: epochMonth,
        draftDueTime: null,
        dueOpen: false,
        tagQuery: "",
      }),
    RequestedCloseDueDate: ($, { now, timeZone }) => {
      const draft = dueDraftForValue($.model.draftDueAt, timeZone, now);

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
      const draft = dueDraftForValue($.model.draftDueAt, timeZone, now);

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
          dueAt: $.model.draftDueAt,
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
    SubmittedQuickAdd: ($) => {
      const title = Str.trim($.model.quickTitle);

      return title === ""
        ? $.model
        : $.evolve({ quickTitle: "" }).run(
            CreateTaskCommand.make({
              dueAt: null,
              priority: "normal",
              tag: defaultTag,
              title,
            }).pipe(
              Command.match({
                onFailure: () =>
                  TasksPageMessageSchema.FailedQuickAdd({ title }),
                onSuccess: () => TasksPageMessageSchema.CreatedTask(),
              })
            )
          );
    },
    ToggledTask: ($, { id }) =>
      $.run(
        ToggleTaskCommand.make({ id }).pipe(
          Command.match({
            onFailure: () =>
              TasksPageMessageSchema.FailedTask({
                reason: "The task could not be updated.",
              }),
            onSuccess: () => TasksPageMessageSchema.UpdatedTask(),
          })
        )
      ),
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
    UpdatedQuickTitle: ($, { value }) => $.evolve({ quickTitle: value }),
    UpdatedTagQuery: ($, { value }) => $.evolve({ tagQuery: value }),
    UpdatedTask: ($) => $.emit(TasksPageEventsSchema.UpdatedTask()),
  },
  view: (h, model) => {
    const allTasks = AsyncResult.isSuccess(h.queries.tasks)
      ? h.queries.tasks.value
      : [];

    const hidden = new Set(h.props.hiddenTaskIds);
    const tasks = Arr.filter(allTasks, (task) => !hidden.has(task.id));

    const snapshot = AsyncResult.isSuccess(h.queries.snapshot)
      ? h.queries.snapshot.value
      : undefined;

    const {
      composerFormClass,
      composerFieldsClass,
      locale,
      phoneComposer,
      renderAllRows,
      sheetEdgeToEdge,
      surface,
      timeZone,
    } = presentationForSnapshot(snapshot);

    const now = DateTime.nowUnsafe();

    const tasksLoading =
      !AsyncResult.isSuccess(h.queries.tasks) &&
      AsyncResult.isWaiting(h.queries.tasks);

    const workspacesView = AsyncResult.isSuccess(h.queries.workspaces)
      ? h.queries.workspaces.value
      : null;

    const workspaceHeader = currentWorkspaceHeader(workspacesView);

    const tasksError = AsyncResult.isFailure(h.queries.tasks)
      ? "Tasks could not be loaded."
      : h.props.taskError;

    const taskStatus = TaskStatus(h, {
      failed: AsyncResult.isFailure(h.queries.tasks),
      loading: tasksLoading,
      message: tasksError,
    });

    const tagItems = Arr.map(
      [...new Set(Arr.map(allTasks, (task) => task.tag))],
      (tag) => ({
        label: tag,
        value: tag,
      })
    );

    const composerForm = h.form
      .class(composerFormClass)
      .on("submit", TasksPageMessageSchema.SubmittedComposer())
      .children(
        h.div.class(composerFieldsClass).children(
          phoneComposer
            ? h.div
                .class("grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-2")
                .children(
                  h.div.class("flex").children(
                    BackButton(h, {
                      id: "back-composer-btn",
                      label: "Back",
                      onClick: TasksPageMessageSchema.RequestedCloseComposer(),
                    })
                  ),
                  h.h1
                    .class("m-0 text-[17px] font-semibold text-foreground")
                    .children("New task"),
                  h.div.class("flex justify-end").children(
                    h.button
                      .id("submit-task-btn")
                      .attr("type", "submit")
                      .class(
                        "flex min-h-11 items-center justify-center rounded-xl bg-primary px-3.5 text-sm font-semibold whitespace-nowrap text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50"
                      )
                      .disabled(Str.trim(h.props.draftTitle).length === 0)
                      .children("Create task")
                  )
                )
            : h.div
                .class("flex flex-row items-center justify-between")
                .children(
                  SectionTitle(h, "New task"),
                  h.button
                    .id("close-composer-btn")
                    .attr("type", "button")
                    .attr("aria-label", "Close")
                    .class(
                      "-mr-2 flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40"
                    )
                    .on(
                      "click",
                      TasksPageMessageSchema.RequestedCloseComposer()
                    )
                    .children(LucideIcon(h, X, "size-5 shrink-0"))
                ),
          h.div.class("flex flex-col gap-1.5").children(
            h.label
              .class(FIELD_LABEL_CLASS)
              .attr("for", "draft-title-input")
              .children("Title"),
            h.input
              .id("draft-title-input")
              .attr("name", "title")
              .attr("placeholder", "What needs doing?")
              .class(FIELD_CLASS)
              .value(h.props.draftTitle)
              .on("input", ({ value }) =>
                TasksPageMessageSchema.UpdatedDraftTitle({ value })
              )
          ),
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
                  h.button
                    .attr("type", "button")
                    .class(SECONDARY_BUTTON_CLASS)
                    .on(
                      "click",
                      TasksPageMessageSchema.RequestedCloseComposer()
                    )
                    .children("Cancel"),
                  h.button
                    .id("submit-task-btn")
                    .attr("type", "submit")
                    .class(
                      "flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none transition-colors duration-150 hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/40"
                    )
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
          "[open]:flex fixed inset-0 m-auto h-fit max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-0 rounded-2xl bg-card text-card-foreground border border-border w-full max-w-md"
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
          .class("mx-auto w-full max-w-2xl bg-background px-4 text-foreground")
          .children(composerNode)
      );
    }

    return h.div.class("relative h-full w-full").children(
      scrollView().children(
        HomeMain(h, {
          compact: phoneComposer,
          compactRows: h.props.compactMode,
          doneOpen: model.doneOpen,
          loaded: AsyncResult.isSuccess(h.queries.tasks),
          locale,
          now,
          quickTitle: model.quickTitle,
          renderAll: renderAllRows,
          status: taskStatus,
          tasks,
          timeZone,
          workspace: workspaceHeader.show ? workspaceHeader.name : "",
        })
      ),
      UndoToast(h, {
        bottom: h.props.insetBottom + 26,
        compact: phoneComposer,
        title: h.props.undoTitle,
      }),
      phoneComposer && tasks.length > 0
        ? NewTaskFab(h, h.props.insetBottom + 24)
        : null,
      composerNode
    );
  },
});

export const TasksPage = TasksPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      TasksQuery.layer,
      FetchSnapshot.layer,
      CreateTaskCommand.layer,
      ToggleTaskCommand.layer,
      RefreshTasksCommand.layer
    )
  )
);
