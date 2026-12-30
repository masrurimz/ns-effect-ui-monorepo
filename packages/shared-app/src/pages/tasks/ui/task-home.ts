import type { Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import type { Html } from "effect/ui/html";
import { ListChecks, Plus } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";

import { LucideIcon, Page } from "../../../shared/ui/blocks/index.ts";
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

const ProgressCard = (h: Html.H<TasksPageMessage>, progress: HomeProgress) => {
  const { done, total } = progress;

  const left = total - done;

  const radius = 16;

  const length = 2 * Math.PI * radius;

  const share = total === 0 ? 0 : Math.min(done / total, 1);

  const circle = { cx: "20", cy: "20", r: String(radius) };

  const layer = {
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "4",
    viewBox: "0 0 40 40",
  };

  const ring = h.div
    .attrs({ "aria-label": `${done} of ${total} done`, role: "img" })
    .class("relative size-12 shrink-0")
    .children(
      h.svg
        .attrs(layer)
        .class("absolute inset-0 size-12 text-border")
        .children(h.circle.attrs(circle)),
      h.svg
        .attrs(layer)
        .class("absolute inset-0 size-12 text-primary")
        .children(
          h.circle.attrs({
            ...circle,
            "stroke-dasharray": `${length * share} ${length}`,
            "stroke-linecap": "round",
            transform: "rotate(-90 20 20)",
          })
        )
    );

  return Card(h, { size: "list" }).children(
    h.div
      .class("flex min-w-0 flex-row items-center gap-4 px-4 py-3")
      .children(
        ring,
        h.div
          .class("flex min-w-0 flex-col")
          .children(
            h.p
              .class("m-0 text-base leading-6 font-semibold text-foreground")
              .children(
                left === 0 ? "All done for today" : `${left} left for today`
              ),
            h.p
              .id("task-progress")
              .class("m-0 text-sm leading-5 text-muted-foreground tabular-nums")
              .children(`${done} of ${total} done`)
          )
      )
  );
};

export const UndoToast = (
  h: Html.H<TasksPageMessage>,
  options: {
    readonly bottom: number;
    readonly title: string | null;
  }
) =>
  h.div
    .id("undo-toast")
    .attr("role", "status")
    .class(
      "pointer-events-none absolute inset-x-0 flex flex-row justify-center px-4"
    )
    .style({ bottom: `${options.bottom}px` })
    .children(
      options.title === null
        ? null
        : h.div
            .class(
              "pointer-events-auto flex min-h-14 min-w-0 max-w-md flex-row items-center gap-3 rounded-xl bg-foreground pe-2 ps-4 text-sm text-background shadow-float ring-1 ring-foreground/10"
            )
            .children(
              h.span
                .class("min-w-0 flex-1 truncate")
                .children(`Deleted “${options.title}”`),
              Button(h, {
                class: "shrink-0",
                onPress: TasksPageMessageSchema.ClickedUndo(),
                size: "touch-link",
                variant: "link",
              })
                .id("undo-delete-btn")
                .children(
                  h.span
                    .class("text-background underline underline-offset-4")
                    .children("Undo")
                )
            )
    );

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
    return h.p
      .id("task-error")
      .attr("role", "alert")
      .class("px-5 py-6 text-center text-sm text-destructive")
      .children(
        message,
        Button(h, {
          class: "ms-3",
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

const homeDate = (
  h: Html.H<TasksPageMessage>,
  options: {
    readonly locale: string | undefined;
    readonly now: DateTime.Utc;
    readonly timeZone: string;
  }
) =>
  h.p
    .id("home-date")
    .class("m-0 mt-0.5 min-w-0 wrap-anywhere text-body text-muted-foreground")
    .children(dateLabelFor(options.now, options.timeZone, options.locale));

export interface HomeOptions {
  readonly compact: boolean;
  readonly compactRows: boolean;
  readonly justFinishedTaskId: string | null;
  readonly loaded: boolean;
  readonly locale: string | undefined;
  readonly native: boolean;
  readonly newInHeader: boolean;
  readonly now: DateTime.Utc;
  readonly renderAll: boolean;
  readonly status: ReturnType<typeof TaskStatus>;
  readonly tasks: readonly Task[];
  readonly timeZone: string;
  readonly userName: string | null;
  readonly view: TaskView;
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
    native: options.native,
    renderAll: options.renderAll,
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
    todayProgress === null
      ? null
      : h.aside
          .class("order-first w-full min-w-0 lg:order-2 lg:w-80 lg:shrink-0")
          .children(ProgressCard(h, todayProgress));

  const content =
    view === "home"
      ? h.div
          .class("flex min-w-0 flex-col items-start gap-6 lg:flex-row lg:gap-8")
          .children(
            h.div
              .class("order-2 w-full min-w-0 flex-1 lg:order-1")
              .children(list),
            progress
          )
      : list;

  const action = options.newInHeader
    ? h.div.class("flex shrink-0").children(NewTaskButton(h))
    : undefined;

  if (view === "home") {
    return Page(h, {
      action,
      subtitle: homeDate(h, { locale, now, timeZone }),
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
