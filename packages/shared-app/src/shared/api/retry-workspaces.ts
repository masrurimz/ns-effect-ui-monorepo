import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { WorkspacesTag } from "./workspaces-query.ts";

export class RetryWorkspaces extends Command.Service<RetryWorkspaces>()(
  "app/RetryWorkspaces",
  {
    invalidates: () => [WorkspacesTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
