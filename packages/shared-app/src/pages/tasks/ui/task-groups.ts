import type { Priority, Task } from "@ns-effect-ui/domain";
import { Array as Arr, DateTime, Order } from "effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

export const TaskViewSchema = Schema.Literals([
  "all",
  "done",
  "home",
  "today",
  "upcoming",
]);

export type TaskView = typeof TaskViewSchema.Type;

export const priorityLabel: Record<Priority, string> = {
  high: "High",
  low: "Low",
  normal: "Normal",
};

export const priorities: readonly Priority[] = ["high", "normal", "low"];

export type DueGroupKey = "done" | "none" | "overdue" | "today" | "upcoming";

export interface DueGroup {
  readonly key: DueGroupKey;
  readonly tasks: readonly Task[];
  readonly title: string;
}

export interface GroupedTasks {
  readonly done: readonly Task[];
  readonly groups: readonly DueGroup[];
}

export interface DueLabel {
  readonly day: string | null;
  readonly time: string;
}

const groupTitles: readonly (readonly [DueGroupKey, string])[] = [
  ["overdue", "Overdue"],
  ["today", "Today"],
  ["upcoming", "Upcoming"],
  ["none", "No date"],
];

const dayMillis = 86_400_000;

const wallDay = (value: DateTime.Utc, timeZone: string): number => {
  const zoned = DateTime.setZoneNamedUnsafe(value, timeZone);

  return Math.round(
    DateTime.makeUnsafe(`${DateTime.formatIsoDate(zoned)}T00:00:00Z`)
      .epochMilliseconds / dayMillis
  );
};

const dueGroupOf = (
  task: Task,
  now: DateTime.Utc,
  timeZone: string
): DueGroupKey => {
  if (task.dueAt === null || task.dueAt === undefined) {
    return "none";
  }

  if (task.dueAt.epochMilliseconds < now.epochMilliseconds) {
    return "overdue";
  }

  return wallDay(task.dueAt, timeZone) === wallDay(now, timeZone)
    ? "today"
    : "upcoming";
};

export const groupTasks = (
  tasks: readonly Task[],
  now: DateTime.Utc,
  timeZone: string
): GroupedTasks => {
  const open = Arr.filter(tasks, (task) => !task.done);

  return {
    done: Arr.filter(tasks, (task) => task.done),
    groups: Arr.flatMap(groupTitles, ([key, title]) => {
      const members = Arr.filter(
        open,
        (task) => dueGroupOf(task, now, timeZone) === key
      );

      return members.length === 0
        ? []
        : [
            {
              key,
              tasks: Arr.sortWith(
                members,
                (task) => task.dueAt?.epochMilliseconds ?? 0,
                Order.Number
              ),
              title,
            },
          ];
    }),
  };
};

export const dueLabeller = (input: {
  readonly locale: string | undefined;
  readonly now: DateTime.Utc;
  readonly timeZone: string;
}): ((dueAt: DateTime.Utc) => DueLabel) => {
  const { locale, now, timeZone } = input;
  const today = wallDay(now, timeZone);

  const time = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });

  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
  });

  const monthDay = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone,
  });

  return (dueAt) => {
    const date = DateTime.toDateUtc(dueAt);
    const label = { time: time.format(date) };
    const distance = wallDay(dueAt, timeZone) - today;

    if (distance === 0) {
      return { ...label, day: null };
    }

    if (distance === -1) {
      return { ...label, day: "Yesterday" };
    }

    if (distance === 1) {
      return { day: "Tomorrow", time: "" };
    }

    if (distance > 1) {
      return { day: monthDay.format(date), time: "" };
    }

    return { ...label, day: weekday.format(date) };
  };
};

export interface ViewTasks {
  readonly done: readonly Task[];
  readonly groups: readonly DueGroup[];
}

export const tasksForView = (
  grouped: GroupedTasks,
  view: TaskView,
  now: DateTime.Utc,
  timeZone: string
): ViewTasks => {
  const groupOf = (key: DueGroupKey): DueGroup | undefined =>
    Option.getOrUndefined(
      Arr.findFirst(grouped.groups, (group) => group.key === key)
    );

  const present = (keys: readonly DueGroupKey[]): readonly DueGroup[] =>
    Arr.flatMap(keys, (key) => {
      const group = groupOf(key);

      return group === undefined ? [] : [group];
    });

  if (view === "all") {
    return { done: [], groups: grouped.groups };
  }

  if (view === "done") {
    return { done: grouped.done, groups: [] };
  }

  if (view === "today") {
    return { done: [], groups: present(["overdue", "today"]) };
  }

  if (view === "upcoming") {
    return { done: [], groups: present(["upcoming"]) };
  }

  const todayDay = wallDay(now, timeZone);

  const doneToday = Arr.filter(
    grouped.done,
    (task) =>
      task.dueAt !== null &&
      task.dueAt !== undefined &&
      wallDay(task.dueAt, timeZone) === todayDay
  );

  const openToday = groupOf("today")?.tasks ?? [];

  const merged = [
    ...openToday,
    ...Arr.sortWith(
      doneToday,
      (task) => task.dueAt?.epochMilliseconds ?? 0,
      Order.Number
    ),
  ];

  const todayGroup: readonly DueGroup[] =
    merged.length === 0
      ? []
      : [{ key: "today", tasks: merged, title: "Today" }];

  return {
    done: [],
    groups: [...present(["overdue"]), ...todayGroup, ...present(["none"])],
  };
};

export interface HomeProgress {
  readonly done: number;
  readonly total: number;
}

export const homeProgress = (
  grouped: GroupedTasks,
  now: DateTime.Utc,
  timeZone: string
): HomeProgress | null => {
  const due = Arr.flatMap(
    tasksForView(grouped, "home", now, timeZone).groups,
    (group) =>
      group.key === "overdue" || group.key === "today" ? group.tasks : []
  );

  return due.length === 0
    ? null
    : {
        done: Arr.filter(due, (task) => task.done).length,
        total: due.length,
      };
};

export const greetingFor = (
  now: DateTime.Utc,
  timeZone: string,
  name: string | null
): string => {
  const hour = DateTime.getPart(
    DateTime.setZoneNamedUnsafe(now, timeZone),
    "hour"
  );

  let part = "evening";

  if (hour < 12) {
    part = "morning";
  } else if (hour < 18) {
    part = "afternoon";
  }

  const first = Option.getOrElse(
    Arr.head(Str.split(Str.trim(name ?? ""), /\s+/u)),
    () => ""
  );

  return first === "" ? `Good ${part}` : `Good ${part}, ${first}`;
};

export const dateLabelFor = (
  now: DateTime.Utc,
  timeZone: string,
  locale: string | undefined
): string =>
  new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone,
    weekday: "long",
  }).format(DateTime.toDateUtc(now));

export const taskSummary = (grouped: GroupedTasks): string => {
  const open = Arr.reduce(
    grouped.groups,
    0,
    (count, group) => count + group.tasks.length
  );

  const overdue =
    Option.getOrUndefined(
      Arr.findFirst(grouped.groups, (group) => group.key === "overdue")
    )?.tasks.length ?? 0;

  if (open === 0) {
    return grouped.done.length === 0 ? "" : "All done";
  }

  return overdue === 0 ? `${open} open` : `${open} open, ${overdue} overdue`;
};
