import { ListChecks } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const addTaskPage: ExamplePage = {
  files: [
    "pages/tasks/ui/task-composer.ts",
    "pages/tasks/ui/task-form-rows.ts",
  ],
  group: "Tasks",
  icon: ListChecks,
  id: "add-task",
  level: "examples",
  steps: [
    {
      path: "/",
      title: "Open the task list",
    },
    {
      path: "/",
      play: [{ click: "New task details" }],
      title: "Open the new task form",
    },
    {
      path: "/",
      play: [
        { click: "New task details" },
        { fill: "Title", value: "Order the kitchen lamps" },
      ],
      title: "Type a title",
    },
    {
      path: "/",
      play: [
        { click: "New task details" },
        { fill: "Title", value: "Order the kitchen lamps" },
        { click: "Create" },
      ],
      title: "Create and see it in the list",
    },
  ],
  summary: "Add a task from the home list and see it appear in place.",
  title: "Add a task",
  why: [
    "The form opens from the list itself, so the task goes straight into the current view.",
    "The title field is ready to type in, and Create stays one tap away.",
    "The new task appears in the list right after creating, with no page change to chase.",
  ],
};
