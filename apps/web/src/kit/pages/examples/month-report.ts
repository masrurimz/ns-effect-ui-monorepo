import { ChartColumn } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const monthReportPage: ExamplePage = {
  files: ["pages/money/ui/money-reports-page.ts"],
  group: "Money",
  icon: ChartColumn,
  id: "month-report",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/reports/monthly",
      title: "Monthly spending",
    },
    {
      path: "/projects/lestari/money/reports/suppliers",
      title: "Who we paid most",
    },
  ],
  summary: "See approved spending by month and by supplier.",
  title: "Month report",
  why: [
    "Only approved invoices count, so the report never moves on a waiting entry.",
    "Materials and labour sit side by side, so one month reads as two stacked bars and one table row.",
    "The supplier view ranks who we paid most, with the same approved numbers behind it.",
  ],
};
