import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  AlertsQuery,
  CreateTaskCommand,
  MembersQuery,
  ProjectsQuery,
  TasksQuery,
  WorkspacesQuery,
} from "../../../shared/api/index.ts";
import { CurrentUserQuery } from "../../../shared/auth/index.ts";
import {
  Device,
  Settings,
  TriggerHaptic,
} from "../../../shared/device/index.ts";
import {
  compactInputFor,
  formPlacementFor,
  isCompact,
  pickerSurface,
  ScrollView,
} from "../../../shared/ui/blocks/index.ts";
import { homeWorkspaceFor } from "./home-workspace-card.ts";
import { PendingDelete } from "./pending-delete.ts";
import { RefreshTasksCommand } from "./refresh-tasks.ts";
import { TaskComposer } from "./task-composer.ts";
import { TaskDetail } from "./task-detail.ts";
import { TaskViewSchema } from "./task-groups.ts";
import { HomeMain, TaskStatus } from "./task-home.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import { ToggleTaskCommand } from "./toggle-task.ts";

export type { TaskView } from "./task-groups.ts";

const tasksStateFor = (
  failed: boolean,
  loaded: boolean
): "failed" | "loading" | "ready" => {
  if (failed) {
    return "failed";
  }

  return loaded ? "ready" : "loading";
};

export const TasksPagePropsSchema = Schema.Struct({
  composerOpen: Schema.Boolean,
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  newInHeader: Schema.Boolean,
  selectedTaskId: Schema.optional(Schema.NullOr(Schema.String)),
  taskError: Schema.String,
  tenantId: Schema.String,
  view: TaskViewSchema,
});

export const TasksPageModelSchema = Schema.Struct({
  creating: Schema.Boolean,
  justFinishedTaskId: Schema.NullOr(Schema.String),
});

export const TasksPageEventsSchema = UiSchema.TaggedEnum({
  ClickedOpenComposer: {},
  ClosedTaskDetail: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  OpenedTaskDetail: { id: Schema.String, view: TaskViewSchema },
  RequestedCloseComposer: {},
  UpdatedTask: {},
});

