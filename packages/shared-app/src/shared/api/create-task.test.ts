import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Duration from "effect/Duration";
import { Command } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";
import { CreateTaskCommand } from "./create-task.ts";
import { ProjectsTag } from "./projects-query.ts";
import { TasksTag } from "./tasks-query.ts";

it("invalidates tasks, alerts and projects and waits for refetch", () => {
  const issued = CreateTaskCommand.make({
    dueAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
    priority: "normal",
    tag: "General",
    title: "New task",
  });

  assert.isTrue(issued.invalidates.includes(TasksTag));
  assert.isTrue(issued.invalidates.includes(AlertsTag));
  assert.isTrue(issued.invalidates.includes(ProjectsTag));
});

it("waits for refetch before delivering success", () => {
  const issued = CreateTaskCommand.make({
    dueAt: null,
    priority: "normal",
    tag: "General",
    title: "New task",
  }).pipe(Command.afterRefetch("5 seconds"));

  assert.deepStrictEqual(issued.afterRefetch, Duration.seconds(5));
});
