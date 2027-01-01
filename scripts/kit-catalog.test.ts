import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "@effect/vitest";

import { kitPages } from "../apps/web/src/kit/catalog.ts";
import type { KitPage } from "../apps/web/src/kit/kit-page.ts";
import { sourceOf } from "../apps/web/src/kit/source-of.ts";
import { blockFiles, computeKitUsage } from "./kit-usage.ts";
import type { SourceRecord } from "./kit-usage.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const sharedRoot = `${repoRoot}packages/shared-app/src/`;
const kitRoot = fileURLToPath(new URL("../apps/web/src/kit/", import.meta.url));

const pageFileOf = (page: Pick<KitPage, "id" | "level">): string =>
  `${kitRoot}pages/${page.level}/${page.id}.ts`;

const readPageSource = (page: Pick<KitPage, "id" | "level">): string => {
  const file = pageFileOf(page);

  return existsSync(file) ? readFileSync(file, "utf-8") : "";
};

const readTree = (dir: string, rel: string) => {
  const found: Record<string, string> = {};

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const next = `${rel}${entry.name}`;
    const full = `${dir}/${entry.name}`;

    if (entry.isDirectory()) {
      Object.assign(found, readTree(full, `${next}/`));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      found[next] = readFileSync(full, "utf-8");
    }
  }

  return found;
};

const appFiles: SourceRecord = readTree(sharedRoot, "");
const usage = computeKitUsage(appFiles);

const blocks = blockFiles(appFiles);

const isComponent = (name: string, file: string): boolean =>
  new RegExp(
    `export const ${name} =(?:\\s*(?:<[^(]*>)?\\(\\s*h:|[^;(]*\\.pipe\\(\\s*Component\\.provide)`,
    "u"
  ).test(appFiles[file] ?? "");

const componentNames = [...blocks].flatMap(([name, file]) =>
  /^[A-Z]/u.test(name) && isComponent(name, file) ? [name] : []
);

const partPages = kitPages.filter(
  (page): page is Extract<KitPage, { readonly level: "parts" }> =>
    page.level === "parts"
);

const blockPages = kitPages.filter(
  (page): page is Extract<KitPage, { readonly level: "blocks" }> =>
    page.level === "blocks"
);

const examplePages = kitPages.filter(
  (page): page is Extract<KitPage, { readonly level: "examples" }> =>
    page.level === "examples"
);

