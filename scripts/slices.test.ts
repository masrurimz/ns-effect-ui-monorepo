import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";
import { Glob } from "bun";

const sourceRoot = fileURLToPath(
  new URL("../packages/shared-app/src/", import.meta.url)
);

const layers = ["shared", "features", "pages", "app"];

const slicedLayers = ["features", "pages"];

const sourceFiles = [
  ...new Glob("**/*").scanSync({ absolute: true, cwd: sourceRoot }),
].filter((filePath) => filePath.endsWith(".ts"));

const importPattern =
  /(?:import|export)[^"']*?from\s+["'](?<specifier>\.{1,2}\/[^"']+)["']/gu;

const relativeImports = (file: string): readonly string[] =>
  [...readFileSync(file, "utf-8").matchAll(importPattern)].flatMap((match) => {
    const specifier = match.groups?.["specifier"];

    return specifier === undefined
      ? []
      : [path.resolve(path.dirname(file), specifier)];
  });

interface Location {
  readonly layer: string;
  readonly rest: readonly string[];
  readonly slice: string;
}

const sliceDepth = (parts: readonly string[]): number => {
  const [layer, first] = parts;

  if (layer === undefined || first === undefined) {
    return 1;
  }

  if (!slicedLayers.includes(layer)) {
    return layer === "shared" ? 2 : 1;
  }

  return existsSync(path.join(sourceRoot, layer, first, "index.ts")) ? 2 : 3;
};

const locate = (filePath: string): Location => {
  const parts = path.relative(sourceRoot, filePath).split("/");
  const depth = sliceDepth(parts);

  return {
    layer: parts[0] ?? "",
    rest: parts.slice(depth),
    slice: parts.slice(0, depth).join("/"),
  };
};

const rank = (layer: string): number => layers.indexOf(layer);

const isPublicEntry = (rest: readonly string[]): boolean =>
  rest.length === 1 && rest[0] === "index.ts";

const violationFor = (file: string, target: string): string[] => {
  const from = locate(file);
  const to = locate(target);

  if (
    rank(from.layer) === -1 ||
    rank(to.layer) === -1 ||
    from.slice === to.slice
  ) {
    return [];
  }

  const label = `${path.relative(sourceRoot, file)} -> ${path.relative(sourceRoot, target)}`;

  if (rank(to.layer) > rank(from.layer)) {
    return [`upward import: ${label}`];
  }

  if (to.layer === from.layer && to.layer !== "shared") {
    return [`same-layer slice import: ${label}`];
  }

  if (to.layer === "pages" && from.layer !== "app") {
    return [`only app may import pages: ${label}`];
  }

  if (from.layer !== "shared" && !isPublicEntry(to.rest)) {
    return [`import bypasses the slice index.ts: ${label}`];
  }

  return [];
};

it("keeps shared-app imports flowing down through slice public APIs", () => {
  const violations = sourceFiles.flatMap((file) =>
    relativeImports(file).flatMap((target) => violationFor(file, target))
  );

  expect(violations).toEqual([]);
});

it("keeps shared-app top-level folders to the FSD layers", () => {
  const unknownFolders = readdirSync(sourceRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && rank(entry.name) === -1)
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
