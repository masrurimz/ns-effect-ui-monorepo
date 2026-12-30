import type { Priority, Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { Command } from "effect/ui";
import type { Html } from "effect/ui/html";
import { VirtualList } from "effect/ui/kit";
import { Check, ListChecks, Plus, X } from "lucide";

import { cn } from "#lib/cn";
import { Button } from "#ui/button";
import { Card } from "#ui/card";
import { Separator } from "#ui/separator";

import { LucideIcon, Page } from "../../../shared/ui/blocks/index.ts";
import {
  dateLabelFor,
  dueLabeller,
  greetingFor,
  groupTasks,
  homeProgress,
  tasksForView,
} from "./task-groups.ts";
import type {
  DueGroup,
  DueLabel,
  HomeProgress,
  TaskView,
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

export const cssMs = (value: string): number => Number.parseFloat(value) || 0;

const tokenMs = (name: string): number =>
  cssMs(
    Str.trim(getComputedStyle(document.documentElement).getPropertyValue(name))
  );

const tokenEase = (name: string): string =>
  Str.trim(getComputedStyle(document.documentElement).getPropertyValue(name));

const playBurst = (node: Element): void => {
  const slideEase = tokenEase("--ease-slide");

  const circleOptions: KeyframeAnimationOptions = {
    duration: tokenMs("--motion-done"),
  };

  if (slideEase !== "") {
    circleOptions.easing = slideEase;
  }

  node.animate(
    [{ transform: "scale(0.35) rotate(-70deg)" }, { transform: "none" }],
    circleOptions
  );

  const animateTick = (tick: Element): void => {
    const tickOptions: KeyframeAnimationOptions = {
      delay: tokenMs("--motion-tick-delay"),
      duration: tokenMs("--motion-slide"),
      fill: "backwards",
    };

    if (slideEase !== "") {
      tickOptions.easing = slideEase;
    }

    tick.animate([{ transform: "scale(0)" }, { transform: "none" }], tickOptions);
  };

  const tickNow = node.querySelector("svg");

  if (tickNow !== null) {
    animateTick(tickNow);
  }

  const doc = node.ownerDocument;
  const burstEase = tokenEase("--ease-burst");

  for (let index = 0; index < 6; index += 1) {
    const bit = doc.createElement("span");

    bit.className =
      "pointer-events-none absolute left-1/2 top-1/2 size-1.75 rounded-full bg-primary opacity-0";
    node.append(bit);

    const angle = (index / 6) * Math.PI * 2 + 0.3;

    const bitOptions: KeyframeAnimationOptions = {
      duration: tokenMs("--motion-burst"),
    };

    if (burstEase !== "") {
      bitOptions.easing = burstEase;
    }

    const animation = bit.animate(
      [
        { opacity: 1, transform: "translate(-50%, -50%) scale(1)" },
        {
          opacity: 0,
          transform: `translate(calc(-50% + ${Math.cos(angle) * 25}px), calc(-50% + ${Math.sin(angle) * 25}px)) scale(0.2)`,
        },
      ],
      bitOptions
    );

    animation.onfinish = () => {
      bit.remove();
    };
  }
};

const burstDone = (node: Element): void => {
  if (globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const id = (node as HTMLElement).dataset.taskCircle;
  const doc = node.ownerDocument;

  if (id === undefined || doc.body === null) {
    return;
  }

  const findDone = (): Element | null =>
    [...doc.querySelectorAll<HTMLElement>("[data-task-circle]")].find(
      (el) => el.dataset.taskCircle === id && el.dataset.done === "true"
    ) ?? null;

  const ready = findDone();

  if (ready !== null) {
    playBurst(ready);
    return;
  }

  let observer: MutationObserver;
  let deadline: ReturnType<typeof setTimeout>;

  const stop = (): void => {
    observer.disconnect();
    clearTimeout(deadline);
  };

  observer = new MutationObserver(() => {
    const doneNode = findDone();

    if (doneNode !== null) {
      stop();
      playBurst(doneNode);
    }
  });

  deadline = setTimeout(stop, 1200);

  observer.observe(doc.body, { childList: true, subtree: true });
};

export class BurstDoneCommand extends Command.Service<BurstDoneCommand>()(
  "app/TaskDoneBurst",
  {
    args: { id: Schema.String },
    error: Schema.Never,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      yield* Effect.void;

      return ({ id }: { readonly id: string }) =>
        Effect.sync(() => {
          const circle = globalThis.document?.querySelector(
            `[data-task-circle="${id}"]`
          );

          if (circle !== undefined && circle !== null) {
            burstDone(circle);
          }
        });
    })
  );
}

const dueLooks = {
  hover:
    "m-0 shrink-0 text-end text-detail whitespace-nowrap text-muted-foreground tabular-nums transition-transform duration-fast group-focus-within/row:-translate-x-10 group-hover/row:-translate-x-10 motion-reduce:transition-none data-[overdue=true]:text-destructive",
  swipe:
    "m-0 shrink-0 text-end text-detail whitespace-nowrap text-muted-foreground tabular-nums data-[overdue=true]:text-destructive",
} as const;

const TaskDue = (
  h: Html.H<TasksPageMessage>,
  task: Task,
  label: DueLabel,
  options: { readonly overdue: boolean; readonly swipe: boolean }
) =>
  h.p
    .attr("data-overdue", String(options.overdue && !task.done))
    .class(dueLooks[options.swipe ? "swipe" : "hover"])
    .children(
      h.span.class("sr-only").children("Due "),
      label.day === null
        ? null
        : h.span.children(label.time === "" ? label.day : `${label.day}, `),
      label.time === "" ? null : h.span.children(label.time)
    );

const rowLooks = {
  compact: "relative flex min-w-0 flex-row items-center gap-3 px-4 py-1",
  regular:
    "relative flex min-h-15.5 min-w-0 flex-row items-center gap-3 px-4 py-2.5",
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
    onPress: TasksPageMessageSchema.DeletedTask({
      id: task.id,
      title: task.title,
    }),
    size: compact ? "touch-icon" : "icon-sm",
    variant: "muted",
  })
    .attr("aria-label", `Delete ${task.title}`)
    .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));

  const row = h.div
    .attr("data-task-row", "")
    .class(
      cn(
        rowLooks[compactRows ? "compact" : "regular"],
        compact ? "w-full shrink-0 snap-start" : "group/row"
      )
    )
    .children(
      Button(h, {
        class: "min-w-0 shrink grow",
        onPress: TasksPageMessageSchema.ToggledTask({ id: task.id }),
        size: "touch-inline",
        variant: "bare",
      })
        .attr("aria-pressed", task.done ? "true" : "false")
        .children(
          h.span
            .attr("data-done", String(task.done))
            .attr("data-task-circle", task.id)
            .class(
              "relative flex size-6.5 shrink-0 items-center justify-center rounded-full border border-muted-foreground bg-card data-[done=true]:border-primary data-[done=true]:text-primary-foreground data-[done=true]:bg-primary"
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
                  "m-0 min-h-0 truncate text-row-title text-foreground data-[done=true]:text-muted-foreground data-[done=true]:line-through"
                )
                .children(task.title),
              TaskMeta(h, task)
            )
        ),
      due === null ? null : TaskDue(h, task, due, { overdue, swipe: compact }),
      compact
        ? null
        : h.span
            .class(
              "absolute inset-y-0 end-4 flex items-center opacity-0 transition-opacity duration-fast group-focus-within/row:opacity-100 group-hover/row:opacity-100 motion-reduce:transition-none"
            )
            .children(deleteButton)
    );

  if (!compact) {
    return row;
  }

  return h.div
    .class(
      "flex min-w-0 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
    )
    .children(
      row,
      h.div
        .class("flex w-16 shrink-0 snap-end items-center justify-center")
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

  const circle = { cx: "20", cy: "20", fill: "none", r: String(radius) };

  const ring = h.svg
    .attrs({
      "aria-label": `${done} of ${total} done`,
      role: "img",
      viewBox: "0 0 40 40",
    })
    .class("size-12 shrink-0")
    .children(
      h.circle.attrs({
        ...circle,
        stroke: "var(--border)",
        "stroke-width": "4",
      }),
      h.circle.attrs({
        ...circle,
        stroke: "var(--primary)",
        "stroke-dasharray": `${length * share} ${length}`,
        "stroke-linecap": "round",
        "stroke-width": "4",
        transform: "rotate(-90 20 20)",
      })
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
    .class("m-0 -mt-8 min-w-0 wrap-anywhere text-body text-muted-foreground")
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