export const TasksPageNoDeps = Html.component({
  events: TasksPageEventsSchema,
  message: TasksPageMessageSchema,
  model: TasksPageModelSchema,
  name: "TasksPage",
  props: TasksPagePropsSchema,
  reads: { device: Device, pendingDelete: PendingDelete, settings: Settings },
  restore: (model) => ({ ...model, creating: false }),
  queries: {
    currentUser: {
      args: () => ({}),
      query: CurrentUserQuery,
    },
    tasks: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: TasksQuery,
    },
    alerts: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: AlertsQuery,
    },
    members: {
      args: () => ({}),
      query: MembersQuery,
    },
    projects: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: ProjectsQuery,
    },
    workspaces: {
      args: () => ({}),
      query: WorkspacesQuery,
    },
  },
}).make({
  init: () => ({ creating: false, justFinishedTaskId: null }),
  update: {
    ClickedOpenComposer: ($) =>
      $.emit(TasksPageEventsSchema.ClickedOpenComposer()),
    ClosedTaskDetail: ($) => $.emit(TasksPageEventsSchema.ClosedTaskDetail()),
    OpenedTaskDetail: ($, { id }) =>
      $.emit(
        TasksPageEventsSchema.OpenedTaskDetail({ id, view: $.props.view })
      ),
    ClickedSyncFeed: ($) =>
      $.run(RefreshTasksCommand.make()).run(
        TriggerHaptic.make({ style: "tap" })
      ),
    CreatedTask: ($) =>
      $.evolve({ creating: false }).emit(TasksPageEventsSchema.CreatedTask()),
    FailedTask: ($, { reason }) =>
      $.evolve({ creating: false }).emit(
        TasksPageEventsSchema.FailedTask({ reason })
      ),
    DeletedTask: ($, { id, title }) =>
      $.props.selectedTaskId === id
        ? $.emit(TasksPageEventsSchema.DeletedTask({ id, title })).emit(
            TasksPageEventsSchema.ClosedTaskDetail()
          )
        : $.emit(TasksPageEventsSchema.DeletedTask({ id, title })),
    RequestedCloseComposer: ($) =>
      $.emit(TasksPageEventsSchema.RequestedCloseComposer()),
    SubmittedDraft: ($, { dueAt, notes, priority, tag, title }) =>
      $.model.creating
        ? $.model
        : $.evolve({ creating: true }).run(
            CreateTaskCommand.make({
              dueAt,
              notes,
              priority,
              tag,
              title,
            }).pipe(
              Command.match({
                onFailure: () =>
                  TasksPageMessageSchema.FailedTask({
                    reason: "The task could not be created.",
                  }),
                onSuccess: () => TasksPageMessageSchema.CreatedTask(),
              }),
              Command.afterRefetch("5 seconds")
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

    const { device } = h.reads;
    const { locale, timeZone } = device;
    const compactInput = compactInputFor(device);
    const phoneComposer = isCompact(compactInput);
    const surface = pickerSurface(compactInput);
    const wideDetail = !device.viewportNative && device.viewportWidth >= 1024;

    const now = DateTime.nowUnsafe();

    const tasksLoading = !taskList.loaded && !taskList.failed;

    const userName = AsyncResult.match(h.queries.currentUser, {
      onFailure: () => null,
      onInitial: () => null,
      onSuccess: ({ value }) => value?.name ?? null,
    });

    const workspaceName = Option.match(
      AsyncResult.value(h.queries.workspaces),
      {
        onNone: () => "",
        onSome: ({ currentTenantId, workspaces }) =>
          Option.getOrNull(
            Arr.findFirst(
              workspaces,
              (workspace) => workspace.tenantId === currentTenantId
            )
          )?.name ?? "",
      }
    );

    const workspaceCard = homeWorkspaceFor({
      alerts: AsyncResult.value(h.queries.alerts),
      members: AsyncResult.value(h.queries.members),
      projects: AsyncResult.value(h.queries.projects),
      workspaces: AsyncResult.value(h.queries.workspaces),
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
            SubmittedDraft: ({ dueAt, notes, priority, tag, title }) =>
              TasksPageMessageSchema.SubmittedDraft({
                dueAt,
                notes,
                priority,
                tag,
                title,
              }),
          },
          props: {
            failure: model.creating ? "" : h.props.taskError,
            insetBottom: h.props.insetBottom,
            keyboardHeight: device.keyboardVisible ? device.keyboardHeight : 0,
            locale,
            phoneComposer,
            placement: formPlacementFor(device),
            sheetEdgeToEdge: device.viewportNative,
            submitting: model.creating,
            surface,
            tagItems,
            timeZone,
            workspaceName,
          },
        })
      : undefined;

    const selectedTaskId = h.props.selectedTaskId ?? null;

    const selectedTask =
      selectedTaskId === null
        ? null
        : (Option.getOrUndefined(
            Arr.findFirst(taskList.items, (task) => task.id === selectedTaskId)
          ) ?? null);

    const detailNode =
      selectedTaskId === null
        ? null
        : TaskDetail(h, {
            key: `detail-${selectedTaskId}`,
            onEmit: {
              Closed: () => TasksPageEventsSchema.ClosedTaskDetail(),
              Deleted: ({ id, title }) =>
                TasksPageMessageSchema.DeletedTask({ id, title }),
              Updated: () => TasksPageMessageSchema.UpdatedTask(),
            },
            props: {
              insetBottom: h.props.insetBottom,
              keyboardHeight: device.keyboardVisible
                ? device.keyboardHeight
                : 0,
              locale,
              panel: wideDetail,
              placement: wideDetail ? "footer" : formPlacementFor(device),
              selected: selectedTask,
              selectedTaskId,
              surface,
              tasksState: tasksStateFor(tasksFailed, tasksLoaded),
              timeZone,
            },
          });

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

    const home = HomeMain(h, {
      compact: phoneComposer,
      compactRows: h.reads.settings.compactList,
      justFinishedTaskId: model.justFinishedTaskId,
      loaded: taskList.loaded,
      locale,
      newInHeader: h.props.newInHeader,
      now,
      renderAll: !device.tracksScroll,
      selectedTaskId,
      status: taskStatus,
      tasks,
      timeZone,
      userName,
      view: h.props.view,
      workspaceCard,
    });

    if (detailNode !== null && wideDetail) {
      return scrollView().children(
        h.div
          .class(
            "flex min-h-full w-full flex-row items-stretch gap-4 px-4 py-4"
          )
          .children(h.div.class("min-w-0 flex-1").children(home), detailNode)
      );
    }

    if (detailNode !== null) {
      return scrollView().children(detailNode);
    }

    return h.div
      .class("relative h-full w-full")
      .children(scrollView().children(home), composerNode);
  },
});
