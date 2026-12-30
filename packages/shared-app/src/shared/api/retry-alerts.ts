import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";

export class RetryAlerts extends Command.Service<RetryAlerts>()(
  "app/RetryAlerts",
  {
    invalidates: () => [AlertsTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
