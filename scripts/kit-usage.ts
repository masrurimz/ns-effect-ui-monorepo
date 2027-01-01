import path from "node:path";

import type { KitUsage } from "../apps/web/src/kit/kit-usage.ts";

/** File text, keyed by its path under `packages/shared-app/src`. */
export type SourceRecord = Readonly<Record<string, string>>;

const kitRoot = "shared/ui/";
const blocksRoot = "shared/ui/blocks/";
const blocksBarrel = `${blocksRoot}index.ts`;
const aliases = { "#lib/": "shared/lib/", "#ui/": kitRoot } as const;

const importPattern =
  /(?:import|export)\s+(?<clause>type\s+\{[^}]*\}|\{[^}]*\}|\*(?:\s+as\s+\w+)?)\s+from\s+"(?<from>[^"]+)"/gu;

interface Link {
  readonly file: string;
  readonly names: readonly string[];
}

const resolve = (from: string, specifier: string): string | null => {
  for (const [alias, folder] of Object.entries(aliases)) {
    if (specifier.startsWith(alias)) {
      return `${folder}${specifier.slice(alias.length)}.ts`;
    }
  }

  return specifier.startsWith(".")
    ? path.posix.join(path.posix.dirname(from), specifier)
    : null;
};

const namesIn = (clause: string): string[] =>
  clause.startsWith("{")
    ? clause
        .slice(1, -1)
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry !== "" && !entry.startsWith("type "))
        .map((entry) => entry.split(" as ")[0] ?? entry)
    : [];

const linksOf = (file: string, text: string): Link[] =>
  [...text.matchAll(importPattern)].flatMap(({ groups }) => {
    const clause = groups?.clause ?? "";
    const target = resolve(file, groups?.from ?? "");

    return target === null || clause.startsWith("type")
      ? []
      : [{ file: target, names: namesIn(clause) }];
  });

const isKitFile = (file: string): boolean =>
  file.startsWith(kitRoot) && !file.startsWith(blocksRoot);

const stemOf = (file: string): string => path.posix.basename(file, ".ts");

const withoutTests = (files: SourceRecord): SourceRecord =>
  Object.fromEntries(
    Object.entries(files).filter(
      ([file]) =>
        !file.endsWith(".test.ts") && !file.startsWith("shared/testing/")
    )
  );

/** Every name the blocks barrel exports, with the file that declares it. */
export const blockFiles = (
  files: SourceRecord
): ReadonlyMap<string, string> => {
  const found = new Map<string, string>();

  const visit = (barrel: string): void => {
    for (const link of linksOf(barrel, files[barrel] ?? "")) {
      for (const name of link.names) {
        found.set(name, link.file);
      }

      if (link.names.length === 0) {
        visit(link.file);
      }
    }
  };

  visit(blocksBarrel);

  return found;
};

const sorted = (values: Iterable<string>): string[] =>
  [...new Set(values)].toSorted();

/** Which kit parts and blocks each block and each page file uses. */
export const computeKitUsage = (sources: SourceRecord): KitUsage => {
  const files = withoutTests(sources);
  const blocks = blockFiles(files);

  const targetsOf = (file: string): string[] =>
    linksOf(file, files[file] ?? "").flatMap((link) =>
      link.file === blocksBarrel
        ? link.names.flatMap((name) => blocks.get(name) ?? [])
        : [link.file]
    );

  const reachableFrom = (start: readonly string[]): ReadonlySet<string> => {
    const seen = new Set(start);

    for (const file of seen) {
      for (const target of targetsOf(file)) {
        seen.add(target);
      }
    }

    return seen;
  };

  const roots = Object.keys(files).filter((file) =>
    /^(?:app|features|pages)\//u.test(file)
  );

  const used = reachableFrom(roots);

  const perFile = (pick: (link: Link) => readonly string[]) =>
    Object.fromEntries(
      roots.map((file) => [
        file,
        sorted(linksOf(file, files[file] ?? "").flatMap(pick)),
      ])
    );

  return {
    blocksOfFile: perFile((link) =>
      link.file === blocksBarrel ? link.names : []
    ),
    partsOfBlock: Object.fromEntries(
      [...blocks].map(([name, file]) => [
        name,
        sorted(
          [...reachableFrom([file])].flatMap((target) =>
            isKitFile(target) ? [stemOf(target)] : []
          )
        ),
      ])
    ),
    partsOfFile: perFile((link) =>
      isKitFile(link.file) ? [stemOf(link.file)] : []
    ),
    unusedParts: sorted(
      Object.keys(files).flatMap((file) =>
        isKitFile(file) && !used.has(file) ? [stemOf(file)] : []
      )
    ),
  };
};
