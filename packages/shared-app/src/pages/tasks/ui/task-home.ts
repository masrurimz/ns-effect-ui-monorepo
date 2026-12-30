import type { Priority, Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { VirtualList } from "effect/ui/kit";
import { Check, ListChecks, Plus, X } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Separator } from "#ui/separator";

import { LucideIcon, Page } from "../../../shared/ui/blocks/index.ts";
import {
  dateLabelFor,
  dueLabeller,
  greetingFor,
  groupTasks,
  tasksForView,
} from "./task-groups.ts";
import type {
  DueGroup,
  DueLabel,
  TaskViewName,
  ViewTasks,
} from "./task-groups.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import type { TasksPageMessage } from "./tasks-page-message.ts";

export const priorityLabel: Record<Priority, string> = {
  high: "High",
  low: "Low",
  normal: "Normal",
};

export const priorities: readonly Priority[] = ["high", "normal", "low"];

interface TaskListOptions {
  readonly compact: boolean;
  readonly compactRows: boolean;
  readonly dueLabel: (dueAt: DateTime.Utc) => DueLabel;
  readonly itemSize: number;
  readonly renderAll: boolean;
}

const TaskMeta = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  due: DueLabel | null,
  overdue: boolean
) => {
  const tag = Str.trim(task.tag);
  const showPriority = task.priority !== "normal";

  if (due === null && !showPriority && tag === "") {
    return null;
  }

  const priorityLooks = {
    high: "font-semibold text-foreground",
    normal: "",
  } as const;

  return h.p
    .class("m-0 text-sm leading-5 wrap-anywhere text-muted-foreground")
    .children(
      due === null
        ? null
        : h.span
            .attr("data-overdue", String(overdue && !task.done))
            .class("tabular-nums data-[overdue=true]:text-destructive")
            .children(
              h.span.class("sr-only").children("Due "),
              due.day === null ? due.time : `${due.day}, ${due.time}`
            ),
      due !== null && (showPriority || tag !== "") ? " · " : null,
      showPriority
        ? h.span
            .class(priorityLooks[task.priority === "high" ? "high" : "normal"])
            .children(priorityLabel[task.priority])
        : null,
      showPriority && tag !== "" ? " · " : null,
      tag
    );
};

const TaskDue = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  label: DueLabel,
  overdue: boolean
) =>
  h.p
    .attr("data-overdue", String(overdue && !task.done))
    .class(
      "m-0 shrink-0 text-end text-sm leading-5 whitespace-nowrap text-muted-foreground tabular-nums data-[overdue=true]:text-destructive"
    )
    .children(
      h.span.class("sr-only").children("Due "),
      label.day === null ? null : h.span.children(`${label.day} `),
      h.span.children(label.time)
    );

const rowLooks = {
  compact:
    "group/row flex min-w-0 flex-row flex-wrap items-center justify-end gap-x-3 px-4 py-1",
  regular:
    "group/row flex min-w-0 flex-row flex-wrap items-center justify-end gap-x-3 px-4 py-2",
} as const;

const TaskRow = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  overdue: boolean,
  { compact, compactRows, dueLabel }: TaskListOptions
) => {
  const due =
    task.dueAt === null || task.dueAt === undefined
      ? null
      : dueLabel(task.dueAt);

  const deleteButton = Button(h, {
    class: compact ? "-me-3.5" : "-me-1.5",
    onPress: TasksPageMessageSchema.DeletedTask({
      id: task.id,
      title: task.title,
    }),
    size: compact ? "touch-icon-sm" : "icon-sm",
    variant: "muted",
  })
    .attr("aria-label", `Delete ${task.title}`)
    .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));

  return h.div
    .attr("data-task-row", "")
    .class(rowLooks[compactRows ? "compact" : "regular"])
    .children(
      Button(h, {
        class: "min-w-0 shrink grow basis-40",
        onPress: TasksPageMessageSchema.ToggledTask({ id: task.id }),
        size: "touch-inline",
        variant: "bare",
      })
        .attr("aria-pressed", task.done ? "true" : "false")
        .children(
          h.span
            .attr("data-done", String(task.done))
            .class(
              "flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-input bg-transparent data-[done=true]:border-primary data-[done=true]:text-primary-foreground data-[done=true]:bg-primary"
            )
            .children(
              task.done
                ? LucideIcon(h, { class: "size-3.5 shrink-0", icon: Check })
                : null
            ),
          h.div
            .class("flex min-w-0 flex-1 flex-col text-start")
            .children(
              h.p
                .attr("data-done", String(task.done))
                .class(
                  "m-0 text-base leading-snug font-semibold break-words text-foreground data-[done=true]:font-normal data-[done=true]:text-muted-foreground data-[done=true]:line-through"
                )
                .children(task.title),
              TaskMeta(h, task, compact ? due : null, overdue)
            )
        ),
      compact || due === null ? null : TaskDue(h, task, due, overdue),
      compact
        ? deleteButton
        : h.span
            .class(
              "flex shrink-0 items-center opacity-0 transition-opacity duration-fast group-focus-within/row:opacity-100 group-hover/row:opacity-100"
            )
            .children(deleteButton)
    );
};

