import { assert, describe, it } from "@effect/vitest";
import type { Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";

import {
  dateLabelFor,
  greetingFor,
  groupTasks,
  dueLabeller,
  homeProgress,
  taskSummary,
  tasksForView,
} from "./task-groups.ts";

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

const at = (iso: string) => DateTime.makeUnsafe(iso);

const read = (dueAt: string) => {
  const { day, time } = label(DateTime.makeUnsafe(dueAt));

  return [day, Str.replaceAll(time, /\s/gu, " ")];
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
      Arr.map(grouped.groups, ({ tasks, title }) => [
        title,
        ...Arr.map(tasks, ({ id }) => id),
      ]),
      [
        ["Overdue", "yesterday", "this morning"],
        ["Today", "tonight"],
        ["Upcoming", "tomorrow", "later"],
        ["No date", "undated"],
      ]
    );
    assert.deepStrictEqual(
      Arr.map(grouped.done, ({ id }) => id),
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
      Arr.map(groups, ({ title }) => title),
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

  it("filters grouped tasks to each view", () => {
    const grouped = groupTasks(
      [
        task("undated", null),
        task("later", "2027-01-03T17:00:00Z"),
        task("tomorrow", "2026-12-28T17:00:00Z"),
        task("tonight", "2026-12-28T16:59:59Z"),
        task("finished today", "2026-12-28T10:00:00Z", true),
        task("finished earlier", "2026-12-01T10:00:00Z", true),
        task("finished undated", null, true),
        task("yesterday", "2026-12-27T10:00:00Z"),
      ],
      now,
      timeZone
    );

    const ids = (view: Parameters<typeof tasksForView>[1]) => {
      const filtered = tasksForView(grouped, view, now, timeZone);

      return [
        Arr.map(filtered.groups, (group) => [
          group.title,
          ...Arr.map(group.tasks, ({ done, id }) => `${id}${done ? "*" : ""}`),
        ]),
        Arr.map(filtered.done, ({ id }) => id),
      ];
    };

    assert.deepStrictEqual(ids("home"), [
      [
        ["Overdue", "yesterday"],
        ["Today", "finished today*", "tonight"],
        ["No date", "undated"],
      ],
      [],
    ]);
    assert.deepStrictEqual(ids("today"), [
      [
        ["Overdue", "yesterday"],
        ["Today", "tonight"],
      ],
      [],
    ]);
    assert.deepStrictEqual(ids("upcoming"), [
      [["Upcoming", "tomorrow", "later"]],
      [],
    ]);
    assert.deepStrictEqual(ids("all"), [
      [
        ["Overdue", "yesterday"],
        ["Today", "tonight"],
        ["Upcoming", "tomorrow", "later"],
        ["No date", "undated"],
      ],
      [],
    ]);
    assert.deepStrictEqual(ids("done"), [
      [],
      ["finished today", "finished earlier", "finished undated"],
    ]);
  });

  it("keeps a near-midnight due time in its local day", () => {
    const lateNow = DateTime.makeUnsafe("2026-12-28T16:30:00Z");

    const grouped = groupTasks(
      [
        task("before midnight", "2026-12-28T16:59:59Z"),
        task("after midnight", "2026-12-28T17:30:00Z"),
        task("done after midnight", "2026-12-28T17:30:00Z", true),
        task("done before midnight", "2026-12-28T16:45:00Z", true),
      ],
      lateNow,
      timeZone
    );

    const home = tasksForView(grouped, "home", lateNow, timeZone);

    assert.deepStrictEqual(
      Arr.map(home.groups, (group) => [
        group.title,
        ...Arr.map(group.tasks, ({ id }) => id),
      ]),
      [["Today", "done before midnight", "before midnight"]]
    );
    assert.deepStrictEqual(
      Arr.map(
        tasksForView(grouped, "upcoming", lateNow, timeZone).groups,
        (group) => Arr.map(group.tasks, ({ id }) => id)
      ),
      [["after midnight"]]
    );
    assert.deepStrictEqual(
      Arr.map(
        tasksForView(grouped, "today", lateNow, timeZone).groups,
        (group) => [group.title, ...Arr.map(group.tasks, ({ id }) => id)]
      ),
      [["Today", "before midnight"]]
    );
  });

  it("counts only overdue and today tasks for home progress", () => {
    const grouped = groupTasks(
      [
        task("undated", null),
        task("later", "2027-01-03T17:00:00Z"),
        task("tonight", "2026-12-28T16:59:59Z"),
        task("finished today", "2026-12-28T10:00:00Z", true),
        task("finished earlier", "2026-12-01T10:00:00Z", true),
        task("yesterday", "2026-12-27T10:00:00Z"),
      ],
      now,
      timeZone
    );

    assert.deepStrictEqual(homeProgress(grouped, now, timeZone), {
      done: 1,
      total: 3,
    });
    assert.strictEqual(
      homeProgress(
        groupTasks(
          [task("undated", null), task("later", "2027-01-03T17:00:00Z")],
          now,
          timeZone
        ),
        now,
        timeZone
      ),
      null
    );
    assert.strictEqual(
      homeProgress(groupTasks([], now, timeZone), now, timeZone),
      null
    );
  });

  it("greets by local time and the first name, plain when unknown", () => {
    assert.strictEqual(
      greetingFor(at("2026-12-28T02:00:00Z"), timeZone, "Dewi Lestari"),
      "Good morning, Dewi"
    );
    assert.strictEqual(
      greetingFor(at("2026-12-28T07:00:00Z"), timeZone, "Dewi Lestari"),
      "Good afternoon, Dewi"
    );
    assert.strictEqual(
      greetingFor(at("2026-12-28T12:00:00Z"), timeZone, "Dewi Lestari"),
      "Good evening, Dewi"
    );
    assert.strictEqual(
      greetingFor(at("2026-12-28T02:00:00Z"), timeZone, null),
      "Good morning"
    );
    assert.strictEqual(
      greetingFor(at("2026-12-28T02:00:00Z"), timeZone, "  "),
      "Good morning"
    );
    assert.strictEqual(
      dateLabelFor(at("2026-12-28T16:30:00Z"), timeZone, "en-US"),
      "Monday, December 28"
    );
  });

  it("says when everything is done and stays quiet with no tasks", () => {
    assert.strictEqual(
      taskSummary(groupTasks([task("a", null, true)], now, timeZone)),
      "All done"
    );
    assert.strictEqual(taskSummary(groupTasks([], now, timeZone)), "");
  });
});
