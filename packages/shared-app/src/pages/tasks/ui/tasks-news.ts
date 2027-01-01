import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";
import type { DueGroupKey, GroupedTasks, TaskView } from "./task-groups.ts";
import { homeProgress } from "./task-groups.ts";

export interface TasksNewsInput {
  readonly date: string;
  readonly greeting: string;
  readonly grouped: GroupedTasks;
  readonly loaded: boolean;
  readonly now: DateTime.Utc;
  readonly showEmpty: boolean;
  readonly timeZone: string;
  readonly view: TaskView;
}

const groupCount = (grouped: GroupedTasks, key: DueGroupKey): number =>
  Option.getOrUndefined(
    Arr.findFirst(grouped.groups, (group) => group.key === key)
  )?.tasks.length ?? 0;

const homeNews = (input: TasksNewsInput): PageNews => {
  const progress = homeProgress(input.grouped, input.now, input.timeZone);

  if (progress === null) {
    return { detail: input.date, text: input.greeting };
  }

  const ring = {
    done: progress.done,
    label: "Done today",
    total: progress.total,
  };

  const left = progress.total - progress.done;

  if (left === 0) {
    return { detail: input.date, ring, text: "All done for today" };
  }

  return {
    ...countNews(
      left,
      {
        many: ["tasks", "left for today"],
        none: "All done for today",
        one: ["task", "left for today"],
      },
      input.date
    ),
    ring,
  };
};

const todayNews = (grouped: GroupedTasks): PageNews => {
  const late = groupCount(grouped, "overdue");
  const dueToday = groupCount(grouped, "today");

  if (late > 0) {
    return countNews(
      late,
      {
        many: ["tasks", "are late"],
        none: "Nothing late",
        one: ["task", "is late"],
      },
      dueToday > 0 ? `${dueToday} more due today` : undefined
    );
  }

  return countNews(dueToday, {
    many: ["tasks", "due today"],
    none: "Nothing due today",
    one: ["task", "due today"],
  });
};

const upcomingNews = (grouped: GroupedTasks): PageNews => {
  const next = Option.getOrUndefined(
    Arr.findFirst(grouped.groups, (group) => group.key === "upcoming")
  )?.tasks[0];

  return countNews(
    groupCount(grouped, "upcoming"),
    {
      many: ["tasks", "coming up"],
      none: "Nothing planned",
      one: ["task", "coming up"],
    },
    next === undefined ? undefined : `Next: ${next.title}`
  );
};

/** The header sentence for a tasks view, or `null` while loading, after a failure, or when the page shows its own empty state. */
export const tasksNews = (input: TasksNewsInput): PageNews | null => {
  if (!input.loaded || input.showEmpty) {
    return null;
  }

  switch (input.view) {
    case "all": {
      const open = Arr.reduce(
        input.grouped.groups,
        0,
        (count, group) => count + group.tasks.length
      );

      return countNews(open, {
        many: ["tasks", "still open"],
        none: "No open tasks",
        one: ["task", "still open"],
      });
    }

    case "done": {
      return countNews(input.grouped.done.length, {
        many: ["tasks", "finished"],
        none: "Nothing done yet",
        one: ["task", "finished"],
      });
    }

    case "home": {
      return homeNews(input);
    }

    case "today": {
      return todayNews(input.grouped);
    }

    case "upcoming": {
      return upcomingNews(input.grouped);
    }

    default: {
      return null;
    }
  }
};
