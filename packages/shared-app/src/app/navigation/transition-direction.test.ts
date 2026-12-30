import { assert, describe, it } from "@effect/vitest";

import { spaces } from "./spaces.ts";
import { travelKind, travelType } from "./transition-direction.ts";

describe("travelKind", () => {
  it("slides forward to a later sibling and back to an earlier one", () => {
    assert.strictEqual(travelKind(spaces, "TasksAll", "TasksDone"), "next");
    assert.strictEqual(travelKind(spaces, "TasksDone", "TasksAll"), "prev");
    assert.strictEqual(travelKind(spaces, "Home", "Charts"), "next");
    assert.strictEqual(travelKind(spaces, "Charts", "Home"), "prev");
  });

  it("rises into a deeper level and falls back out of it", () => {
    assert.strictEqual(travelKind(spaces, "Home", "TasksToday"), "rise");
    assert.strictEqual(travelKind(spaces, "TasksToday", "Home"), "fall");
    assert.strictEqual(travelKind(spaces, "Home", "TasksAll"), "rise");
  });

  it("crosses between spaces and stays put on the same page", () => {
    assert.strictEqual(travelKind(spaces, "Home", "Account"), "cross");
    assert.strictEqual(travelKind(spaces, "TasksAll", "TasksAll"), "none");
    assert.strictEqual(travelType(spaces, "TasksAll", "TasksAll"), null);
    assert.strictEqual(
      travelType(spaces, "TasksAll", "TasksDone"),
      "page-next"
    );
  });
});
