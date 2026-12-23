import type { Filter, Priority, Task } from "@ns-effect-ui/domain";
import { FilterSchema, PrioritySchema } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Layer from "effect/Layer";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Switch, TimeOfDay, VirtualList } from "effect/ui/kit";
import { ChevronLeft, X } from "lucide";

import { TasksQuery } from "../../../shared/api/index.ts";
import {
  FetchSnapshot,
  watchInsets,
  watchKeyboard,
} from "../../../shared/device/index.ts";
import type { Snapshot } from "../../../shared/device/index.ts";
import {
  APP_TITLE,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Chart,
  ChartSpec,
  DueRowSpan,
  LucideIcon,
  PickerCombobox,
  PickerDateTime,
  PickerSelect,
  Separator,
  dueDraftForValue,
  isCompact,
  pickerSurface,
} from "../../../shared/ui/index.ts";
import { CreateTaskCommand } from "./create-task.ts";
import { DeleteTaskCommand } from "./delete-task.ts";
import { RefreshTasksCommand } from "./refresh-tasks.ts";
import { ToggleTaskCommand } from "./toggle-task.ts";

export const TasksPagePropsSchema = Schema.Struct({
  compactMode: Schema.Boolean,
  composerOpen: Schema.Boolean,
  draftPriority: PrioritySchema,
  draftTag: Schema.String,
  draftTitle: Schema.String,
  filter: FilterSchema,
  hapticsEnabled: Schema.Boolean,
  priorityOpen: Schema.Boolean,
  syncCycle: Schema.Finite,
  tagOpen: Schema.Boolean,
  taskError: Schema.String,
});

export type TasksPageProps = typeof TasksPagePropsSchema.Type;

export const TasksPageModelSchema = Schema.Struct({
  draftDueAt: Schema.NullOr(Schema.DateTimeUtc),
  draftDueDate: Schema.NullOr(Schema.DateTimeUtc),
  draftDueMonth: Schema.DateTimeUtc,
  draftDueTime: Schema.NullOr(TimeOfDay),
  dueOpen: Schema.Boolean,
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  keyboardHeight: Schema.Finite,
  tagQuery: Schema.String,
});

export type TasksPageModel = typeof TasksPageModelSchema.Type;

export const TasksPageEventsSchema = UiSchema.TaggedEnum({
  ClickedOpenCharts: {},
  ClickedOpenComposer: {},
  ClickedSyncFeed: {},
  CreatedTask: {},
  DeletedTaskSucceeded: {},
  FailedTask: { reason: Schema.String },
  PickedDraftTag: { value: Schema.String },
  RequestedCloseComposer: {},
  RequestedClosePriority: {},
  RequestedCloseTag: {},
  RequestedOpenPriority: {},
  RequestedOpenTag: {},
  SelectedDraftPriority: { priority: PrioritySchema },
  SelectedFilter: { filter: FilterSchema },
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedTask: {},
});

export type TasksPageEvent = typeof TasksPageEventsSchema.Type;

export const TasksPageMessageSchema = UiSchema.TaggedEnum({
  ClickedOpenCharts: {},
  ClickedOpenComposer: {},
  ClickedSyncFeed: {},
  CommittedDraftDueDate: {
    now: Schema.DateTimeUtc,
    timeZone: Schema.String,
    value: Schema.NullOr(Schema.DateTimeUtc),
  },
  CreatedTask: {},
  DeletedTask: { id: Schema.String },
  DeletedTaskSucceeded: {},
  FailedTask: { reason: Schema.String },
  InsetsChanged: { bottom: Schema.Finite, top: Schema.Finite },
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
  SelectedFilter: { filter: FilterSchema },
  SubmittedComposer: {},
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  ToggledTask: { id: Schema.String },
  UpdatedDraftTag: { value: Schema.String },
  UpdatedDraftTitle: { value: Schema.String },
  UpdatedDueDraftDate: { date: Schema.NullOr(Schema.DateTimeUtc) },
  UpdatedDueDraftMonth: { month: Schema.DateTimeUtc },
  UpdatedDueDraftTime: { time: Schema.NullOr(TimeOfDay) },
  UpdatedTagQuery: { value: Schema.String },
  UpdatedTask: {},
});

