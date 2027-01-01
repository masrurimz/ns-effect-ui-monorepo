import { Inbox } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const nothingYetPage: ExamplePage = {
  files: ["pages/tasks/ui/task-home.ts"],
  group: "Empty and errors",
  icon: Inbox,
  id: "nothing-yet",
  level: "examples",
  steps: [
    {
      path: "/tasks/all",
      scene: "empty",
      title: "No open tasks",
    },
    {
      path: "/",
      scene: "empty",
      title: "Nothing to do yet",
    },
  ],
  summary: "Empty lists say what is missing and point to the next step.",
  title: "Nothing yet",
  why: [
    "The empty view names the list, so an empty page never reads as a broken one.",
    "The sentence says what fills the list, so the next step is obvious.",
    "The new task button stays in the header, so adding the first task takes one tap.",
  ],
};
