import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { lineCaps, modelFieldCaps } from "./line-caps.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const folder = mkdtempSync(path.join(tmpdir(), "line-caps-"));
const plugin = path.join(root, "scripts/oxlint-plugin-views.ts");

const config = {
  jsPlugins: [plugin],
  rules: {
    "max-lines": [
      "error",
      { max: 1, skipBlankLines: true, skipComments: true },
    ],
    "views/max-model-fields": ["error", 1],
  },
};

const configPath = path.join(folder, "oxlint.json");

writeFileSync(configPath, JSON.stringify(config));

const files = [
  ...new Set([...Object.keys(lineCaps), ...Object.keys(modelFieldCaps)]),
];

const result = spawnSync(
  path.join(root, "node_modules/.bin/oxlint"),
  ["--config", configPath, "--format", "json", ...files],
  { cwd: root, encoding: "utf-8" }
);

rmSync(folder, { force: true, recursive: true });

const DiagnosticsSchema = Schema.Struct({
  diagnostics: Schema.Array(
    Schema.Struct({
      code: Schema.optional(Schema.String),
      filename: Schema.optional(Schema.String),
      message: Schema.optional(Schema.String),
    })
  ),
});

const { diagnostics } = Schema.decodeUnknownSync(DiagnosticsSchema)(
  JSON.parse(result.stdout)
);

const countsOf = (code: string, numbers: RegExp) => {
  const counts: Record<string, number> = {};

  for (const entry of diagnostics) {
    const match =
      entry.code === code ? numbers.exec(entry.message ?? "") : null;

    if (match !== null && entry.filename !== undefined) {
      counts[entry.filename] = Number(match[1]);
    }
  }

  return counts;
};

const stale = (
  caps: Record<string, number>,
  counts: Record<string, number>,
  keep: (count: number | undefined, cap: number) => boolean
): string[] =>
  Object.entries(caps)
    .filter(([file, cap]) => keep(counts[file], cap))
    .map(([file]) => file);

const lineCounts = countsOf("eslint(max-lines)", /\((?<count>\d+)\)/u);

const modelCounts = countsOf(
  "views(max-model-fields)",
  /has (?<count>\d+) fields/u
);

it("ratchets line caps to the counts oxlint reports", () => {
  expect(stale(lineCaps, lineCounts, (count) => count === undefined)).toEqual(
    []
  );
  expect(stale(lineCaps, lineCounts, (count) => (count ?? 0) <= 500)).toEqual(
    []
  );
  expect(
    stale(lineCaps, lineCounts, (count, cap) => cap - (count ?? 0) > 25)
  ).toEqual([]);
});

it("ratchets model caps to the field counts oxlint reports", () => {
  expect(
    stale(modelFieldCaps, modelCounts, (count, cap) => count !== cap)
  ).toEqual([]);
});
