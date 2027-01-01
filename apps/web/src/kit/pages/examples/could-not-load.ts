import { CircleAlert } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const couldNotLoadPage: ExamplePage = {
  files: ["pages/money/ui/invoices-page.ts"],
  group: "Empty and errors",
  icon: CircleAlert,
  id: "could-not-load",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/invoices",
      scene: "error",
      title: "Could not load invoices",
    },
  ],
  summary: "A failed load keeps the page and offers one retry.",
  title: "Could not load",
  why: [
    "The failed card names what did not load, so the rest of the page stays readable.",
    "Try again re-runs the same request, so the page recovers without a reload.",
    "No error text leaks from the server, so the message stays short and plain.",
  ],
};
