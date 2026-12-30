import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { MoneySummaryTag } from "./money-summary-query.ts";

export class RetryMoneySummary extends Command.Service<RetryMoneySummary>()(
  "app/RetryMoneySummary",
  {
    invalidates: () => [MoneySummaryTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
