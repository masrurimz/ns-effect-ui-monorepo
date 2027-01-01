import { Search } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const findInListPage: ExamplePage = {
  files: ["pages/money/ui/invoices-list.ts", "pages/money/ui/invoices-page.ts"],
  group: "Tasks",
  icon: Search,
  id: "find-in-list",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/invoices",
      title: "Open the invoice list",
    },
    {
      path: "/projects/lestari/money/invoices",
      play: [{ click: "Filters" }],
      title: "Open the filters",
    },
    {
      path: "/projects/lestari/money/invoices",
      play: [{ click: "Filters" }, { click: "Supplier" }],
      title: "Search the suppliers",
    },
    {
      path: "/projects/lestari/money/invoices",
      play: [
        { click: "Filters" },
        { click: "Supplier" },
        { fill: "Search suppliers", value: "Semen" },
        { click: "Semen Sentosa" },
        { click: "Show results" },
      ],
      title: "Pick one supplier and narrow the list",
    },
  ],
  summary: "Find one supplier in a long invoice list with the supplier filter.",
  title: "Find in a long list",
  why: [
    "The supplier list grows past thirty rows, so it gets a search box instead of a long scroll.",
    "Typing a name filters the list before you tap, so only matching suppliers show.",
    "The filter applies as you tap, and the list narrows to that supplier's invoices.",
  ],
};
