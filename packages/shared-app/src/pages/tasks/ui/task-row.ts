import type { Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { Checkbox, VirtualList } from "effect/ui/kit";
import { X } from "lucide";

import { Button } from "#ui/button";
import { CheckboxIndicator, CheckboxRoot } from "#ui/checkbox";
import { Separator } from "#ui/separator";

import { LucideIcon, priorityLabel } from "../../../shared/ui/blocks/index.ts";
import type { DueGroup, DueLabel, ViewTasks } from "./task-groups.ts";
import { TasksPageMessageSchema } from "./tasks-page-message.ts";
import type { TasksPageMessage } from "./tasks-page-message.ts";

export interface TaskListOptions {
  readonly compact: boolean;
  readonly compactRows: boolean;
  readonly dueLabel: (dueAt: DateTime.Utc) => DueLabel;
  readonly itemSize: number;
  readonly justFinishedTaskId: string | null;
  readonly renderAll: boolean;
  readonly selectedTaskId: string | null;
}

const doneDotIndexes = [0, 1, 2, 3, 4, 5] as const;

const TaskMeta = (h: Html.H<TasksPageMessage>, task: Task) => {
  const tag = Str.trim(task.tag);
  const showPriority = task.priority !== "normal";

  if (!showPriority && tag === "") {
    return null;
  }

  return h.p
    .class("m-0 text-detail wrap-anywhere text-muted-foreground")
    .children(
      showPriority ? h.span.children(priorityLabel[task.priority]) : null,
      showPriority && tag !== "" ? " · " : null,
      tag
    );
};

const dueLooks = {
  hover:
    "m-0 shrink-0 text-end text-detail whitespace-nowrap text-muted-foreground tabular-nums transition-transform duration-fast group-focus-within/row:-translate-x-10 group-hover/row:-translate-x-10 motion-reduce:transition-none data-[overdue=true]:text-destructive",
  touch:
    "m-0 shrink-0 text-end text-detail whitespace-nowrap text-muted-foreground tabular-nums data-[overdue=true]:text-destructive",
} as const;

const TaskDue = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  label: DueLabel,
  options: { readonly overdue: boolean; readonly touch: boolean }
) =>
  h.p
    .attr("data-overdue", String(options.overdue && !task.done))
    .class(dueLooks[options.touch ? "touch" : "hover"])
    .children(
      h.span.class("sr-only").children("Due "),
      label.day === null
        ? null
        : h.span.children(label.time === "" ? label.day : `${label.day}, `),
      label.time === "" ? null : h.span.children(label.time)
    );

const deleteLooks = {
  hover:
    "absolute inset-y-0 end-4 flex items-center opacity-0 transition-opacity duration-fast group-focus-within/row:opacity-100 group-hover/row:opacity-100 motion-reduce:transition-none",
  touch: "flex shrink-0 items-center",
} as const;

const rowLooks = {
  compact:
    "group/row relative flex min-w-0 flex-row items-center gap-3 px-4 py-1",
  regular:
    "group/row relative flex min-h-15.5 min-w-0 flex-row items-center gap-3 px-4 py-2.5",
} as const;

const TaskRow = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  overdue: boolean,
  {
    compact,
    compactRows,
    dueLabel,
    justFinishedTaskId,
    selectedTaskId,
  }: TaskListOptions
) => {
  const justFinished = task.done && justFinishedTaskId === task.id;

  const due =
    task.dueAt === null || task.dueAt === undefined
      ? null
      : dueLabel(task.dueAt);

  const deleteButton = Button(h, {
    onPress: TasksPageMessageSchema.DeletedTask({
      id: task.id,
      title: task.title,
    }),
    size: compact ? "touch-icon" : "icon-sm",
    variant: "muted",
  })
    .attr("aria-label", `Delete ${task.title}`)
    .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));

  return h.div
    .attr("data-task-row", "")
    .attr("data-selected", String(selectedTaskId === task.id))
    .class(rowLooks[compactRows ? "compact" : "regular"])
    .children(
      h.span
        .class("relative flex size-6.5 shrink-0 items-center justify-center")
        .children(
          Checkbox(h, {
            key: `done-${task.id}`,
            onEmit: {
              Toggled: () =>
                TasksPageMessageSchema.ToggledTask({ id: task.id }),
            },
            props: { checked: task.done, id: `task-${task.id}-done` },
            view: (checkbox) =>
              CheckboxRoot(h, checkbox)
                .attr("aria-label", `Mark ${task.title} done`)
                .attr("data-just-finished", String(justFinished))
                .attr("data-done", String(task.done))
                .children(CheckboxIndicator(h, checkbox)),
          }),
          justFinished
            ? Arr.map(doneDotIndexes, (index) =>
                h.span
                  .key(`done-dot-${index}`)
                  .attr("data-task-done-dot", String(index))
                  .class(
                    "pointer-events-none absolute inset-0 m-auto size-1.75 rounded-full bg-primary"
                  )
              )
            : null
        ),
      Button(h, {
        class: "min-w-0 shrink grow",
        onPress: TasksPageMessageSchema.OpenedTaskDetail({ id: task.id }),
        size: "touch-inline",
        variant: "bare",
      })
        .attr("aria-label", task.title)
        .children(
          h.div
            .class("flex min-w-0 flex-1 flex-col text-start")
            .children(
              h.p
                .attr("data-done", String(task.done))
                .class(
                  "m-0 break-words text-row-title text-foreground data-[done=true]:text-muted-foreground data-[done=true]:line-through"
                )
                .children(task.title),
              TaskMeta(h, task)
            )
        ),
      due === null ? null : TaskDue(h, task, due, { overdue, touch: compact }),
      h.span
        .class(deleteLooks[compact ? "touch" : "hover"])
        .children(deleteButton)
    );
};

const separatorLooks = {
  task: "ms-13.5",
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
  both: "flex min-w-0 flex-col rounded-t-lg rounded-b-lg bg-card text-foreground",
  bottom: "flex min-w-0 flex-col rounded-b-lg bg-card text-foreground",
  middle: "flex min-w-0 flex-col bg-card text-foreground",
  top: "flex min-w-0 flex-col rounded-t-lg bg-card text-foreground",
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
  normal: "m-0 text-section text-foreground",
  overdue: "m-0 text-section text-destructive",
} as const;

const countLooks = {
  normal: "text-count tabular-nums text-muted-foreground",
  overdue: "text-count tabular-nums text-muted-foreground",
} as const;

const groupHeader = (h: Html.H<TasksPageMessage>, group: DueGroup) => {
  const tone = group.key === "overdue" ? "overdue" : "normal";

  return h.div
    .class("flex flex-row items-baseline gap-1.25 px-1 pb-2")
    .children(
      h.h2.class(headerLooks[tone]).children(group.title),
      h.span.class(countLooks[tone]).children(String(group.tasks.length))
    );
};

const spacedLooks = {
  first: "min-w-0",
  spaced: "min-w-0 pt-5.5",
} as const;

const spaced = (
  h: Html.H<TasksPageMessage>,
  first: boolean,
  row: ReturnType<typeof groupHeader>
) => h.div.class(spacedLooks[first ? "first" : "spaced"]).children(row);

export const viewRows = (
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

export const TaskList = (
  h: Html.H<TasksPageMessage>,
  {
    listOptions: options,
    rows,
  }: {
    readonly listOptions: TaskListOptions;
    readonly rows: readonly HomeRow[];
  }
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
