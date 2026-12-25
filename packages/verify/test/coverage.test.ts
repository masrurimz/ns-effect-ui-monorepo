import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "@effect/vitest";

import { coverage } from "../src/coverage.ts";

const pkg = fileURLToPath(new URL("../", import.meta.url));

const root = path.join(pkg, "../..");

const tracked = spawnSync("git", ["ls-files"], { cwd: root, encoding: "utf-8" })
  .stdout.split("\n")
  .filter((file) => file !== "");

const referencedFiles = (entry: (typeof coverage)[number]): string[] => {
  switch (entry.check.kind) {
    case "test":
    case "oracle": {
      return [...entry.check.files];
    }

    case "model": {
      const harness = `packages/verify/models/${entry.check.model.toLowerCase()}.tla.ts`;

      return [
        existsSync(path.join(root, harness))
          ? harness
          : `packages/verify/models/${entry.check.model}.tla`,
        ...entry.check.witness,
      ];
    }

    case "journey": {
      return [`packages/verify/journeys/${entry.id}.json`];
    }

    case "compiled": {
      return entry.check.journeys.map(
        (journey) => `packages/verify/journeys/${journey}.json`
      );
    }

    case "websweep": {
      return ["packages/verify/src/websweep.ts"];
    }

    default: {
      return [];
    }
  }
};

describe("coverage list", () => {
  it("uses each id once", () => {
    const ids = coverage.map((entry) => entry.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("names only files, models and journeys that exist", () => {
    const missing = coverage.flatMap((entry) =>
      referencedFiles(entry).filter(
        (file) => !existsSync(path.join(root, file))
      )
    );

    expect(missing).toEqual([]);
  });

  it("matches at least one tracked file with every covers glob", () => {
    const dead = coverage.flatMap((entry) =>
      entry.covers.filter(
        (glob) => !tracked.some((file) => path.matchesGlob(file, glob))
      )
    );

    expect(dead).toEqual([]);
  });

  it("lists every journey file and runs each journey after the ones it needs", () => {
    const journeyIds = coverage.flatMap((entry) =>
      entry.check.kind === "journey" ? [entry.id] : []
    );

    const files = readdirSync(path.join(pkg, "journeys")).map((file) =>
      path.basename(file, ".json")
    );

    expect(files.toSorted()).toEqual(journeyIds.toSorted());

    const outOfOrder = coverage.flatMap((entry, index) =>
      entry.check.kind === "journey"
        ? entry.check.needs.filter(
            (need) =>
              !coverage
                .slice(0, index)
                .some(
                  (earlier) =>
                    earlier.id === need && earlier.check.kind === "journey"
                )
          )
        : []
    );

    expect(outOfOrder).toEqual([]);
  });
});
