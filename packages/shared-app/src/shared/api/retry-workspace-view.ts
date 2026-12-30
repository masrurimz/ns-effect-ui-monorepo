import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { WorkspaceTag } from "./workspace-query.ts";

export class RetryWorkspaceView extends Command.Service<RetryWorkspaceView>()(
  "app/RetryWorkspaceView",
  {
    invalidates: () => [WorkspaceTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