export type TasksPageMessage = typeof TasksPageMessageSchema.Type;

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

const priorityLabel: Record<Priority, string> = {
  high: "High",
  low: "Low",
  normal: "Normal",
};

const filterLabels: readonly (readonly [Filter, string])[] = [
  ["all", "All"],
  ["active", "Active"],
  ["done", "Done"],
];

const presentationForSnapshot = (snapshot: Snapshot | undefined) => {
  const isNative = snapshot?.isNative === true;

  const compactInput = {
    host: isNative ? ("device" as const) : ("web" as const),
    pointer:
      snapshot?.pointerCoarse === true
        ? ("coarse" as const)
        : ("fine" as const),
    width: (snapshot?.width ?? globalThis.innerWidth) || 0,
  };

  const phoneComposer = isCompact(compactInput);

  return {
    composerFieldsClass: phoneComposer
      ? "flex flex-col gap-4"
      : "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto",
    composerFormClass: phoneComposer
      ? "flex flex-col gap-4"
      : "flex min-h-0 flex-1 flex-col gap-4 p-5",
    dueTrailing: !phoneComposer,
    locale: snapshot?.locale,
    phoneComposer,
    renderAllRows: snapshot?.tracksScroll === false,
    sheetEdgeToEdge: isNative,
    surface: pickerSurface(compactInput),
    timeZone: snapshot?.timeZone ?? "UTC",
  };
};

const priorities: readonly Priority[] = ["high", "normal", "low"];

const epochMonth = DateTime.makeUnsafe("1970-01-01T00:00:00Z");

interface TaskListOptions {
  readonly dueTrailing: boolean;
  readonly itemSize: number;
  readonly locale: string | undefined;
  readonly renderAll: boolean;
  readonly rowPad: string;
  readonly tasks: readonly Task[];
  readonly timeZone: string;
  readonly titleInset: number;
}

const TaskRowContent = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  locale: string | undefined,
  timeZone: string,
  dueTrailing: boolean
) => {
  const leadingDot = () =>
    h.span
      .attr("aria-hidden", "true")
      .class("w-3.5 shrink-0 text-center")
      .children("·");

  const priorityPart = h.span
    .class("flex min-w-0 flex-row items-center")
    .children(
      leadingDot(),
      h.span
        .class(
          task.priority === "high"
            ? "shrink-0 font-semibold text-foreground"
            : "shrink-0"
        )
        .children(priorityLabel[task.priority])
    );

  const tagPart =
    task.tag.trim() === ""
      ? null
      : h.span
          .class("flex min-w-0 flex-row items-center")
          .children(leadingDot(), h.span.class("min-w-0").children(task.tag));

  const dueSpan = dueTrailing
    ? null
    : DueRowSpan(h, task.dueAt, timeZone, locale);

  const duePart =
    dueSpan === null
      ? null
      : h.span
          .class("flex shrink-0 flex-row items-center")
          .children(leadingDot(), dueSpan);

  const supporting = [priorityPart, tagPart, duePart].filter(
    (part) => part !== null
  );

  return [
    h.button
      .attr("type", "button")
      .class(
        "flex min-h-11 flex-row items-center gap-3 flex-1 min-w-0 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
      )
      .on("click", TasksPageMessageSchema.ToggledTask({ id: task.id }))
      .children(
        h.span
          .attr("data-done", String(task.done))
          .class(
            "flex items-center justify-center w-6 h-6 rounded-full border-2 text-xs font-bold border-input bg-transparent data-[done=true]:border-primary data-[done=true]:bg-primary data-[done=true]:text-primary-foreground"
          )
          .children(task.done ? "✓" : ""),
        h.div.class("flex flex-col gap-1 flex-1 min-w-0 text-left").children(
          h.p
            .attr("data-done", String(task.done))
            .class(
              "text-sm font-semibold text-foreground text-left data-[done=true]:text-muted-foreground data-[done=true]:line-through"
            )
            .children(task.title),
          h.div.class("min-w-0 overflow-hidden").children(
            h.div
              .class(
                "flex min-w-0 flex-row flex-wrap items-center gap-y-0.5 text-xs text-muted-foreground"
              )
              .style({ marginLeft: "-14px" })
              .children(...supporting)
          )
        )
      ),
    dueTrailing
      ? DueRowSpan(h, task.dueAt, timeZone, locale, { trailing: true })
      : null,
    h.button
      .attr("type", "button")
      .attr("aria-label", `Delete ${task.title}`)
      .class(
        "flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none -mr-3.5 md:size-8 md:-mr-2"
      )
      .on("click", TasksPageMessageSchema.DeletedTask({ id: task.id }))
      .children(LucideIcon(h, X, "text-muted-foreground size-4 shrink-0")),
  ];
};

