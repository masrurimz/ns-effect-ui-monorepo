import { assert, describe, it } from "@effect/vitest";
import type { Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";

import { groupTasks, dueLabeller, taskSummary } from "./task-groups.ts";

const timeZone = "Asia/Jakarta";

const now = DateTime.makeUnsafe("2026-12-28T10:00:00Z");

const task = (id: string, dueAt: string | null, done = false): Task => ({
  done,
  dueAt: dueAt === null ? null : DateTime.makeUnsafe(dueAt),
  id,
  priority: "normal",
  tag: "General",
  title: id,
});

const label = dueLabeller({ locale: "en-US", now, timeZone });

const read = (dueAt: string) => {
  const { day, time } = label(DateTime.makeUnsafe(dueAt));

  return [day, time.replaceAll(/\s/gu, " ")];
};

describe("task groups", () => {
  it("groups open tasks by local day and keeps done tasks apart", () => {
    const grouped = groupTasks(
      [
        task("undated", null),
        task("later", "2027-01-03T17:00:00Z"),
        task("tomorrow", "2026-12-28T17:00:00Z"),
        task("tonight", "2026-12-28T16:59:59Z"),
        task("this morning", "2026-12-28T01:00:00Z"),
        task("yesterday", "2026-12-27T10:00:00Z"),
        task("finished", "2026-12-01T10:00:00Z", true),
      ],
      now,
      timeZone
    );

    assert.deepStrictEqual(
      grouped.groups.map(({ tasks, title }) => [
        title,
        ...tasks.map(({ id }) => id),
      ]),
      [
        ["Overdue", "yesterday", "this morning"],
        ["Today", "tonight"],
        ["Upcoming", "tomorrow", "later"],
        ["No date", "undated"],
      ]
    );
    assert.deepStrictEqual(
      grouped.done.map(({ id }) => id),
      ["finished"]
    );
    assert.strictEqual(taskSummary(grouped), "6 open, 2 overdue");
  });

  it("a task due exactly now is not overdue yet", () => {
    const { groups } = groupTasks(
      [task("now", "2026-12-28T10:00:00Z")],
      now,
      timeZone
    );

    assert.deepStrictEqual(
      groups.map(({ title }) => title),
      ["Today"]
    );
  });

  it("names near days and spells out far ones", () => {
    assert.deepStrictEqual(read("2026-12-28T10:30:00Z"), [null, "5:30 PM"]);
    assert.deepStrictEqual(read("2026-12-27T02:00:00Z"), [
      "Yesterday",
      "9:00 AM",
    ]);
    assert.deepStrictEqual(read("2026-12-28T17:00:00Z"), [
      "Tomorrow",
      "12:00 AM",
    ]);
    assert.deepStrictEqual(read("2026-12-25T02:05:00Z"), [
      "Fri, Dec 25",
      "9:05 AM",
    ]);
    assert.deepStrictEqual(read("2027-01-04T02:00:00Z"), [
      "Jan 4, 2027",
      "9:00 AM",
    ]);
  });

  it("says when everything is done and stays quiet with no tasks", () => {
    assert.strictEqual(
      taskSummary(groupTasks([task("a", null, true)], now, timeZone)),
      "All done"
    );
    assert.strictEqual(taskSummary(groupTasks([], now, timeZone)), "");
  });
});
