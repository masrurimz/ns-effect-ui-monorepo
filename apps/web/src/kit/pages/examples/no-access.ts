import { ShieldX } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const noAccessPage: ExamplePage = {
  files: ["pages/money/ui/invoices-page.ts"],
  group: "Empty and errors",
  icon: ShieldX,
  id: "no-access",
  level: "examples",
  steps: [
    {
      path: "/projects/lestari/money/invoices",
      scene: "forbidden",
      title: "You cannot view invoices here",
    },
    {
      path: "/projects/lestari/money/invoices",
      play: [{ click: "Back to home" }],
      scene: "forbidden",
      title: "Back to home",
    },
  ],
  summary: "A role without access sees a plain message, not the data.",
  title: "No access",
  why: [
    "The heading names the page, so a denied visit reads as a role limit, not a dead end.",
    "The message says to ask a chair, so the person knows who can change it.",
    "Back to home returns to a page the role can see, with no error to dismiss.",
  ],
};