const TaskList = (
  h: Html.H<TasksPageMessage>,
  {
    dueTrailing,
    itemSize,
    locale,
    renderAll,
    rowPad,
    tasks,
    timeZone,
    titleInset,
  }: TaskListOptions
) =>
  VirtualList(h, {
    props: {
      initialCount: renderAll ? tasks.length : undefined,
      itemSize,
      keys: tasks.map((task) => task.id),
      scrollContainer: "nearest",
    },
    view: (virtualList) =>
      virtualList.list(h.div.class("flex min-w-0 flex-col")).children(
        virtualList.items.flatMap((index) => {
          const task = tasks[index];

          return task === undefined
            ? []
            : [
                virtualList
                  .item({
                    element: h.div.key(task.id).class("flex min-w-0 flex-col"),
                    index,
                  })
                  .children(
                    index === 0
                      ? undefined
                      : h.div
                          .attr("data-row-separator", "")
                          .style({ marginLeft: `${titleInset}px` })
                          .children(Separator(h)),
                    h.div
                      .attr("data-task-row", "")
                      .class(
                        `mx-1.5 flex min-w-0 flex-row items-center justify-between gap-3 rounded-[8px] ${rowPad} hover:bg-accent/60 active:bg-accent`
                      )
                      .children(
                        ...TaskRowContent(
                          h,
                          task,
                          locale,
                          timeZone,
                          dueTrailing
                        )
                      )
                  ),
              ];
        })
      ),
  });

