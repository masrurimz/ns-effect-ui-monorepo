import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { ProjectsTag } from "./projects-query.ts";

export class RefreshProjectsCommand extends Command.Service<RefreshProjectsCommand>()(
  "app/RefreshProjects",
  {
    invalidates: () => [ProjectsTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
