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

import { Card } from "#ui/card";
import { Separator } from "#ui/separator";

import {
  LucideIcon,
  PAGE_CARD_CLASS,
  PageTitle,
  ROUND_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "../../../shared/ui/index.ts";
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
  readonly dueLabel: (dueAt: DateTime.Utc) => DueLabel;
  readonly itemSize: number;
  readonly renderAll: boolean;
  readonly rowPad: string;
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

  return h.p
    .class("m-0 truncate text-[13px] leading-5 text-muted-foreground")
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
            .class(
              task.priority === "high" ? "font-semibold text-foreground" : ""
            )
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
      "m-0 flex shrink-0 flex-col text-right text-[13px] leading-5 whitespace-nowrap text-muted-foreground tabular-nums data-[overdue=true]:text-destructive"
    )
    .children(
      h.span.class("sr-only").children("Due "),
      label.day === null ? null : h.span.children(`${label.day} `),
      h.span.children(label.time)
    );

const TaskRow = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  overdue: boolean,
  { compact, dueLabel, rowPad }: TaskListOptions
) => {
  const due =
    task.dueAt === null || task.dueAt === undefined
      ? null
      : dueLabel(task.dueAt);

  return h.div
    .attr("data-task-row", "")
    .class(`group/row flex min-w-0 flex-row items-center gap-3 px-4 ${rowPad}`)
    .children(
      h.button
        .attr("type", "button")
        .attr("aria-pressed", task.done ? "true" : "false")
        .class(
          "flex min-h-11 min-w-0 flex-1 flex-row items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        )
        .on("click", TasksPageMessageSchema.ToggledTask({ id: task.id }))
        .children(
          h.span
            .attr("data-done", String(task.done))
            .class(
              "flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-input bg-transparent data-[done=true]:border-primary data-[done=true]:bg-primary data-[done=true]:text-primary-foreground"
            )
            .children(
              task.done ? LucideIcon(h, Check, "size-3.5 shrink-0") : null
            ),
          h.div
            .class("flex min-w-0 flex-1 flex-col text-left")
            .children(
              h.p
                .attr("data-done", String(task.done))
                .class(
                  "m-0 text-[15px] leading-snug font-semibold break-words text-foreground data-[done=true]:font-normal data-[done=true]:text-muted-foreground data-[done=true]:line-through"
                )
                .children(task.title),
              TaskMeta(h, task, compact ? due : null, overdue)
            )
        ),
      compact || due === null ? null : TaskDue(h, task, due, overdue),
      h.button
        .attr("type", "button")
        .attr("aria-label", `Delete ${task.title}`)
        .class(
          compact
            ? "-mr-3.5 flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            : "-mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-0 outline-none transition-opacity duration-150 group-focus-within/row:opacity-100 group-hover/row:opacity-100 hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
        )
        .on(
          "click",
          TasksPageMessageSchema.DeletedTask({
            id: task.id,
            title: task.title,
          })
        )
        .children(LucideIcon(h, X, "size-4 shrink-0"))
    );
};

const RowSeparator = (h: Html.H<TasksPageMessage>, inset: string) =>
  h.div.attr("data-row-separator", "").class(inset).children(Separator(h));

const firstPaintRows = 20;

interface HomeRow {
  readonly key: string;
  readonly view: () => ReturnType<typeof TaskRow>;
}

const cardRowClass = (first: boolean, last: boolean): string =>
  `flex min-w-0 flex-col bg-card text-foreground${first ? " rounded-t-2xl" : ""}${last ? " rounded-b-2xl" : ""}`;

const groupHeader = (h: Html.H<TasksPageMessage>, group: DueGroup) => {
  const overdue = group.key === "overdue";
  const tone = overdue ? "text-destructive" : "text-foreground";

  return h.div
    .class("flex flex-row items-baseline gap-2 pb-2.5")
    .children(
      h.h2
        .class(`m-0 text-base leading-6 font-semibold ${tone}`)
        .children(group.title),
      h.span
        .class(
          `text-[13px] tabular-nums ${overdue ? tone : "text-muted-foreground"}`
        )
        .children(String(group.tasks.length))
    );
};

const doneToggle = (
  h: Html.H<TasksPageMessage>,
  count: number,
  open: boolean
) =>
  h.div.class(cardRowClass(true, !open)).children(
    h.button
      .id("toggle-done-btn")
      .attr("type", "button")
      .attr("aria-expanded", open ? "true" : "false")
      .attr("aria-label", `Done, ${count}`)
      .class(
        "flex min-h-13 w-full flex-row items-center gap-3 rounded-2xl px-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset"
      )
      .on("click", TasksPageMessageSchema.ClickedToggleDone())
      .children(
        h.span
          .class("min-w-0 flex-1 text-[15px] font-semibold text-foreground")
          .children("Done"),
        h.span
          .class("text-[13px] text-muted-foreground tabular-nums")
          .children(String(count)),
        LucideIcon(
          h,
          open ? ChevronUp : ChevronDown,
          "size-4 shrink-0 text-muted-foreground"
        )
      )
  );

const spaced = (
  h: Html.H<TasksPageMessage>,
  first: boolean,
  row: ReturnType<typeof groupHeader>
) => h.div.class(first ? "min-w-0" : "min-w-0 pt-6").children(row);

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
          index === 0 && underHeader ? RowSeparator(h, "ml-4") : null;

        return h.div
          .class(
            cardRowClass(
              index === 0 && !underHeader,
              index === tasks.length - 1
            )
          )
          .children(
            index === 0 ? separator : RowSeparator(h, "ml-13"),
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
    .class(
      "flex h-14 flex-row items-center gap-3 rounded-2xl border border-input bg-card pr-2 pl-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20"
    )
    .on("submit", TasksPageMessageSchema.SubmittedQuickAdd())
    .children(
      LucideIcon(h, Plus, "size-5 shrink-0 text-muted-foreground"),
      h.input
        .id("quick-add-input")
        .attr("name", "quick-title")
        .attr("aria-label", "Add a task")
        .attr("placeholder", "Add a task")
        .attr("autocomplete", "off")
        .class(
          "h-full min-w-0 flex-1 border-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        )
        .value(title)
        .on("input", ({ value }) =>
          TasksPageMessageSchema.UpdatedQuickTitle({ value })
        ),
      h.kbd
        .attr("aria-hidden", "true")
        .class(
          "rounded-md border border-border px-1.5 py-0.5 font-sans text-xs text-muted-foreground"
        )
        .children("Enter"),
      h.button
        .id("new-task-btn")
        .attr("type", "button")
        .attr("aria-label", "New task details")
        .class(
          "flex h-10 shrink-0 flex-row items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40"
        )
        .on("click", TasksPageMessageSchema.ClickedOpenComposer())
        .children(
          LucideIcon(h, SlidersHorizontal, "size-4 shrink-0"),
          "Details"
        )
    );

const EmptyHome = (h: Html.H<TasksPageMessage>, compact: boolean) =>
  h.section
    .id("tasks-empty")
    .class("flex flex-col items-center gap-2 px-4 py-24 text-center")
    .children(
      LucideIcon(h, ListChecks, "size-8 shrink-0 text-muted-foreground"),
      h.h2
        .class("m-0 mt-2 text-lg leading-6 font-semibold")
        .children("Nothing to do yet"),
      h.p
        .class("m-0 text-[15px] text-muted-foreground")
        .children("Add your first task and it shows up here."),
      compact
        ? h.button
            .id("new-task-btn")
            .attr("type", "button")
            .attr("aria-label", "New task details")
            .class(
              "mt-4 flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            )
            .on("click", TasksPageMessageSchema.ClickedOpenComposer())
            .children(LucideIcon(h, Plus, "size-5 shrink-0"), "New task")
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

  return Card(h, { class: "min-w-0 gap-0 rounded-2xl p-5" }).children(
    h.h2
      .class("m-0 text-[13px] leading-5 font-normal text-muted-foreground")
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
        .class(
          "grid h-8 grid-cols-[64px_minmax(0,1fr)_24px] items-center gap-3 text-sm"
        )
        .children(
          h.span.children(priorityLabel[priority]),
          bar(Num.divide(count, open.length).pipe(Option.getOrElse(() => 0))),
          h.span
            .class("text-right font-semibold tabular-nums")
            .children(String(count))
        );
    })
  );
};

const HeaderAction = (
  h: Html.H<TasksPageMessage>,
  options: {
    readonly compact: boolean;
    readonly icon: Parameters<typeof LucideIcon>[1];
    readonly id: string;
    readonly label: string;
    readonly onClick: TasksPageMessage;
  }
) =>
  h.button
    .id(options.id)
    .attr("type", "button")
    .attr("aria-label", options.label)
    .class(options.compact ? ROUND_BUTTON_CLASS : SECONDARY_BUTTON_CLASS)
    .on("click", options.onClick)
    .children(
      options.compact
        ? LucideIcon(h, options.icon, "size-5 shrink-0")
        : options.label
    );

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
    .class(
      options.compact
        ? "absolute right-[92px] left-4"
        : "pointer-events-none absolute inset-x-0 flex flex-row justify-center"
    )
    .style({ bottom: `${options.bottom}px` })
    .children(
      options.title === null
        ? null
        : h.div
            .class(
              "pointer-events-auto flex min-h-14 min-w-0 max-w-md flex-row items-center gap-3 rounded-2xl bg-foreground pr-2 pl-4 text-sm text-background shadow-lg"
            )
            .children(
              h.span
                .class("min-w-0 flex-1 truncate")
                .children(`Deleted “${options.title}”`),
              h.button
                .id("undo-delete-btn")
                .attr("type", "button")
                .class(
                  "flex items-center justify-center min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-background underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                )
                .on("click", TasksPageMessageSchema.ClickedUndo())
                .children("Undo")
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
    .class("px-5 py-6 text-center text-sm text-destructive")
    .children(message);
};

export const NewTaskFab = (h: Html.H<TasksPageMessage>, bottom: number) =>
  h.button
    .id("new-task-btn")
    .attr("type", "button")
    .attr("aria-label", "New task details")
    .class(
      "absolute right-4 flex size-15 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
    )
    .style({ bottom: `${bottom}px` })
    .on("click", TasksPageMessageSchema.ClickedOpenComposer())
    .children(LucideIcon(h, Plus, "size-6 shrink-0"));

const HomeHeader = (
  h: Html.H<TasksPageMessage>,
  compact: boolean,
  summary: string
) =>
  h.header.class("flex flex-row items-start justify-between gap-3").children(
    h.div
      .class("flex min-w-0 flex-col")
      .children(
        PageTitle(h, "Tasks"),
        summary === ""
          ? null
          : h.p
              .id("task-summary")
              .class("m-0 truncate text-[13px] leading-5 text-muted-foreground")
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
    dueLabel: dueLabeller({ locale, now, timeZone }),
    itemSize: options.compactRows ? 53 : 65,
    renderAll: options.renderAll,
    rowPad: options.compactRows ? "py-1" : "py-2",
  };

  const list = h.div
    .class("flex min-w-0 flex-col gap-6")
    .children(
      compact ? null : QuickAdd(h, options.quickTitle),
      status === null
        ? null
        : Card(h, { class: PAGE_CARD_CLASS }).children(status),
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
        .class(
          "grid min-w-0 grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"
        )
        .children(
          list,
          tasks.length === 0
            ? null
            : h.aside.class("hidden min-w-0 lg:block").children(
                ProgressCard(
                  h,
                  Arr.filter(tasks, (task) => !task.done),
                  grouped.done.length
                )
              )
        );

  return h.main
    .class(
      compact
        ? "mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-5 bg-background px-4 pt-5 pb-28 text-foreground"
        : "mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-6 bg-background px-6 pt-7 pb-28 text-foreground lg:max-w-6xl lg:px-8"
    )
    .children(HomeHeader(h, compact, summary), content);
};
