import { stageOf } from "@ns-effect-ui/domain";
import type { Task } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";

import { countNews } from "../../../shared/ui/blocks/index.ts";
import type { PageNews } from "../../../shared/ui/blocks/index.ts";

const inStage = (tasks: readonly Task[], stage: string): number =>
  Arr.filter(tasks, (task) => stageOf(task) === stage).length;

export const projectBoardNews = (
  tasks: readonly Task[] | null
): PageNews | null => {
  if (tasks === null || tasks.length === 0) {
    return null;
  }

  const ready = inStage(tasks, "todo");

  if (ready > 0) {
    return countNews(ready, {
      many: ["tasks", "ready to start"],
      none: "No tasks ready to start",
      one: ["task", "ready to start"],
    });
  }

  const doing = inStage(tasks, "doing");

  if (doing > 0) {
    return countNews(doing, {
      many: ["tasks", "in progress"],
      none: "No tasks in progress",
      one: ["task", "in progress"],
    });
  }

  return { text: "Everything is done" };
};
