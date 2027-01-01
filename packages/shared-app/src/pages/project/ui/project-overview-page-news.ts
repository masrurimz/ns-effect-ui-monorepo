import type { ProjectSummary, Task } from "@ns-effect-ui/domain";
import { Order } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import { formatShortDay } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

const byDue = Order.mapInput(
  Order.Number,
  (task: Task) => task.dueAt?.epochMilliseconds ?? Number.MAX_SAFE_INTEGER
);

const nextDetail = (tasks: readonly Task[], timeZone: string): string => {
  const open = Arr.sort(
    Arr.filter(tasks, (task) => !task.done),
    byDue
  );

  return Option.match(Arr.head(open), {
    onNone: () => "Nothing left to do",
    onSome: ({ dueAt, title }) =>
      dueAt === null || dueAt === undefined
        ? `Next: ${title}`
        : `Next: ${title}, ${formatShortDay(dueAt, timeZone)}`,
  });
};

export const projectOverviewNews = (
  project: Pick<ProjectSummary, "doneTasks" | "totalTasks">,
  tasks: readonly Task[] | null,
  timeZone: string
): PageNews | null => {
  if (project.totalTasks === 0) {
    return null;
  }

  const percent = Math.round((project.doneTasks / project.totalTasks) * 100);

  return {
    detail: tasks === null ? undefined : nextDetail(tasks, timeZone),
    ring: {
      done: project.doneTasks,
      label: "Tasks done",
      total: project.totalTasks,
    },
    strong: `${percent}%`,
    text: "done",
  };
};
