import type { Priority, Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import type { Html } from "effect/ui/html";
import { VirtualList } from "effect/ui/kit";
import {
  ChartColumn,
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Plus,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide";
import type { IconNode } from "lucide";

import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Input, InputGroup, InputIcon } from "#ui/input";
import { Separator } from "#ui/separator";

import { LucideIcon, PageTitle } from "../../../shared/ui/blocks/index.ts";
import { dueLabeller, groupTasks, taskSummary } from "./task-groups.ts";
import type { DueGroup, DueLabel, GroupedTasks } from "./task-groups.ts";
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
      "m-0 flex shrink-0 flex-col text-end text-sm leading-5 whitespace-nowrap text-muted-foreground tabular-nums data-[overdue=true]:text-destructive"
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
  underHeader: "ms-4",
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

const doneToggle = (
  h: Html.H<TasksPageMessage>,
  count: number,
  open: boolean
) =>
  h.div.class(cardRowLooks[cardRowLook(true, !open)]).children(
    Button(h, {
      onPress: TasksPageMessageSchema.ClickedToggleDone(),
      size: "touch-row",
      variant: "row",
    })
      .id("toggle-done-btn")
      .attr("aria-expanded", open ? "true" : "false")
      .attr("aria-label", `Done, ${count}`)
      .children(
        h.span
          .class("min-w-0 flex-1 font-semibold text-foreground")
          .children("Done"),
        h.span
          .class("text-sm text-muted-foreground tabular-nums")
          .children(String(count)),
        LucideIcon(h, {
          class: "size-4 shrink-0 text-muted-foreground",
          icon: open ? ChevronUp : ChevronDown,
        })
      )
  );

const spacedLooks = {
  first: "min-w-0",
  spaced: "min-w-0 pt-6",
} as const;

const spaced = (
  h: Html.H<TasksPageMessage>,
  first: boolean,
  row: ReturnType<typeof groupHeader>
) => h.div.class(spacedLooks[first ? "first" : "spaced"]).children(row);

const homeRows = (
  h: Html.H<TasksPageMessage>,
  grouped: GroupedTasks,
  doneOpen: boolean,
  options: TaskListOptions
): readonly HomeRow[] => {
  const taskRows = (
    tasks: readonly Task[],
    overdue: boolean,
    underHeader: boolean
  ): readonly HomeRow[] =>
    Arr.map(tasks, (task, index) => ({
      key: task.id,
      view: () => {
        const separator =
          index === 0 && underHeader ? RowSeparator(h, "underHeader") : null;

        return h.div
          .class(
            cardRowLooks[
              cardRowLook(
                index === 0 && !underHeader,
                index === tasks.length - 1
              )
            ]
          )
          .children(
            index === 0 ? separator : RowSeparator(h, "task"),
            TaskRow(h, task, overdue, options)
          );
      },
    }));

  const open = Arr.flatMap(grouped.groups, (group, position) => [
    {
      key: `group-${group.key}`,
      view: () => spaced(h, position === 0, groupHeader(h, group)),
    },
    ...taskRows(group.tasks, group.key === "overdue", false),
  ]);

  return grouped.done.length === 0
    ? open
    : [
        ...open,
        {
          key: "group-done",
          view: () =>
            spaced(
              h,
              grouped.groups.length === 0,
              doneToggle(h, grouped.done.length, doneOpen)
            ),
        },
        ...(doneOpen ? taskRows(grouped.done, false, true) : []),
      ];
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

const QuickAdd = (h: Html.H<TasksPageMessage>, title: string) =>
  h.form
    .id("quick-add")
    .on("submit", TasksPageMessageSchema.SubmittedQuickAdd())
    .children(
      InputGroup(h, { size: "touch-lg" }).children(
        InputIcon(h).children(
          LucideIcon(h, {
            class: "size-5 shrink-0 text-muted-foreground",
            icon: Plus,
          })
        ),
        Input(h, {
          onUpdate: ({ value }) =>
            TasksPageMessageSchema.UpdatedQuickTitle({ value }),
          props: { value: title },
          size: "grouped",
        })
          .id("quick-add-input")
          .attrs({
            "aria-label": "Add a task",
            autocomplete: "off",
            name: "quick-title",
            placeholder: "Add a task",
          }),
        h.kbd
          .attr("aria-hidden", "true")
          .class(
            "rounded-md border border-border px-1.5 py-0.5 font-sans text-xs text-muted-foreground"
          )
          .children("Enter"),
        Button(h, {
          class: "me-2 ms-3 shrink-0",
          onPress: TasksPageMessageSchema.ClickedOpenComposer(),
          size: "touch",
          variant: "ghost",
        })
          .id("new-task-btn")
          .attr("aria-label", "New task details")
          .children(
            LucideIcon(h, {
              class: "size-4 shrink-0",
              icon: SlidersHorizontal,
            }),
            "Details"
          )
      )
    );

const EmptyHome = (h: Html.H<TasksPageMessage>, compact: boolean) =>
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
        .children("Nothing to do yet"),
      h.p
        .class("m-0 text-base text-muted-foreground")
        .children("Add your first task and it shows up here."),
      compact
        ? Button(h, {
            class: "mt-4",
            onPress: TasksPageMessageSchema.ClickedOpenComposer(),
            size: "touch-lg",
          })
            .id("new-task-btn")
            .attr("aria-label", "New task details")
            .children(
              LucideIcon(h, { class: "size-5 shrink-0", icon: Plus }),
              "New task"
            )
        : null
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

const HeaderAction = (
  h: Html.H<TasksPageMessage>,
  options: {
    readonly compact: boolean;
    readonly icon: IconNode;
    readonly id: string;
    readonly label: string;
    readonly onClick: TasksPageMessage;
  }
) =>
  options.compact
    ? Button(h, {
        onPress: options.onClick,
        size: "touch-icon",
        variant: "surface",
      })
        .id(options.id)
        .attr("aria-label", options.label)
        .children(
          LucideIcon(h, { class: "size-5 shrink-0", icon: options.icon })
        )
    : Button(h, {
        onPress: options.onClick,
        size: "touch",
        variant: "secondary",
      })
        .id(options.id)
        .attr("aria-label", options.label)
        .children(options.label);

const undoLooks = {
  compact: "absolute start-4 end-23",
  regular:
    "pointer-events-none absolute inset-x-0 flex flex-row justify-center",
} as const;

export const UndoToast = (
  h: Html.H<TasksPageMessage>,
  options: {
    readonly bottom: number;
    readonly compact: boolean;
    readonly title: string | null;
  }
) =>
  h.div
    .id("undo-toast")
    .attr("role", "status")
    .class(undoLooks[options.compact ? "compact" : "regular"])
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

export const NewTaskFab = (
  h: Html.H<TasksPageMessage>,
  options: { readonly bottom: number }
) =>
  h.div
    .class("absolute end-4 flex")
    .style({ bottom: `${options.bottom}px` })
    .children(
      Button(h, {
        onPress: TasksPageMessageSchema.ClickedOpenComposer(),
        size: "fab",
      })
        .id("new-task-btn")
        .attr("aria-label", "New task details")
        .children(LucideIcon(h, { class: "size-6 shrink-0", icon: Plus }))
    );

const HomeHeader = (
  h: Html.H<TasksPageMessage>,
  compact: boolean,
  summary: string
) =>
  h.header
    .class("flex flex-row flex-wrap items-start justify-between gap-3")
    .children(
      h.div
        .class("flex min-w-0 grow basis-32 flex-col")
        .children(
          PageTitle(h, "Tasks"),
          summary === ""
            ? null
            : h.p
                .id("task-summary")
                .class(
                  "m-0 min-h-0 min-w-0 wrap-anywhere text-sm leading-5 text-muted-foreground"
                )
                .children(summary)
        ),
      h.div.class("flex shrink-0 flex-row items-center gap-2").children(
        HeaderAction(h, {
          compact,
          icon: ChartColumn,
          id: "open-charts-btn",
          label: "Charts",
          onClick: TasksPageMessageSchema.ClickedOpenCharts(),
        }),
        HeaderAction(h, {
          compact,
          icon: UserRound,
          id: "open-account-btn",
          label: "Account",
          onClick: TasksPageMessageSchema.ClickedOpenAccount(),
        })
      )
    );

export interface HomeOptions {
  readonly compact: boolean;
  readonly compactRows: boolean;
  readonly doneOpen: boolean;
  readonly loaded: boolean;
  readonly locale: string | undefined;
  readonly now: DateTime.Utc;
  readonly quickTitle: string;
  readonly renderAll: boolean;
  readonly status: ReturnType<typeof TaskStatus>;
  readonly tasks: readonly Task[];
  readonly timeZone: string;
  readonly workspace: string;
}

export const HomeMain = (h: Html.H<TasksPageMessage>, options: HomeOptions) => {
  const { compact, locale, now, status, tasks, timeZone } = options;
  const grouped = groupTasks(tasks, now, timeZone);

  const summary = Arr.join(
    Arr.filter(
      [options.workspace, taskSummary(grouped)],
      (part) => part !== ""
    ),
    " · "
  );

  const listOptions: TaskListOptions = {
    compact,
    compactRows: options.compactRows,
    dueLabel: dueLabeller({ locale, now, timeZone }),
    itemSize: options.compactRows ? 53 : 65,
    renderAll: options.renderAll,
  };

  const list = h.div
    .class("flex min-w-0 flex-col gap-6")
    .children(
      compact ? null : QuickAdd(h, options.quickTitle),
      status === null ? null : Card(h, { size: "list" }).children(status),
      options.loaded && status === null && tasks.length === 0
        ? EmptyHome(h, compact)
        : null,
      tasks.length === 0
        ? null
        : TaskList(
            h,
            homeRows(h, grouped, options.doneOpen, listOptions),
            listOptions
          )
    );

  const content = compact
    ? list
    : h.div
        .class("flex min-w-0 flex-col items-start gap-8 lg:flex-row")
        .children(
          h.div.class("w-full min-w-0 flex-1 lg:w-auto").children(list),
          tasks.length === 0
            ? null
            : h.aside.class("hidden w-80 shrink-0 lg:block").children(
                ProgressCard(
                  h,
                  Arr.filter(tasks, (task) => !task.done),
                  grouped.done.length
                )
              )
        );

  const mainLooks = {
    compact:
      "mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-5 bg-background px-4 pt-5 pb-28 text-foreground",
    regular:
      "mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-6 bg-background px-6 pt-7 pb-28 text-foreground lg:max-w-6xl lg:px-8",
  } as const;

  return h.main
    .class(mainLooks[compact ? "compact" : "regular"])
    .children(HomeHeader(h, compact, summary), content);
};
