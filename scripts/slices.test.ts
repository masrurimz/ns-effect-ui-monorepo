import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";

const sourceRoot = fileURLToPath(
  new URL("../packages/shared-app/src/", import.meta.url)
);

const layers = ["shared", "features", "pages", "app"];

const slicedLayers = ["features", "pages"];

const stylesFolder = "styles";

const rank = (layer: string): number => layers.indexOf(layer);

it("keeps shared-app top-level folders to the FSD layers and the CSS that shadcn writes", () => {
  const unknownFolders = readdirSync(sourceRoot, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name !== stylesFolder &&
        rank(entry.name) === -1
    )
    .map((entry) => entry.name);

  expect(unknownFolders).toEqual([]);
});

const groupProblems = (layer: string): string[] => {
  const layerPath = path.join(sourceRoot, layer);

  if (!existsSync(layerPath)) {
    return [];
  }

  return readdirSync(layerPath).flatMap((name) => {
    const entryPath = path.join(layerPath, name);

    if (!statSync(entryPath).isDirectory()) {
      return [`loose file in ${layer}: ${name}`];
    }

    if (existsSync(path.join(entryPath, "index.ts"))) {
      return [];
    }

    return readdirSync(entryPath).flatMap((child) => {
      const childPath = path.join(entryPath, child);

      return statSync(childPath).isDirectory() &&
        existsSync(path.join(childPath, "index.ts"))
        ? []
        : [`group ${layer}/${name} may hold only slices: ${child}`];
    });
  });
};

it("lets slice groups hold only slices", () => {
  expect(slicedLayers.flatMap(groupProblems)).toEqual([]);
});