const separatorLooks = {
  task: "ms-13",
} as const;

const RowSeparator = (
  h: Html.H<TasksPageMessage>,
  inset: keyof typeof separatorLooks
) =>
  h.div
    .attr("data-row-separator", "")
    .class(separatorLooks[inset])
    .children(Separator(h));

const firstPaintRows = 20;

interface HomeRow {
  readonly key: string;
  readonly view: () => ReturnType<typeof TaskRow>;
}

const cardRowLooks = {
  both: "flex min-w-0 flex-col rounded-t-2xl rounded-b-2xl bg-card text-foreground",
  bottom: "flex min-w-0 flex-col rounded-b-2xl bg-card text-foreground",
  middle: "flex min-w-0 flex-col bg-card text-foreground",
  top: "flex min-w-0 flex-col rounded-t-2xl bg-card text-foreground",
} as const;

type CardRowLook = keyof typeof cardRowLooks;

const cardRowLook = (first: boolean, last: boolean): CardRowLook => {
  if (first && last) {
    return "both";
  }

  if (first) {
    return "top";
  }

  return last ? "bottom" : "middle";
};

const headerLooks = {
  normal: "m-0 text-base leading-6 font-semibold text-foreground",
  overdue: "m-0 text-base leading-6 font-semibold text-destructive",
} as const;

const countLooks = {
  normal: "text-sm tabular-nums text-muted-foreground",
  overdue: "text-sm tabular-nums text-destructive",
} as const;

const groupHeader = (h: Html.H<TasksPageMessage>, group: DueGroup) => {
  const tone = group.key === "overdue" ? "overdue" : "normal";

  return h.div
    .class("flex flex-row items-baseline gap-2 pb-2.5")
    .children(
      h.h2.class(headerLooks[tone]).children(group.title),
      h.span.class(countLooks[tone]).children(String(group.tasks.length))
    );
};

const spacedLooks = {
  first: "min-w-0",
  spaced: "min-w-0 pt-6",
} as const;

const spaced = (
  h: Html.H<TasksPageMessage>,
  first: boolean,
  row: ReturnType<typeof groupHeader>
) => h.div.class(spacedLooks[first ? "first" : "spaced"]).children(row);

const viewRows = (
  h: Html.H<TasksPageMessage>,
  viewTasks: ViewTasks,
  options: TaskListOptions
): readonly HomeRow[] => {
  const taskRows = (
    tasks: readonly Task[],
    overdue: boolean
  ): readonly HomeRow[] =>
    Arr.map(tasks, (task, index) => ({
      key: task.id,
      view: () =>
        h.div
          .class(
            cardRowLooks[cardRowLook(index === 0, index === tasks.length - 1)]
          )
          .children(
            index === 0 ? null : RowSeparator(h, "task"),
            TaskRow(h, task, overdue, options)
          ),
    }));

  const groups: readonly DueGroup[] =
    viewTasks.done.length === 0
      ? viewTasks.groups
      : [
          ...viewTasks.groups,
          { key: "done", tasks: viewTasks.done, title: "Done" },
        ];

  return Arr.flatMap(groups, (group, position) => [
    {
      key: `group-${group.key}`,
      view: () => spaced(h, position === 0, groupHeader(h, group)),
    },
    ...taskRows(group.tasks, group.key === "overdue"),
  ]);
};

const TaskList = (
  h: Html.H<TasksPageMessage>,
  rows: readonly HomeRow[],
  options: TaskListOptions
) =>
  VirtualList(h, {
    props: {
      initialCount: options.renderAll ? rows.length : firstPaintRows,
      itemSize: options.itemSize,
      keys: Arr.map(rows, (row) => row.key),
      scrollContainer: "nearest",
    },
    view: (virtualList) =>
      virtualList.list(h.div.class("flex min-w-0 flex-col")).children(
        Arr.flatMap(virtualList.items, (index) => {
          const row = rows[index];

          return row === undefined
            ? []
            : [
                virtualList
                  .item({
                    element: h.div.key(row.key).class("flex min-w-0 flex-col"),
                    index,
                  })
                  .children(row.view()),
              ];
        })
      ),
  });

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
  TaskViewName,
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

