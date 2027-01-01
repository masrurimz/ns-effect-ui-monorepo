import { LoaderCircle } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const loadingPage: ExamplePage = {
  files: ["pages/money/ui/invoices-page.ts"],
  group: "Empty and errors",
  icon: LoaderCircle,
  id: "loading",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/invoices",
      scene: "loading",
      title: "Loading invoices",
    },
    {
      path: "/projects/lestari/money/reports/monthly",
      scene: "loading",
      title: "Loading report",
    },
  ],
  summary: "Slow lists show loading rows while the request runs.",
  title: "Loading",
  why: [
    "Loading rows match the list shape, so the page does not jump when data lands.",
    "The loading text names what is coming, so a slow wait reads as work, not a hang.",
    "The header stays put, so the page keeps its identity while it loads.",
  ],
};