const TaskStatus = (
  h: Html.H<TasksPageMessage>,
  {
    failed,
    loading,
    message,
  }: {
    readonly failed: boolean;
    readonly loading: boolean;
    readonly message: string;
  }
) => {
  if (loading) {
    return h.p
      .id("tasks-loading")
      .class("px-5 py-6 text-center text-sm text-muted-foreground")
      .children("Loading tasks...");
  }

  if (message === "") {
    return null;
  }

  if (failed) {
    return h.p
      .id("task-error")
      .attr("role", "alert")
      .class("px-5 py-6 text-center text-sm text-red-500")
      .children(
        message,
        h.button
          .id("retry-tasks-btn")
          .attr("type", "button")
          .class("ml-3 font-semibold text-primary underline")
          .on("click", TasksPageMessageSchema.ClickedSyncFeed())
          .children("Retry")
      );
  }

  return h.p
    .id("task-error")
    .attr("role", "alert")
    .class("px-5 py-6 text-center text-sm text-red-500")
    .children(message);
};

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
  },
}).make({
  head: ({ queries }) => {
    if (AsyncResult.isSuccess(queries.tasks)) {
      const remaining = queries.tasks.value.filter((t) => !t.done).length;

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
    dueOpen: false,
    insetBottom: 0,
    insetTop: 0,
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
    watchInsets((state) =>
      TasksPageMessageSchema.InsetsChanged({
        bottom: state.bottom,
        top: state.top,
      })
    ),
  ],
  update: {
    ClickedOpenCharts: ($) => $.emit(TasksPageEventsSchema.ClickedOpenCharts()),
    ClickedOpenComposer: ($) =>
      $.emit(TasksPageEventsSchema.ClickedOpenComposer()),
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
    DeletedTask: ($, { id }) =>
      $.run(
        DeleteTaskCommand.make({ id }).pipe(
          Command.match({
            onFailure: () =>
              TasksPageMessageSchema.FailedTask({
                reason: "The task could not be deleted.",
              }),
            onSuccess: () => TasksPageMessageSchema.DeletedTaskSucceeded(),
          })
        )
      ),
    DeletedTaskSucceeded: ($) =>
      $.emit(TasksPageEventsSchema.DeletedTaskSucceeded()),
    FailedTask: ($, { reason }) =>
      $.emit(TasksPageEventsSchema.FailedTask({ reason })),
    InsetsChanged: ($, { bottom, top }) =>
      $.evolve({ insetBottom: bottom, insetTop: top }),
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
    SelectedFilter: ($, { filter }) =>
      $.emit(TasksPageEventsSchema.SelectedFilter({ filter })),
    SubmittedComposer: ($) => {
      const title = $.props.draftTitle.trim();

      if (!title) {
        return $.emit(TasksPageEventsSchema.FailedTask({ reason: "" }));
      }

      const tag = $.props.draftTag.trim() || "General";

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
    ToggledCompactMode: ($, { checked }) =>
      $.emit(TasksPageEventsSchema.ToggledCompactMode({ checked })),
    ToggledHaptics: ($, { checked }) =>
      $.emit(TasksPageEventsSchema.ToggledHaptics({ checked })),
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
    UpdatedDueDraftDate: ($, { date }) => $.evolve({ draftDueDate: date }),
    UpdatedDueDraftMonth: ($, { month }) => $.evolve({ draftDueMonth: month }),
    UpdatedDueDraftTime: ($, { time }) => $.evolve({ draftDueTime: time }),
    UpdatedTagQuery: ($, { value }) => $.evolve({ tagQuery: value }),
    UpdatedTask: ($) => $.emit(TasksPageEventsSchema.UpdatedTask()),
  },
  view: (h, model) => {
    const tasks = AsyncResult.isSuccess(h.queries.tasks)
      ? h.queries.tasks.value
      : [];

    const total = tasks.length;
    const completed = tasks.filter((t) => t.done).length;
    const rate = total === 0 ? 0 : Math.round((completed / total) * 100);

    const statCards = [
      {
        context: `${total - completed} open`,
        id: "stat-total",
        label: "Tasks",
        labelFor: "Total tasks",
        value: String(total),
        valueClass: "text-foreground",
      },
      {
        context: `of ${total}`,
        id: "stat-done",
        label: "Done",
        labelFor: "Completed tasks",
        value: String(completed),
        valueClass: "text-brand",
      },
      {
        context: "complete",
        id: "stat-rate",
        label: "Progress",
        labelFor: undefined,
        value: `${rate}%`,
        valueClass: "text-foreground",
      },
    ];

    const visibleTasks = tasks.filter((t) => {
      if (h.props.filter === "active") {
        return !t.done;
      }

      if (h.props.filter === "done") {
        return t.done;
      }

      return true;
    });

    const snapshot = AsyncResult.isSuccess(h.queries.snapshot)
      ? h.queries.snapshot.value
      : undefined;

    const {
      composerFormClass,
      composerFieldsClass,
      dueTrailing,
      locale,
      phoneComposer,
      renderAllRows,
      sheetEdgeToEdge,
      surface,
      timeZone,
    } = presentationForSnapshot(snapshot);

    const now = DateTime.nowUnsafe();

    const today = DateTime.makeUnsafe(
      `${DateTime.formatIsoDateUtc(now)}T00:00:00Z`
    );

    const syncing = AsyncResult.isWaiting(h.queries.snapshot);
    const tasksLoading = AsyncResult.isWaiting(h.queries.tasks);

    const tasksError = AsyncResult.isFailure(h.queries.tasks)
      ? "Tasks could not be loaded."
      : h.props.taskError;

    const taskStatus = TaskStatus(h, {
      failed: AsyncResult.isFailure(h.queries.tasks),
      loading: tasksLoading,
      message: tasksError,
    });

    const rowPad = h.props.compactMode ? "px-[14px] py-2" : "px-[14px] py-3";

    const priorityRows = priorities.map((priority) => {
      const inPriority = tasks.filter((t) => t.priority === priority);
      const open = inPriority.filter((t) => !t.done).length;

      return {
        done: inPriority.length - open,
        open,
        priority: priorityLabel[priority],
      };
    });

    const tagItems = [...new Set(tasks.map((task) => task.tag))].map((tag) => ({
      label: tag,
      value: tag,
    }));

    const composerForm = h.form
      .class(composerFormClass)
      .on("submit", TasksPageMessageSchema.SubmittedComposer())
      .children(
        h.div.class(composerFieldsClass).children(
          phoneComposer
            ? h.div.class("flex h-14 flex-row items-center gap-2").children(
                h.button
                  .id("back-composer-btn")
                  .attr("type", "button")
                  .class(
                    "flex h-11 min-h-11 w-11 shrink-0 items-center justify-center text-foreground"
                  )
                  .on("click", TasksPageMessageSchema.RequestedCloseComposer())
                  .attr("aria-label", "Back")
                  .children(LucideIcon(h, ChevronLeft, "size-5 shrink-0")),
                h.h2
                  .class(
                    "flex h-11 min-w-0 flex-1 items-center text-lg font-bold text-foreground"
                  )
                  .children("New Task"),
                h.button
                  .id("submit-task-btn")
                  .attr("type", "submit")
                  .class(
                    "flex h-11 shrink-0 items-center justify-center px-2 text-sm font-semibold text-primary"
                  )
                  .disabled(h.props.draftTitle.trim().length === 0)
                  .children("Create Task")
              )
            : h.div
                .class("flex flex-row items-center justify-between")
                .children(
                  h.h2
                    .class("text-lg font-bold text-foreground")
                    .children("New Task"),
                  h.button
                    .id("close-composer-btn")
                    .attr("type", "button")
                    .class(
                      "px-2 py-1 rounded-lg bg-secondary text-muted-foreground text-xs font-semibold"
                    )
                    .on(
                      "click",
                      TasksPageMessageSchema.RequestedCloseComposer()
                    )
                    .children("Close")
                ),
          h.div.class("flex flex-col gap-1.5").children(
            h.label
              .class("text-[13px] font-semibold text-muted-foreground")
              .attr("for", "draft-title-input")
              .children("Task Title"),
            h.input
              .id("draft-title-input")
              .attr("name", "title")
              .attr("placeholder", "e.g. Ship Effect UI on iOS")
              .class(
                "h-11 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground shadow-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
              )
              .value(h.props.draftTitle)
              .on("input", ({ value }) =>
                TasksPageMessageSchema.UpdatedDraftTitle({ value })
              )
          ),
          PickerCombobox(h, {
            edgeToEdge: sheetEdgeToEdge,
            id: "draft-tag-combobox",
            insetBottom: model.insetBottom,
            items: tagItems,
            keyboardHeight: model.keyboardHeight,
            label: "Category Tag",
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
            placeholder: "Core, Layout, Platform...",
            query: model.tagQuery,
            surface,
            text: h.props.draftTag,
            value: h.props.draftTag,
          }),
          PickerSelect(h, {
            edgeToEdge: sheetEdgeToEdge,
            id: "draft-priority-select",
            insetBottom: model.insetBottom,
            items: priorities.map((priority) => ({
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
                priority: Schema.decodeUnknownSync(PrioritySchema)(value),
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
            insetBottom: model.insetBottom,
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
            today,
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
                    .class(
                      "px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground text-xs font-semibold"
                    )
                    .on(
                      "click",
                      TasksPageMessageSchema.RequestedCloseComposer()
                    )
                    .children("Cancel"),
                  h.button
                    .id("submit-task-btn")
                    .attr("type", "submit")
                    .class(
                      "px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
                    )
                    .children("Create Task")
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

    if (phoneComposer && h.props.composerOpen) {
      return h.main
        .class("w-full bg-background text-foreground")
        .children(
          h.div.class("mx-auto w-full max-w-2xl px-4").children(composerNode)
        );
    }

    const dashboard = h.main
      .class(
        "flex flex-col gap-8 w-full max-w-7xl mx-auto p-4 pb-24 md:p-6 md:pb-24 lg:p-8 landscape:pb-6 bg-background text-foreground"
      )
      .children(
        h.section
          .class(
            "ep-hero-banner flex flex-col gap-3 p-5 landscape:max-lg:p-4 rounded-2xl"
          )
          .children(
            h.div
              .class("flex flex-row items-center justify-between gap-3")
              .children(
                h.h1.class("text-2xl font-bold").children(APP_TITLE),
                h.button
                  .id("open-charts-btn")
                  .attr("type", "button")
                  .class(
                    "ep-hero-pill px-3 py-2 max-md:py-3 rounded-lg text-sm font-semibold"
                  )
                  .on("click", TasksPageMessageSchema.ClickedOpenCharts())
                  .children("Charts")
              ),
            h.p
              .class("ep-hero-subtitle text-sm landscape:max-lg:hidden")
              .children(
                "One Effect UI component tree and shared Tailwind CSS, rendered natively with MasonKit on iOS/Android and BrowserHost on Web."
              )
          ),

        h.section
          .class("grid grid-cols-3 gap-4")
          .children(
            ...statCards.map((stat) =>
              Card(h, { class: "min-w-0", size: "sm" }).children(
                CardHeader(h).children(
                  CardDescription(h).children(stat.label),
                  h.p
                    .id(stat.id)
                    .attr("aria-label", stat.labelFor)
                    .class(
                      `m-0 text-2xl leading-tight font-bold tabular-nums ${stat.valueClass}`
                    )
                    .children(stat.value)
                ),
                CardFooter(h).children(
                  h.p
                    .class("text-xs text-muted-foreground")
                    .children(stat.context)
                )
              )
            )
          ),

        h.div
          .class(
            "grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-4 items-start min-w-0"
          )
          .children(
            h.div.class("flex min-w-0 flex-col lg:col-span-2").children(
              h.div.class("flex min-w-0 flex-col").children(
                h.section
                  .attr("data-list-header", "")
                  .class(
                    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto_auto]"
                  )
                  .children(
                    h.div
                      .class(
                        "col-start-1 row-start-1 flex min-w-0 flex-row items-baseline gap-2 pl-5"
                      )
                      .children(
                        h.h2
                          .class("text-lg font-semibold text-foreground")
                          .children("Tasks"),
                        h.span
                          .class("text-sm text-muted-foreground tabular-nums")
                          .children(
                            String(visibleTasks.length),
                            h.span.class("sr-only").children(" shown")
                          )
                      ),
                    h.div
                      .id("task-filters")
                      .attr("role", "group")
                      .attr("aria-label", "Filter tasks")
                      .class(
                        "col-span-2 col-start-1 row-start-2 flex flex-row gap-1 rounded-lg bg-secondary md:col-span-1 md:col-start-2 md:row-start-1 md:w-64 md:shrink-0"
                      )
                      .children(
                        ...filterLabels.map(([key, label]) =>
                          h.button
                            .key(key)
                            .id(`filter-${key}`)
                            .attr("type", "button")
                            .attr("aria-label", label)
                            .attr(
                              "aria-pressed",
                              h.props.filter === key ? "true" : "false"
                            )
                            .attr("data-active", String(h.props.filter === key))
                            .class(
                              "flex h-11 flex-1 items-center justify-center whitespace-nowrap px-[3px] text-xs font-semibold md:h-9"
                            )
                            .on(
                              "click",
                              TasksPageMessageSchema.SelectedFilter({
                                filter: key,
                              })
                            )
                            .children(
                              h.span
                                .class(
                                  `flex h-9 w-full items-center justify-center rounded-md md:h-7 ${
                                    h.props.filter === key
                                      ? "bg-card text-foreground shadow-sm dark:bg-input"
                                      : "text-muted-foreground"
                                  }`
                                )
                                .children(label)
                            )
                        )
                      ),
                    h.button
                      .id("new-task-btn")
                      .attr("type", "button")
                      .attr("aria-label", "New task")
                      .class(
                        "col-start-2 row-start-1 flex h-11 items-center justify-center whitespace-nowrap rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground md:col-start-3 md:h-9"
                      )
                      .on("click", TasksPageMessageSchema.ClickedOpenComposer())
                      .children("+ New Task")
                  ),
                Card(h, { class: "mt-3 min-w-0 gap-0 py-0" }).children(
                  CardContent(h, { class: "px-0 py-1.5" }).children(
                    taskStatus ??
                      (visibleTasks.length === 0
                        ? h.p
                            .class(
                              "px-5 py-6 text-center text-sm text-muted-foreground"
                            )
                            .children(
                              'No tasks in this view. Tap "+ New Task" to add one.'
                            )
                        : TaskList(h, {
                            dueTrailing,
                            itemSize: h.props.compactMode ? 61 : 69,
                            locale,
                            renderAll: renderAllRows,
                            rowPad,
                            tasks: visibleTasks,
                            timeZone,
                            titleInset: 56,
                          }))
                  )
                )
              )
            ),
            h.aside
              .class(
                "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1 min-w-0"
              )
              .children(
                h.div.class("min-w-0 md:col-span-2 lg:col-span-1").children(
                  Chart(h, {
                    props: {
                      categoryKey: "priority",
                      config: {
                        done: { label: "Completed", tone: "chart-2" },
                        open: { label: "Open", tone: "chart-1" },
                      },
                      data: priorityRows,
                      description: "Open and completed tasks by priority.",
                      height: 192,
                      id: "priority-chart",
                      series: ["open", "done"],
                      spec: ChartSpec.Bar({
                        layout: "vertical",
                        stacked: true,
                      }),
                      title: "Tasks by Priority",
                    },
                  })
                ),

                h.div
                  .class("flex min-w-0 flex-col max-md:mt-4 lg:mt-4")
                  .children(
                    h.h2
                      .class("ml-5 text-lg font-semibold text-foreground")
                      .children("Settings"),
                    Card(h, { class: "mt-3 min-w-0 gap-0 py-0" }).children(
                      CardContent(h, { class: "px-0 py-1.5" }).children(
                        h.div
                          .class(
                            "mx-1.5 flex flex-row items-center justify-between gap-3 rounded-lg px-[14px] py-3"
                          )
                          .children(
                            h.div
                              .class("flex flex-col flex-1 min-w-0")
                              .children(
                                h.p
                                  .class(
                                    "text-sm font-semibold text-foreground"
                                  )
                                  .children("Native Haptics Layer"),
                                h.p
                                  .class("text-xs text-muted-foreground")
                                  .children(
                                    "Dispatches UIFeedbackGenerator on iOS & VibrationEffect on Android"
                                  )
                              ),
                            Switch(h, {
                              onToggle: ({ checked }) =>
                                TasksPageMessageSchema.ToggledHaptics({
                                  checked,
                                }),
                              props: {
                                checked: h.props.hapticsEnabled,
                                name: "haptics",
                              },
                              view: (parts) =>
                                parts
                                  .root(
                                    h.button
                                      .id("switch-haptics")
                                      .attr(
                                        "aria-label",
                                        "Native Haptics Layer"
                                      )
                                      .class(
                                        "group/switch inline-flex min-h-11 shrink-0 items-center justify-center transition-colors duration-150 data-[readonly]:cursor-default data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-6"
                                      )
                                  )
                                  .children(
                                    h.span
                                      .class(
                                        "flex h-6 w-[42px] items-center rounded-full bg-input p-[3px] transition-colors duration-150 group-data-[checked]/switch:bg-brand"
                                      )
                                      .children(
                                        parts.thumb(
                                          h.span.class(
                                            "bg-background rounded-full shadow-sm transition-[translate,background-color] duration-150 dark:bg-foreground data-[checked]:bg-brand-foreground dark:data-[checked]:bg-brand-foreground size-4.5 data-[checked]:translate-x-4.5"
                                          )
                                        )
                                      )
                                  ),
                            })
                          ),
                        h.div
                          .attr("data-row-separator", "")
                          .style({ marginLeft: "20px" })
                          .children(Separator(h)),
                        h.div
                          .class(
                            "mx-1.5 flex flex-row items-center justify-between gap-3 rounded-lg px-[14px] py-3"
                          )
                          .children(
                            h.div
                              .class("flex flex-col flex-1 min-w-0")
                              .children(
                                h.p
                                  .class(
                                    "text-sm font-semibold text-foreground"
                                  )
                                  .children("Compact Density"),
                                h.p
                                  .class("text-xs text-muted-foreground")
                                  .children(
                                    "Powered by effect/ui/kit headless Switch state"
                                  )
                              ),
                            Switch(h, {
                              onToggle: ({ checked }) =>
                                TasksPageMessageSchema.ToggledCompactMode({
                                  checked,
                                }),
                              props: {
                                checked: h.props.compactMode,
                                name: "compact",
                              },
                              view: (parts) =>
                                parts
                                  .root(
                                    h.button
                                      .id("switch-compact")
                                      .attr("aria-label", "Compact Density")
                                      .class(
                                        "group/switch inline-flex min-h-11 shrink-0 items-center justify-center transition-colors duration-150 data-[readonly]:cursor-default data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-6"
                                      )
                                  )
                                  .children(
                                    h.span
                                      .class(
                                        "flex h-6 w-[42px] items-center rounded-full bg-input p-[3px] transition-colors duration-150 group-data-[checked]/switch:bg-brand"
                                      )
                                      .children(
                                        parts.thumb(
                                          h.span.class(
                                            "bg-background rounded-full shadow-sm transition-[translate,background-color] duration-150 dark:bg-foreground data-[checked]:bg-brand-foreground dark:data-[checked]:bg-brand-foreground size-4.5 data-[checked]:translate-x-4.5"
                                          )
                                        )
                                      )
                                  ),
                            })
                          )
                      )
                    )
                  ),

                Card(h, { class: "min-w-0" }).children(
                  CardHeader(h).children(
                    CardTitle(h).children("Effect Query Runtime"),
                    CardAction(h).children(
                      h.button
                        .id("sync-feed-btn")
                        .attr("type", "button")
                        .class(
                          "px-3 py-1.5 max-md:py-3.5 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold"
                        )
                        .on("click", TasksPageMessageSchema.ClickedSyncFeed())
                        .children(syncing ? "Syncing..." : "Refresh")
                    )
                  ),
                  CardContent(h).children(
                    snapshot
                      ? h.div
                          .class("flex flex-col gap-1")
                          .children(
                            h.p
                              .id("telemetry-status")
                              .class("text-sm font-semibold text-foreground")
                              .children(snapshot.status),
                            h.p
                              .class("text-xs text-muted-foreground")
                              .children(
                                `Host: ${snapshot.hostLabel} • Frame budget: ${snapshot.latencyMs}ms`
                              )
                          )
                      : h.p
                          .class("text-sm text-muted-foreground")
                          .children("Querying Effect fiber runtime...")
                  )
                )
              )
          ),

        composerNode
      );

    return dashboard;
  },
});

export const TasksPage = TasksPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      TasksQuery.layer,
      FetchSnapshot.layer,
      CreateTaskCommand.layer,
      ToggleTaskCommand.layer,
      DeleteTaskCommand.layer,
      RefreshTasksCommand.layer
    )
  )
);
