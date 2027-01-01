import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";

import { projectSeed, taskSeed } from "../../../shared/testing/index.ts";
import { projectOverviewNews } from "./project-overview-page-news.ts";

it("returns null when there are no tasks yet", () => {
  assert.isNull(
    projectOverviewNews(projectSeed({ doneTasks: 0, totalTasks: 0 }), [], "UTC")
  );
});

it("shows the percent at once and waits for tasks for the next detail", () => {
  assert.deepStrictEqual(
    projectOverviewNews(
      projectSeed({ doneTasks: 2, totalTasks: 4 }),
      null,
      "UTC"
    ),
    {
      detail: undefined,
      ring: { done: 2, label: "Tasks done", total: 4 },
      strong: "50%",
      text: "done",
    }
  );
});

it("adds the next task without the year once tasks load", () => {
  assert.deepStrictEqual(
    projectOverviewNews(
      projectSeed({ doneTasks: 1, totalTasks: 4 }),
      [
        taskSeed({
          dueAt: DateTime.makeUnsafe("2027-03-15T09:00:00Z"),
          id: "t1",
          title: "Send the building permit",
        }),
      ],
      "Asia/Jakarta"
    ),
    {
      detail: "Next: Send the building permit, Mar 15",
      ring: { done: 1, label: "Tasks done", total: 4 },
      strong: "25%",
      text: "done",
    }
  );
});

it("picks the soonest open task and skips done ones", () => {
  assert.deepStrictEqual(
    projectOverviewNews(
      projectSeed(),
      [
        taskSeed({
          dueAt: DateTime.makeUnsafe("2027-03-20T09:00:00Z"),
          id: "t-late",
          title: "Later",
        }),
        taskSeed({
          done: true,
          dueAt: DateTime.makeUnsafe("2027-03-01T09:00:00Z"),
          id: "t-done",
          title: "Finished",
        }),
        taskSeed({
          dueAt: DateTime.makeUnsafe("2027-03-10T09:00:00Z"),
          id: "t-early",
          title: "Earlier",
        }),
      ],
      "UTC"
    )?.detail,
    "Next: Earlier, Mar 10"
  );
});

it("says nothing is left when every task is done", () => {
  assert.deepStrictEqual(
    projectOverviewNews(
      projectSeed(),
      [taskSeed({ done: true, id: "t1", title: "Finished" })],
      "UTC"
    )?.detail,
    "Nothing left to do"
  );
});
