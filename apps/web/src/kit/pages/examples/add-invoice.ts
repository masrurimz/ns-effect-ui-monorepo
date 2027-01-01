import { ReceiptText } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const addInvoicePage: ExamplePage = {
  files: ["pages/money/ui/invoice-form.ts"],
  group: "Money",
  icon: ReceiptText,
  id: "add-invoice",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/invoices/new",
      title: "Open the form",
    },
    {
      path: "/projects/lestari/money/invoices/new",
      play: [
        { click: "Supplier Pick or add a supplier" },
        { click: "Supplier Toko Bangunan Jaya" },
        { click: "Materials" },
      ],
      title: "Pick the supplier and category",
    },
    {
      path: "/projects/lestari/money/invoices/new",
      play: [
        { click: "Supplier Pick or add a supplier" },
        { click: "Supplier Toko Bangunan Jaya" },
        { click: "Materials" },
        { fill: "Amount", value: "1500000" },
      ],
      title: "Check what is left in the budget",
    },
    {
      path: "/projects/lestari/money/invoices/new",
      play: [
        { click: "Supplier Pick or add a supplier" },
        { click: "Supplier Toko Bangunan Jaya" },
        { click: "Materials" },
        { fill: "Amount", value: "1500000" },
        { click: "Save" },
      ],
      title: "Save and land in the waiting list",
    },
  ],
  summary: "Add an invoice and watch the budget update before saving.",
  title: "Add an invoice",
  why: [
    "The supplier list comes from invoices already on the project, so a known supplier takes one tap.",
    "The budget line updates as the amount changes, so an over-budget entry is visible before saving.",
    "Saving puts the invoice in the waiting list with its amount and issue date.",
  ],
};
