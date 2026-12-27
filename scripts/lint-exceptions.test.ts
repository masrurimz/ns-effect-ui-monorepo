import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";
import { Glob } from "bun";

const root = fileURLToPath(new URL("../", import.meta.url));

const ownedFiles = new Glob("{apps,packages,scripts}/**/*.ts");

const skipped = /node_modules|\/platforms\/|\/dist\/|ui-nativescript/u;

const suppression =
  /\/[/*]\s*(?:oxlint-disable|eslint-disable|@effect-diagnostics|@ts-expect-error)\b[^\n]*/gu;

it("every rule exception states its reason after --", () => {
  const silent = [...ownedFiles.scanSync(root)]
    .filter((file) => !skipped.test(file))
    .flatMap((file) =>
      [...readFileSync(`${root}${file}`, "utf-8").matchAll(suppression)]
        .filter(([text]) => !/ -- \S/u.test(text))
        .map(([text]) => `${file}: ${text}`)
    );

  expect(silent).toEqual([]);
});
