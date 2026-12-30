import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { TasksQuery } from "../../../shared/api/index.ts";
import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import {
  browserViewport,
  FetchSnapshot,
} from "../../../shared/device/index.ts";
import type { Snapshot } from "../../../shared/device/index.ts";
import {
  APP_TITLE,
  isCompact,
  pickerSurface,
  ScrollView,
} from "../../../shared/ui/blocks/index.ts";
import { CreateTaskCommand } from "./create-task.ts";
import { PendingDelete } from "./pending-delete.ts";
import { RefreshTasksCommand } from "./refresh-tasks.ts";
import { TaskComposer } from "./task-composer.ts";
import { TaskViewSchema } from "./task-groups.ts";
import { HomeMain, TaskStatus, UndoToast } from "./task-home.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import { ToggleTaskCommand } from "./toggle-task.ts";

export type { TaskView } from "./task-groups.ts";

export const TasksPagePropsSchema = Schema.Struct({
  compactMode: Schema.Boolean,
  composerOpen: Schema.Boolean,
  hapticsEnabled: Schema.Boolean,
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  newInHeader: Schema.Boolean,
  syncCycle: Schema.Finite,
  taskError: Schema.String,
  view: TaskViewSchema,
  workspaceCycle: Schema.Finite,
});

export const TasksPageModelSchema = Schema.Struct({
  justFinishedTaskId: Schema.NullOr(Schema.String),
});

export const TasksPageEventsSchema = UiSchema.TaggedEnum({
  ClickedOpenComposer: {},
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  RequestedCloseComposer: {},
  UpdatedTask: {},
});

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
    native: isNative,
    phoneComposer,
    renderAllRows: snapshot?.tracksScroll === false,
    sheetEdgeToEdge: isNative,
    surface: pickerSurface(compactInput),
    timeZone: snapshot?.timeZone ?? "UTC",
  };
};

export const TasksPageNoDeps = Html.component({
  events: TasksPageEventsSchema,
  message: TasksPageMessageSchema,
  model: TasksPageModelSchema,
  name: "TasksPage",
  props: TasksPagePropsSchema,
  reads: { pendingDelete: PendingDelete },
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
      args: ({ props }) => ({ cycle: props.workspaceCycle }),
      dropPrevious: true,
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
  init: () => ({ justFinishedTaskId: null }),
  update: {
    ClickedOpenComposer: ($) =>
      $.emit(TasksPageEventsSchema.ClickedOpenComposer()),
    ClickedUndo: ($) => $.emit(TasksPageEventsSchema.ClickedUndo()),
    ClickedSyncFeed: ($) =>
      $.run(RefreshTasksCommand.make()).emit(
        TasksPageEventsSchema.ClickedSyncFeed()
      ),
    CreatedTask: ($) => $.emit(TasksPageEventsSchema.CreatedTask()),
    DeletedTask: ($, { id, title }) =>
      $.emit(TasksPageEventsSchema.DeletedTask({ id, title })),
    FailedTask: ($, { reason }) =>
      $.emit(TasksPageEventsSchema.FailedTask({ reason })),
    RequestedCloseComposer: ($) =>
      $.emit(TasksPageEventsSchema.RequestedCloseComposer()),
    SubmittedDraft: ($, { dueAt, priority, tag, title }) =>
      $.run(
        CreateTaskCommand.make({ dueAt, priority, tag, title }).pipe(
          Command.match({
            onFailure: () =>
              TasksPageMessageSchema.FailedTask({
                reason: "The task could not be created.",
              }),
            onSuccess: () => TasksPageMessageSchema.CreatedTask(),
          })
        )
      ),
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
    UpdatedTask: ($) => $.emit(TasksPageEventsSchema.UpdatedTask()),
  },
  view: (h, model) => {
    const tasksResult = h.queries.tasks;
    const tasksFailed = AsyncResult.isFailure(tasksResult);
    const tasksLoaded = AsyncResult.isSuccess(tasksResult);

    const taskList = {
      error: tasksFailed
        ? "Tasks could not be loaded."
        : h.props.taskError || h.reads.pendingDelete.error,
      failed: tasksFailed,
      items: tasksLoaded ? tasksResult.value : [],
      loaded: tasksLoaded,
    };

    const hidden = new Set(h.reads.pendingDelete.hiddenTaskIds);
    const tasks = Arr.filter(taskList.items, (task) => !hidden.has(task.id));

    const snapshot = AsyncResult.match(h.queries.snapshot, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value,
    });

    const {
      locale,
      native,
      phoneComposer,
      renderAllRows,
      sheetEdgeToEdge,
      surface,
      timeZone,
    } = presentationForSnapshot(snapshot);

    const now = DateTime.nowUnsafe();

    const tasksLoading = !taskList.loaded && !taskList.failed;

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

    const composerNode = h.props.composerOpen
      ? TaskComposer(h, {
          key: "composer",
          onEmit: {
            FailedTask: ({ reason }) =>
              TasksPageEventsSchema.FailedTask({ reason }),
            RequestedCloseComposer: () =>
              TasksPageEventsSchema.RequestedCloseComposer(),
            SubmittedDraft: ({ dueAt, priority, tag, title }) =>
              TasksPageMessageSchema.SubmittedDraft({
                dueAt,
                priority,
                tag,
                title,
              }),
          },
          props: {
            hapticsEnabled: h.props.hapticsEnabled,
            insetBottom: h.props.insetBottom,
            locale,
            phoneComposer,
            sheetEdgeToEdge,
            surface,
            tagItems,
            timeZone,
          },
        })
      : undefined;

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
          native,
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
        title: h.reads.pendingDelete.undoTask?.title ?? null,
      }),
      composerNode
    );
  },
});
