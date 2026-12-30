import { MoneyRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";
import { ApiClient } from "./api-client.ts";
import { InvoicesTag } from "./invoices-query.ts";
import { MoneySummaryTag } from "./money-summary-query.ts";
import { ProjectsTag } from "./projects-query.ts";

export class DecideInvoiceCommand extends UiRpc.CommandService<DecideInvoiceCommand>()(
  "app/DecideInvoice",
  {
    client: ApiClient,
    group: MoneyRpc,
    invalidates: () => [InvoicesTag, MoneySummaryTag, AlertsTag, ProjectsTag],
    tag: "invoices.decide",
  }
) {}
