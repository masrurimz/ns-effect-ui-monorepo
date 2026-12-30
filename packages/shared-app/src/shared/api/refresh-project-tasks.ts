import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { TasksTag } from "./tasks-query.ts";

export class RefreshProjectTasksCommand extends Command.Service<RefreshProjectTasksCommand>()(
  "app/RefreshProjectTasks",
  {
    invalidates: () => [TasksTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
