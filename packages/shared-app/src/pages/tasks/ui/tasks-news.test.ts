import { assert, describe, it } from "@effect/vitest";
import type { Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";

import { groupTasks } from "./task-groups.ts";
import type { TaskView } from "./task-groups.ts";
import { tasksNews } from "./tasks-news.ts";

const timeZone = "Asia/Jakarta";
const now = DateTime.makeUnsafe("2026-12-28T10:00:00Z");
const date = "Monday, December 28, 2026";
const greeting = "Good afternoon";

const task = (id: string, dueAt: string | null, done = false): Task => ({
  canDelete: false,
  canEdit: false,
  createdAt: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
  done,
  dueAt: dueAt === null ? null : DateTime.makeUnsafe(dueAt),
  id,
  notes: "",
  orgId: "root",
  priority: "normal",
  startedAt: null,
  tag: "General",
  title: id,
});

const newsFor = (tasks: readonly Task[], view: TaskView, loaded = true) =>
  tasksNews({
    date,
    greeting,
    grouped: groupTasks(tasks, now, timeZone),
    loaded,
    now,
    showEmpty: false,
    timeZone,
    view,
  });

describe("tasksNews", () => {
  it("is null while loading or when the page shows its own empty state", () => {
    assert.strictEqual(
      newsFor([task("a", "2026-12-28T12:00:00Z")], "today", false),
      null
    );
    assert.strictEqual(
      tasksNews({
        date,
        greeting,
        grouped: groupTasks([], now, timeZone),
        loaded: true,
        now,
        showEmpty: true,
        timeZone,
        view: "home",
      }),
      null
    );
  });

  it("says the greeting with the date when nothing is due today", () => {
    assert.deepStrictEqual(newsFor([task("undated", null)], "home"), {
      detail: date,
      text: greeting,
    });
  });

  it("counts tasks left for today and rings done today of total", () => {
    assert.deepStrictEqual(
      newsFor(
        [
          task("open", "2026-12-28T12:00:00Z"),
          task("done-today", "2026-12-28T08:00:00Z", true),
        ],
        "home"
      ),
      {
        detail: date,
        ring: { done: 1, label: "Done today", total: 2 },
        strong: "1 task",
        text: "left for today",
      }
    );
    assert.deepStrictEqual(
      newsFor(
        [
          task("open-1", "2026-12-28T12:00:00Z"),
          task("open-2", "2026-12-27T10:00:00Z"),
          task("done-today", "2026-12-28T08:00:00Z", true),
        ],
        "home"
      ),
      {
        detail: date,
        ring: { done: 1, label: "Done today", total: 3 },
        strong: "2 tasks",
        text: "left for today",
      }
    );
  });

  it("says all done for today when every due task is done", () => {
    assert.deepStrictEqual(
      newsFor(
        [
          task("done-1", "2026-12-28T08:00:00Z", true),
          task("done-2", "2026-12-28T09:00:00Z", true),
        ],
        "home"
      ),
      {
        detail: date,
        ring: { done: 2, label: "Done today", total: 2 },
        text: "All done for today",
      }
    );
  });

  it("counts late tasks first, then what is still due today", () => {
    assert.deepStrictEqual(
      newsFor(
        [
          task("late-1", "2026-12-27T10:00:00Z"),
          task("late-2", "2026-12-27T11:00:00Z"),
          task("due", "2026-12-28T12:00:00Z"),
        ],
        "today"
      ),
      {
        detail: "1 more due today",
        strong: "2 tasks",
        text: "are late",
      }
    );
    assert.deepStrictEqual(
      newsFor(
        [
          task("late", "2026-12-27T10:00:00Z"),
          task("due-1", "2026-12-28T12:00:00Z"),
          task("due-2", "2026-12-28T13:00:00Z"),
        ],
        "today"
      ),
      {
        detail: "2 more due today",
        strong: "1 task",
        text: "is late",
      }
    );
    assert.deepStrictEqual(
      newsFor([task("late", "2026-12-27T10:00:00Z")], "today"),
      {
        detail: undefined,
        strong: "1 task",
        text: "is late",
      }
    );
  });

  it("counts tasks due today when nothing is late", () => {
    assert.deepStrictEqual(
      newsFor([task("due", "2026-12-28T12:00:00Z")], "today"),
      {
        detail: undefined,
        strong: "1 task",
        text: "due today",
      }
    );
    assert.deepStrictEqual(
      newsFor(
        [
          task("due-1", "2026-12-28T12:00:00Z"),
          task("due-2", "2026-12-28T13:00:00Z"),
        ],
        "today"
      ),
      { detail: undefined, strong: "2 tasks", text: "due today" }
    );
    assert.deepStrictEqual(newsFor([], "today"), {
      text: "Nothing due today",
    });
  });

  it("counts upcoming tasks and names the next one", () => {
    assert.deepStrictEqual(
      newsFor([task("next", "2026-12-29T12:00:00Z")], "upcoming"),
      { detail: "Next: next", strong: "1 task", text: "coming up" }
    );
    assert.deepStrictEqual(
      newsFor(
        [
          task("later", "2026-12-30T12:00:00Z"),
          task("next", "2026-12-29T12:00:00Z"),
        ],
        "upcoming"
      ),
      { detail: "Next: next", strong: "2 tasks", text: "coming up" }
    );
    assert.deepStrictEqual(newsFor([], "upcoming"), {
      text: "Nothing planned",
    });
  });

  it("counts open tasks for all and finished tasks for done", () => {
    assert.deepStrictEqual(newsFor([task("open", null)], "all"), {
      detail: undefined,
      strong: "1 task",
      text: "still open",
    });
    assert.deepStrictEqual(
      newsFor(
        [task("open-1", null), task("open-2", "2026-12-29T12:00:00Z")],
        "all"
      ),
      { detail: undefined, strong: "2 tasks", text: "still open" }
    );
    assert.deepStrictEqual(newsFor([], "all"), { text: "No open tasks" });

    assert.deepStrictEqual(newsFor([task("done", null, true)], "done"), {
      detail: undefined,
      strong: "1 task",
      text: "finished",
    });
    assert.deepStrictEqual(
      newsFor([task("done-1", null, true), task("done-2", null, true)], "done"),
      { detail: undefined, strong: "2 tasks", text: "finished" }
    );
    assert.deepStrictEqual(newsFor([], "done"), {
      text: "Nothing done yet",
    });
  });
});
