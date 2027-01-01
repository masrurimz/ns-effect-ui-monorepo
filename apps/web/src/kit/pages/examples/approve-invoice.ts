import { CheckCircle2 } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const approveInvoicePage: ExamplePage = {
  files: ["pages/money/ui/invoices-list.ts"],
  group: "Money",
  icon: CheckCircle2,
  id: "approve-invoice",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/invoices",
      title: "See what waits",
    },
    {
      path: "/projects/lestari/money/invoices",
      title: "Check the budget",
    },
    {
      path: "/projects/lestari/money/invoices",
      play: [{ click: "Approve Toko Bangunan Jaya" }],
      title: "Confirm",
    },
    {
      path: "/projects/lestari/money/invoices",
      play: [
        { click: "Approve Toko Bangunan Jaya" },
        { click: "Approve invoice" },
      ],
      title: "Done",
    },
  ],
  summary:
    "Approve an invoice from the waiting list and see the budget check first.",
  title: "Approve an invoice",
  why: [
    "On a phone the first waiting invoice opens for review by itself, so the budget line is already on screen.",
    "The Approve button asks first, and the confirm dialog shows the amount, the supplier and what it costs the budget.",
    "After saving, the invoice leaves the waiting list and joins the decided rows.",
  ],
};
