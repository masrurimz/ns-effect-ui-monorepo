import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { TasksTag } from "../../../shared/api/index.ts";

export class RefreshTasksCommand extends Command.Service<RefreshTasksCommand>()(
  "app/RefreshTasks",
  {
    invalidates: () => [TasksTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
