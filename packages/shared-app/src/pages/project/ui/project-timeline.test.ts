import { assert, it } from "@effect/vitest";
import type { Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";

import { taskSeed } from "../../../shared/testing/index.ts";
import { timelineOf } from "./project-timeline.ts";

const at = (day: string) => DateTime.makeUnsafe(`${day}T00:00:00Z`);

const task = (
  id: string,
  tag: string,
  from: string,
  to: string | null,
  startedAt: DateTime.Utc | null = null
): Task =>
  taskSeed({
    createdAt: at(from),
    dueAt: to === null ? null : at(to),
    id,
    startedAt,
    tag,
    title: id,
  });

it("places each kind of work across the whole plan, over a year end", () => {
  const { bars, undated } = timelineOf([
    task("3", "Finishing", "2027-01-02", "2027-01-10"),
    task("1", "Structure", "2026-12-21", "2026-12-26", at("2026-12-21")),
    task("2", "Structure", "2026-12-22", "2026-12-31"),
    task("4", "Finishing", "2026-12-21", null),
  ]);

  assert.strictEqual(undated, 1);
  assert.deepStrictEqual(
    Arr.map(bars, ({ offset, started, tag, total, width }) => ({
      offset,
      started,
      tag,
      total,
      width,
    })),
    [
      { offset: 0, started: true, tag: "Structure", total: 2, width: 50 },
      { offset: 60, started: false, tag: "Finishing", total: 1, width: 40 },
    ]
  );
});

it("keeps a task due before it was created visible and inside the row", () => {
  const { bars } = timelineOf([
    task("1", "Late", "2026-12-31", "2026-12-20"),
    task("2", "Structure", "2026-12-01", "2026-12-20"),
  ]);

  const late = bars.at(-1);

  assert.strictEqual(late?.tag, "Late");
  assert.strictEqual(late?.width, 3);
  assert.strictEqual(late?.offset, 97);
});

it("has no bars without due dates", () => {
  assert.deepStrictEqual(timelineOf([]), { bars: [], undated: 0 });
});
