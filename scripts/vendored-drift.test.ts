import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";

import {
  classify,
  describe,
  describeKit,
  describeWatched,
  kitChanges,
  needsReview,
  parseVendored,
  readVendored,
  watched,
} from "./vendored-drift.ts";

const root = fileURLToPath(new URL("../", import.meta.url));

it("reads the pinned source of every vendored package", () => {
  const sources = readVendored(root);

  expect(sources.map((source) => source.dir)).toContain(
    "packages/ui-nativescript"
  );

  for (const source of sources) {
    expect(source.repo).toMatch(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/u);
    expect(source.commit).toMatch(/^[0-9a-f]{40}$/u);
  }
});

it("refuses a vendoring note without a full commit", () => {
  expect(() =>
    parseVendored(
      "packages/x",
      "# Vendored: @scope/x\n\n- Source repo: https://github.com/o/r\n- Branch: main\n- Commit: abc1234\n"
    )
  ).toThrow("packages/x/VENDORED.md");
});

it("tells a moved branch, a deleted branch and a published package apart", () => {
  const source = parseVendored(
    "packages/x",
    `# Vendored: @scope/x\n\n- Source repo: https://github.com/o/r\n- Branch: feat/x\n- Commit: ${"a".repeat(40)}\n`
  );

  const tip = "b".repeat(40);

  expect(classify(source, source.commit, undefined)).toEqual({
    kind: "in-sync",
  });
  expect(describe(source, classify(source, tip, undefined))).toContain(
    `https://github.com/o/r/compare/${source.commit}...${tip}`
  );
  expect(classify(source, undefined, undefined)).toEqual({
    kind: "branch-gone",
  });
  expect(classify(source, source.commit, "1.0.0")).toEqual({
    kind: "published",
    version: "1.0.0",
  });
});

it("asks for a review on a new minor or a missing package, not on a patch", () => {
  const entry = {
    changes: "https://github.com/o/r/commits/main/x",
    notes: "docs/x.md",
    packageName: "@scope/x",
    reviewed: "4.2",
  };

  expect(needsReview(entry, "4.2.9")).toBe(false);
  expect(needsReview(entry, "4.3.0")).toBe(true);
  expect(needsReview(entry, "5.2.0")).toBe(true);
  expect(needsReview(entry, undefined)).toBe(true);
  expect(describeWatched(entry, "4.3.0")).toContain(entry.changes);
});

it("keeps the notes of every watched package in the repo", () => {
  for (const entry of watched) {
    expect(existsSync(path.join(root, entry.notes))).toBe(true);
  }
});

it("names every kit component that changed, appeared or went away upstream", () => {
  const changed = kitChanges(
    { button: "a", card: "a", toast: "a" },
    { button: "b", card: "a", sheet: "a" }
  );

  expect(changed).toEqual(["button", "sheet", "toast"]);
  expect(describeKit(changed)).toContain("button, sheet, toast");
});
