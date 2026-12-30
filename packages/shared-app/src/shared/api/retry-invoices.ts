import * as Effect from "effect/Effect";
import { Command } from "effect/ui";

import { InvoicesTag } from "./invoices-query.ts";

export class RetryInvoices extends Command.Service<RetryInvoices>()(
  "app/RetryInvoices",
  {
    invalidates: () => [InvoicesTag],
  }
) {
  static readonly layer = this.toLayer(() => Effect.void);
}
