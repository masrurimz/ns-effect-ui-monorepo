import { assert, describe, it } from "@effect/vitest";

import { cssMs } from "./task-home.ts";

describe("cssMs", () => {
  it("reads millisecond token values as numbers", () => {
    assert.strictEqual(cssMs("620ms"), 620);
    assert.strictEqual(cssMs("520ms"), 520);
    assert.strictEqual(cssMs("90ms"), 90);
    assert.strictEqual(cssMs(" 420ms "), 420);
  });

  it("reads a missing token as zero", () => {
    assert.strictEqual(cssMs(""), 0);
    assert.strictEqual(cssMs("   "), 0);
  });
});
