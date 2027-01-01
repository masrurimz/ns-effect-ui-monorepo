import * as Arr from "effect/Array";

import type { BlockPage, ExamplePage, KitPage, PartPage } from "./kit-page.ts";
import type { KitUsage } from "./kit-usage.ts";

export const kitHref = (page: KitPage): string =>
  `/kit/${page.level}/${page.id}`;

interface KitLinks {
  readonly blocks: readonly BlockPage[];
  readonly examples: readonly ExamplePage[];
  readonly parts: readonly PartPage[];
}

const emptyLinks: KitLinks = { blocks: [], examples: [], parts: [] };

const isBlockPage = (page: KitPage): page is BlockPage =>
  page.level === "blocks";

const isExamplePage = (page: KitPage): page is ExamplePage =>
  page.level === "examples";

const isPartPage = (page: KitPage): page is PartPage => page.level === "parts";

const uniqueInOrder = <Page extends KitPage>(
  pages: readonly Page[],
  keep: (page: Page) => boolean
): Page[] => Arr.filter(pages, keep);

export const linksFor = (
  page: KitPage,
  pages: readonly KitPage[],
  usage: KitUsage
): KitLinks => {
  if (page.level === "style") {
    return emptyLinks;
  }

  const blockPages = Arr.filter(pages, isBlockPage);
  const examplePages = Arr.filter(pages, isExamplePage);
  const partPages = Arr.filter(pages, isPartPage);

  if (isPartPage(page)) {
    const wantedFiles = new Set(page.files);

    const blocks = uniqueInOrder(blockPages, (block) =>
      Arr.some(block.exports, (name) =>
        Arr.some(usage.partsOfBlock[name] ?? [], (file) =>
          wantedFiles.has(file)
        )
      )
    );

    const examples = uniqueInOrder(examplePages, (example) =>
      Arr.some(example.files, (source) =>
        Arr.some(usage.partsOfFile[source] ?? [], (file) =>
          wantedFiles.has(file)
        )
      )
    );

    return { blocks, examples, parts: [] };
  }

  if (isBlockPage(page)) {
    const wantedExports = new Set(page.exports);

    const parts = uniqueInOrder(partPages, (part) =>
      Arr.some(part.files, (file) =>
        Arr.some(page.exports, (name) =>
          Arr.contains(usage.partsOfBlock[name] ?? [], file)
        )
      )
    );

    const examples = uniqueInOrder(examplePages, (example) =>
      Arr.some(example.files, (source) =>
        Arr.some(usage.blocksOfFile[source] ?? [], (name) =>
          wantedExports.has(name)
        )
      )
    );

    return { blocks: [], examples, parts };
  }

  const wantedBlocks = new Set<string>();
  const wantedParts = new Set<string>();

  for (const source of page.files) {
    for (const name of usage.blocksOfFile[source] ?? []) {
      wantedBlocks.add(name);
    }

    for (const file of usage.partsOfFile[source] ?? []) {
      wantedParts.add(file);
    }
  }

  const blocks = uniqueInOrder(blockPages, (block) =>
    Arr.some(block.exports, (name) => wantedBlocks.has(name))
  );

  const parts = uniqueInOrder(partPages, (part) =>
    Arr.some(part.files, (file) => wantedParts.has(file))
  );

  return { blocks, examples: [], parts };
};
