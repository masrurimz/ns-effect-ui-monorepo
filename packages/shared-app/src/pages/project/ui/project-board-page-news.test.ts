import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";

import { taskSeed } from "../../../shared/testing/index.ts";
import { projectBoardNews } from "./project-board-page-news.ts";

const started = taskSeed({
  id: "t-doing",
  startedAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
  title: "Doing one",
});

const done = taskSeed({ done: true, id: "t-done", title: "Done one" });

it("returns null while loading and for an empty board", () => {
  assert.isNull(projectBoardNews(null));
  assert.isNull(projectBoardNews([]));
});

it("says one task is ready to start", () => {
  assert.deepStrictEqual(
    projectBoardNews([taskSeed({ id: "t1", title: "First" })]),
    { detail: undefined, strong: "1 task", text: "ready to start" }
  );
});

it("counts tasks ready to start before tasks in progress", () => {
  assert.deepStrictEqual(
    projectBoardNews([
      taskSeed({ id: "t1", title: "First" }),
      taskSeed({ id: "t2", title: "Second" }),
      started,
    ]),
    { detail: undefined, strong: "2 tasks", text: "ready to start" }
  );
});

it("says tasks in progress when none are ready to start", () => {
  assert.deepStrictEqual(projectBoardNews([started, done]), {
    detail: undefined,
    strong: "1 task",
    text: "in progress",
  });
  assert.deepStrictEqual(projectBoardNews([started, started]), {
    detail: undefined,
    strong: "2 tasks",
    text: "in progress",
  });
});

it("says everything is done when only done tasks remain", () => {
  assert.deepStrictEqual(projectBoardNews([done]), {
    text: "Everything is done",
  });
});
