import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";

import { coverName, frameSrc, PhoneFrame } from "./device-frame.ts";
import type { KitPage } from "./kit-page.ts";

export type ShelfLevel = "blocks" | "examples" | "parts";

export const shelfLevels: readonly ShelfLevel[] = [
  "examples",
  "blocks",
  "parts",
];

export const shelfLabels: Readonly<Record<ShelfLevel, string>> = {
  blocks: "Blocks",
  examples: "Examples",
  parts: "Parts",
};

export const shelfNotes: Readonly<Record<ShelfLevel, string>> = {
  blocks: "Ready to drop in",
  examples: "Whole flows",
  parts: "The basics",
};

export const pagesForLevel = (
  pages: readonly KitPage[],
  level: ShelfLevel
): KitPage[] => Arr.filter(pages, (page) => page.level === level);

/** The three pages each shelf shows, in shelf order. */
export const shelfPageIds: Readonly<Record<ShelfLevel, readonly string[]>> = {
  blocks: ["list-row", "date-picker", "chart"],
  examples: ["approve-invoice", "add-invoice", "nothing-yet"],
  parts: ["button", "badge", "switch"],
};

export const shelfPage = (
  pages: readonly KitPage[],
  level: ShelfLevel
): KitPage[] => {
  const wanted = shelfPageIds[level];

  const picked = Arr.flatMap(wanted, (id) =>
    Arr.filter(pages, (page) => page.id === id)
  );

  if (picked.length === wanted.length) {
    return picked;
  }

  return pagesForLevel(pages, level).slice(0, 3);
};

export const shelfCount = (
  pages: readonly KitPage[],
  level: ShelfLevel
): number => pagesForLevel(pages, level).length;

export const pageCountLabel = (page: KitPage): string => {
  if (page.level === "examples") {
    return page.steps.length === 1 ? "1 screen" : `${page.steps.length} steps`;
  }

  if (page.level === "blocks" || page.level === "parts") {
    return page.specimens.length === 1
      ? "1 kind"
      : `${page.specimens.length} kinds`;
  }

  return "Style";
};

/** A shelf card's picture: the example's first live step, or the page's `cover` drawn inert. */
export const CoverFrame = <Msg>(h: Html.H<Msg>, page: KitPage) => {
  if (page.level === "examples") {
    const [first] = page.steps;

    if (first === undefined) {
      return h.div
        .class(
          "flex h-40 min-w-0 items-center justify-center text-sm text-muted-foreground"
        )
        .children(page.title);
    }

    return h.div.class("px-2 pt-2").children(
      h.div.class("min-w-0 overflow-hidden rounded-lg").children(
        PhoneFrame(h, {
          cropHeight: 160,
          key: `shelf-${page.id}`,
          src: frameSrc.step(first),
          title: page.title,
        })
      )
    );
  }

  if (page.level === "blocks" || page.level === "parts") {
    return page.coverFramed === true
      ? PhoneFrame(h, {
          cropHeight: 160,
          key: `shelf-${page.level}-${page.id}`,
          screenHeight: 188,
          src: frameSrc.specimen(page.id, coverName),
          title: page.title,
        })
      : h.div
          .class(
            "flex h-40 min-w-0 items-center justify-center overflow-hidden px-4"
          )
          .children(page.cover(h));
  }

  return h.div
    .class(
      "flex h-40 min-w-0 items-center justify-center text-sm text-muted-foreground"
    )
    .children(page.title);
};
