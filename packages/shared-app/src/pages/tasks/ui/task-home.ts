import type { Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import type { Html } from "effect/ui/html";
import { ListChecks, Plus } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";

import {
  LucideIcon,
  Page,
  ProgressCard,
} from "../../../shared/ui/blocks/index.ts";
import { HomeWorkspaceCard } from "./home-workspace-card.ts";
import type { HomeWorkspaceCardOptions } from "./home-workspace-card.ts";
import {
  dateLabelFor,
  dueLabeller,
  greetingFor,
  groupTasks,
  homeProgress,
  tasksForView,
} from "./task-groups.ts";
import type { HomeProgress, TaskView } from "./task-groups.ts";
import { TaskList, viewRows } from "./task-row.ts";
import type { TaskListOptions } from "./task-row.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import type { TasksPageMessage } from "./tasks-page-message.ts";

export const NewTaskButton = (h: Html.H<TasksPageMessage>) =>
  Button(h, {
    onPress: TasksPageMessageSchema.ClickedOpenComposer(),
    size: "touch",
  })
    .id("new-task-btn")
    .attr("aria-label", "New task details")
    .children(
      LucideIcon(h, { class: "size-5 shrink-0", icon: Plus }),
      "New task"
    );

const emptyCopy: Record<
  TaskView,
  { readonly sentence: string; readonly title: string }
> = {
  all: { sentence: "Add one to get started.", title: "No open tasks" },
  done: {
    sentence: "Finished tasks land here.",
    title: "Nothing done yet",
  },
  home: {
    sentence: "Add your first task and it shows up here.",
    title: "Nothing to do yet",
  },
  today: {
    sentence: "Upcoming has what is next.",
    title: "Nothing due today",
  },
  upcoming: {
    sentence: "Give a task a date and it shows here.",
    title: "Nothing planned",
  },
};

const EmptyView = (h: Html.H<TasksPageMessage>, view: TaskView) =>
  h.section
    .id("tasks-empty")
    .class("flex flex-col items-center gap-2 px-4 py-24 text-center")
    .children(
      LucideIcon(h, {
        class: "size-8 shrink-0 text-muted-foreground",
        icon: ListChecks,
      }),
      h.h2
        .class("m-0 mt-2 text-lg leading-6 font-semibold")
        .children(emptyCopy[view].title),
      h.p
        .class("m-0 text-base text-muted-foreground")
        .children(emptyCopy[view].sentence)
    );

const TodayProgress = (h: Html.H<TasksPageMessage>, progress: HomeProgress) => {
  const { done, total } = progress;
  const left = total - done;

  return ProgressCard(h, {
    detail: `${done} of ${total} done`,
    detailId: "task-progress",
    done,
    label: "Done today",
    title: left === 0 ? "All done for today" : `${left} left for today`,
    total,
  });
};

export const TaskStatus = (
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
    return h.div
      .id("task-error")
      .attr("role", "alert")
      .class(
        "flex flex-col items-center gap-1 px-5 py-6 text-center text-sm text-destructive"
      )
      .children(
        h.p.class("m-0").children(message),
        Button(h, {
          onPress: TasksPageMessageSchema.ClickedSyncFeed(),
          size: "touch-link",
          variant: "link",
        })
          .id("retry-tasks-btn")
          .children(
            h.span
              .class("font-semibold text-primary underline")
              .children("Retry")
          )
      );
  }

  return h.p
    .id("task-error")
    .attr("role", "alert")
    .class("px-5 py-6 text-center text-sm text-destructive")
    .children(message);
};

const viewTitles: Record<TaskView, string> = {
  all: "All tasks",
  done: "Done",
  home: "",
  today: "Today",
  upcoming: "Upcoming",
};

export interface HomeOptions {
  readonly compact: boolean;
  readonly compactRows: boolean;
  readonly justFinishedTaskId: string | null;
  readonly loaded: boolean;
  readonly locale: string | undefined;
  readonly newInHeader: boolean;
  readonly now: DateTime.Utc;
  readonly renderAll: boolean;
  readonly selectedTaskId: string | null;
  readonly status: ReturnType<typeof TaskStatus>;
  readonly tasks: readonly Task[];
  readonly timeZone: string;
  readonly userName: string | null;
  readonly view: TaskView;
  readonly workspaceCard: HomeWorkspaceCardOptions | null;
}

export const HomeMain = (h: Html.H<TasksPageMessage>, options: HomeOptions) => {
  const { compact, locale, now, status, tasks, timeZone, view } = options;
  const grouped = groupTasks(tasks, now, timeZone);
  const viewTasks = tasksForView(grouped, view, now, timeZone);

  const listOptions: TaskListOptions = {
    compact,
    compactRows: options.compactRows,
    dueLabel: dueLabeller({ locale, now, timeZone }),
    itemSize: options.compactRows ? 53 : 62,
    justFinishedTaskId: options.justFinishedTaskId,
    renderAll: options.renderAll,
    selectedTaskId: options.selectedTaskId,
  };

  const isEmpty = viewTasks.groups.length === 0 && viewTasks.done.length === 0;

  const list = h.div.class("flex min-w-0 flex-1 flex-col gap-6").children(
    status === null ? null : Card(h, { size: "list" }).children(status),
    options.loaded && status === null && isEmpty ? EmptyView(h, view) : null,
    isEmpty
      ? null
      : TaskList(h, {
          listOptions,
          rows: viewRows(h, viewTasks, listOptions),
        })
  );

  const todayProgress =
    view === "home" ? homeProgress(grouped, now, timeZone) : null;

  const progress =
    todayProgress === null ? null : TodayProgress(h, todayProgress);

  const content =
    view === "home"
      ? h.div
          .class("flex min-w-0 flex-col items-start gap-6 lg:flex-row lg:gap-8")
          .children(
            h.div
              .class("order-2 w-full min-w-0 flex-1 lg:order-1")
              .children(list),
            h.aside
              .class(
                "order-1 flex w-full min-w-0 flex-col gap-6 lg:order-2 lg:w-80 lg:shrink-0"
              )
              .children(
                progress,
                options.workspaceCard === null
                  ? null
                  : HomeWorkspaceCard(h, {
                      invitesWaiting: options.workspaceCard.invitesWaiting,
                      people: options.workspaceCard.people,
                      projects: options.workspaceCard.projects,
                      workspaceName: options.workspaceCard.workspaceName,
                    })
              )
          )
      : list;

  const action = options.newInHeader
    ? h.div.class("flex shrink-0").children(NewTaskButton(h))
    : undefined;

  if (view === "home") {
    return Page(h, {
      action,
      subtitle: dateLabelFor(now, timeZone, locale),
      title: greetingFor(now, timeZone, options.userName),
      wide: true,
    }).children(content);
  }

  return Page(h, {
    action,
    eyebrow: "Tasks",
    title: viewTitles[view],
  }).children(content);
};