const EmptyView = (h: Html.H<TasksPageMessage>, view: TaskViewName) =>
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

const ProgressCard = (
  h: Html.H<TasksPageMessage>,
  open: readonly Task[],
  done: number
) => {
  const total = open.length + done;

  const bar = (share: number) =>
    h.div
      .attr("aria-hidden", "true")
      .class("h-2 w-full overflow-hidden rounded-full bg-secondary")
      .children(
        h.div
          .class("h-full rounded-full bg-primary")
          .style({ width: `${share * 100}%` })
      );

  return Card(h, { size: "list" }).children(
    h.div.class("px-5 py-5").children(
      h.h2
        .class("m-0 text-sm leading-5 font-normal text-muted-foreground")
        .children("Progress"),
      h.p
        .id("task-progress")
        .class("m-0 mt-0.5 text-2xl leading-8 font-semibold tabular-nums")
        .children(`${done} of ${total} done`),
      h.div.class("mt-3 mb-6").children(bar(done / total)),
      h.h3
        .class("m-0 mb-2 text-sm leading-5 font-semibold")
        .children("Open by priority"),
      ...Arr.map(priorities, (priority) => {
        const count = Arr.filter(
          open,
          (task) => task.priority === priority
        ).length;

        return h.div
          .key(priority)
          .class("flex h-8 items-center gap-3 text-sm")
          .children(
            h.span.class("w-16 shrink-0").children(priorityLabel[priority]),
            h.div
              .class("min-w-0 flex-1")
              .children(
                bar(
                  Num.divide(count, open.length).pipe(Option.getOrElse(() => 0))
                )
              ),
            h.span
              .class("w-6 shrink-0 text-end font-semibold tabular-nums")
              .children(String(count))
          );
      })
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
              "pointer-events-auto flex min-h-14 min-w-0 max-w-md flex-row items-center gap-3 rounded-lg bg-foreground pe-2 ps-4 text-sm text-background shadow-float"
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

const viewTitles: Record<TaskViewName, string> = {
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
    .class(
      "m-0 -mt-4 min-w-0 wrap-anywhere text-base leading-6 text-muted-foreground"
    )
    .children(dateLabelFor(options.now, options.timeZone, options.locale));

export interface HomeOptions {
  readonly compact: boolean;
  readonly compactRows: boolean;
  readonly loaded: boolean;
  readonly locale: string | undefined;
  readonly newInHeader: boolean;
  readonly now: DateTime.Utc;
  readonly renderAll: boolean;
  readonly status: ReturnType<typeof TaskStatus>;
  readonly tasks: readonly Task[];
  readonly timeZone: string;
  readonly userName: string | null;
  readonly view: TaskViewName;
}

export const HomeMain = (h: Html.H<TasksPageMessage>, options: HomeOptions) => {
  const { compact, locale, now, status, tasks, timeZone, view } = options;
  const grouped = groupTasks(tasks, now, timeZone);
  const viewTasks = tasksForView(grouped, view, now, timeZone);

  const listOptions: TaskListOptions = {
    compact,
    compactRows: options.compactRows,
    dueLabel: dueLabeller({ locale, now, timeZone }),
    itemSize: options.compactRows ? 53 : 65,
    renderAll: options.renderAll,
  };

  const isEmpty = viewTasks.groups.length === 0 && viewTasks.done.length === 0;

  const list = h.div
    .class("flex min-w-0 flex-1 flex-col gap-6")
    .children(
      status === null ? null : Card(h, { size: "list" }).children(status),
      options.loaded && status === null && isEmpty ? EmptyView(h, view) : null,
      isEmpty
        ? null
        : TaskList(h, viewRows(h, viewTasks, listOptions), listOptions)
    );

  const progress =
    view === "home" && tasks.length > 0
      ? h.aside
          .class("order-first w-full min-w-0 lg:order-2 lg:w-80 lg:shrink-0")
          .children(
            ProgressCard(
              h,
              Arr.filter(tasks, (task) => !task.done),
              grouped.done.length
            )
          )
      : null;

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
      title: greetingFor(now, timeZone, options.userName),
      wide: true,
    }).children(homeDate(h, { locale, now, timeZone }), content);
  }

  return Page(h, {
    action,
    eyebrow: "Tasks",
    title: viewTitles[view],
  }).children(content);
};