it("keeps every page file at pages/<level>/<id>.ts and in the catalog", () => {
  const problems: string[] = [];

  for (const page of kitPages) {
    if (!existsSync(pageFileOf(page))) {
      problems.push(
        `${page.level}/${page.id} has no page file at pages/${page.level}/${page.id}.ts. Add the file, or remove the page from the catalog.`
      );
    }
  }

  const onDisk = readdirSync(`${kitRoot}pages`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((level) =>
      readdirSync(`${kitRoot}pages/${level.name}`, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
        .map((entry) => `${level.name}/${entry.name.slice(0, -".ts".length)}`)
    )
    .toSorted();

  const catalogued = new Set(
    kitPages.map((page) => `${page.level}/${page.id}`)
  );

  for (const key of onDisk) {
    if (!catalogued.has(key)) {
      problems.push(
        `pages/${key}.ts exists on disk but no page in the catalog lists ${key}. Add it to kitPages, or remove the file.`
      );
    }
  }

  expect(problems).toEqual([]);
});

it("gives every kit file the app uses a page that shows it", () => {
  const allStems = Object.keys(appFiles)
    .filter(
      (path) =>
        path.startsWith("shared/ui/") &&
        !path.startsWith("shared/ui/blocks/") &&
        path.endsWith(".ts") &&
        !path.endsWith(".d.ts")
    )
    .map((path) => path.slice("shared/ui/".length, -".ts".length));

  const usedStems = allStems.filter(
    (stem) => !usage.unusedParts.includes(stem)
  );

  const covered = new Set<string>(partPages.flatMap((page) => page.files));

  for (const page of blockPages) {
    for (const name of page.exports) {
      for (const file of usage.partsOfBlock[name] ?? []) {
        covered.add(file);
      }
    }
  }

  const missing = usedStems.filter((stem) => !covered.has(stem));

  expect(
    missing,
    `These kit files are used by the app but no page shows them. Add a part page (or show the block that uses them): ${missing.join(", ")}.`
  ).toEqual([]);
});

it("puts every exported block component in a block page", () => {
  const shown = new Set(blockPages.flatMap((page) => page.exports));
  const missing = componentNames.filter((name) => !shown.has(name));

  expect(
    missing,
    `These block exports belong to no block page: ${missing.join(", ")}. Add a block page that lists them in exports.`
  ).toEqual([]);
});

it("names only files and exports that exist", () => {
  const problems: string[] = [];

  for (const page of partPages) {
    for (const file of page.files) {
      if (!(`shared/ui/${file}.ts` in appFiles)) {
        problems.push(
          `${page.id} names shared/ui/${file}.ts, which does not exist.`
        );
      }
    }
  }

  for (const page of blockPages) {
    for (const name of page.exports) {
      if (!blocks.has(name)) {
        problems.push(
          `${page.id} names export ${name}, which is not exported from shared/ui/blocks/index.ts.`
        );
      }
    }
  }

  for (const page of examplePages) {
    for (const file of page.files) {
      if (!(file in appFiles)) {
        problems.push(
          `${page.id} names ${file}, which does not exist under packages/shared-app/src.`
        );
      }
    }
  }

  expect(problems).toEqual([]);
});

it("keeps level and id pairs unique", () => {
  const seen = new Set<string>();
  const duplicates: string[] = [];

  for (const page of kitPages) {
    const key = `${page.level}/${page.id}`;

    if (seen.has(key)) {
      duplicates.push(key);
    }

    seen.add(key);
  }

  expect(
    duplicates,
    `Two pages share a level and id: ${duplicates.join(", ")}.`
  ).toEqual([]);
});

it("gives every page specimens or steps", () => {
  const problems: string[] = [];

  for (const page of kitPages) {
    if (
      (page.level === "parts" || page.level === "blocks") &&
      page.specimens.length === 0
    ) {
      problems.push(`${page.id} has no specimens.`);
    }

    if (page.level === "examples" && page.steps.length === 0) {
      problems.push(`${page.id} has no steps.`);
    }
  }

  expect(problems).toEqual([]);
});

it("has a top-level const for every specimen in its source", () => {
  const problems: string[] = [];

  for (const page of kitPages) {
    if (page.level !== "parts" && page.level !== "blocks") {
      continue;
    }

    const source = readPageSource(page);

    for (const specimen of page.specimens) {
      if (sourceOf(source, specimen.name) === "") {
        problems.push(
          `${page.id} specimen ${specimen.name} has no top-level const in its source. Add "const ${specimen.name}" to the page file.`
        );
      }
    }
  }

  expect(problems).toEqual([]);
});

it("follows imports through the barrel and through other blocks", () => {
  const result = computeKitUsage({
    "app/main.ts": 'import { Confirm } from "../shared/ui/blocks/index.ts";',
    "pages/money/ui/invoice.ts":
      'import { Button } from "#ui/button";\nimport { Chart } from "../../../shared/ui/blocks/index.ts";',
    "pages/money/ui/invoice.test.ts":
      'import { Accordion } from "#ui/accordion";',
    "shared/ui/accordion.ts": "",
    "shared/ui/blocks/chart.ts": 'import { Confirm } from "./confirm.ts";',
    "shared/ui/blocks/confirm.ts": 'import { Dialog } from "#ui/dialog";',
    "shared/ui/blocks/index.ts":
      'export { Chart } from "./chart.ts";\nexport { Confirm } from "./confirm.ts";\nexport type { Tone } from "./tone.ts";',
    "shared/ui/button.ts": "",
    "shared/ui/dialog.ts": "",
  });

  expect(result).toEqual({
    blocksOfFile: {
      "app/main.ts": ["Confirm"],
      "pages/money/ui/invoice.ts": ["Chart"],
    },
    partsOfBlock: { Chart: ["dialog"], Confirm: ["dialog"] },
    partsOfFile: {
      "app/main.ts": [],
      "pages/money/ui/invoice.ts": ["button"],
    },
    unusedParts: ["accordion"],
  });
});
