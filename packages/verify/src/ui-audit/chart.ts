import * as Predicate from "effect/Predicate";
import type { Canvas } from "effect/ui/html";
import type { Page } from "playwright-core";

import {
  categoryLabelWidth,
  layoutChart,
} from "../../../shared-app/src/shared/ui/chart/chart-layout.ts";
import { chartPalette } from "../../../shared-app/src/shared/ui/chart/chart-palette.ts";
import { ChartSpec } from "../../../shared-app/src/shared/ui/chart/chart-spec.ts";
import type { ChartRow } from "../../../shared-app/src/shared/ui/chart/chart-spec.ts";
import { recordCheck } from "./shared.ts";

export const checkChartCards = async (
  page: Page,
  token: string
): Promise<void> => {
  const result = await page.evaluate(() => {
    const problems: string[] = [];
    const details: string[] = [];

    const canvases = [
      ...document.querySelectorAll<HTMLCanvasElement>("canvas[aria-label]"),
    ];

    for (const canvas of canvases) {
      const title = canvas.getAttribute("aria-label") ?? "";
      const figure = canvas.closest("figure");

      if (figure === null) {
        problems.push(`${title} has no figure`);
        continue;
      }

      let card: HTMLElement | null = null;
      let cards = 0;
      let ancestor = figure.parentElement;

      while (ancestor !== null) {
        if (Object.hasOwn(ancestor.dataset, "size")) {
          cards += 1;
          card = ancestor;
        }

        ancestor = ancestor.parentElement;
      }

      const scope: Element = card ?? figure;

      const visibleTitles = [...scope.querySelectorAll("*")].filter((el) => {
        if (
          (el.textContent ?? "").trim() !== title ||
          el.children.length > 0 ||
          el.tagName === "CANVAS" ||
          el.closest("table") !== null
        ) {
          return false;
        }

        const rect = el.getBoundingClientRect();

        return (
          rect.width > 10 &&
          rect.height > 2 &&
          getComputedStyle(el).visibility === "visible" &&
          el.checkVisibility()
        );
      });

      const hasTable = figure.querySelector("table") !== null;

      if (cards !== 1 || visibleTitles.length !== 1 || !hasTable) {
        problems.push(
          `${title} cards=${cards} titles=${visibleTitles.length} srTable=${String(hasTable)}`
        );
      }

      details.push(
        `${title} cards=${cards} titles=${visibleTitles.length} srTable=${String(hasTable)}`
      );
    }

    return { count: canvases.length, detail: details.join("; "), problems };
  });

  recordCheck(
    `chart-cards-${token}`,
    result.count > 0 && result.problems.length === 0,
    result.problems.length === 0
      ? `${result.count} charts: ${result.detail}`
      : `${result.problems.join("; ")} | ${result.detail}`
  );
};

const chartSpecFor = (title: string): ChartSpec => {
  if (title === "Stacked Bar") {
    return ChartSpec.Bar({ layout: "vertical", stacked: true });
  }

  if (title === "Grouped Bar") {
    return ChartSpec.Bar({ layout: "vertical", stacked: false });
  }

  if (title === "Line with Dots") {
    return ChartSpec.Line({ curve: "linear", dots: true });
  }

  return ChartSpec.Area({ curve: "linear", stacked: true });
};

export const checkChartLabels = async (
  page: Page,
  token: string
): Promise<void> => {
  const figures = await page.evaluate(() => {
    const titles = [
      "Grouped Bar",
      "Line with Dots",
      "Stacked Area",
      "Stacked Bar",
    ];

    const found: {
      height: number;
      rows: string[][];
      title: string;
      width: number;
    }[] = [];

    for (const title of titles) {
      const canvas = document.querySelector<HTMLCanvasElement>(
        `canvas[aria-label="${title}"]`
      );

      if (canvas === null) {
        continue;
      }

      const figure = canvas.closest("figure");

      if (figure === null) {
        continue;
      }

      const rows = [...figure.querySelectorAll("tbody tr")].map((tr) =>
        [...tr.querySelectorAll("th, td")].map((cell) =>
          (cell.textContent ?? "").trim()
        )
      );

      const rect = canvas.getBoundingClientRect();

      found.push({ height: rect.height, rows, title, width: rect.width });
    }

    return found;
  });

  const bad: string[] = [];
  let checked = 0;

  for (const figure of figures) {
    if (figure.rows.length === 0 || figure.width === 0) {
      continue;
    }

    const data: ChartRow[] = figure.rows.map((cells) => ({
      month: cells[0] ?? "",
      s0: Number(cells[1] ?? 0),
      s1: Number(cells[2] ?? 0),
    }));

    const layout = layoutChart({
      categoryKey: "month",
      config: {},
      data,
      height: figure.height,
      palette: chartPalette("light"),
      selectedIndex: null,
      series: ["s0", "s1"],
      spec: chartSpecFor(figure.title),
      width: figure.width,
    });

    const marks = layout.shapes.filter(
      (item): item is Canvas.Text =>
        Predicate.isTagged("Text")(item) &&
        "align" in item &&
        item.align === "center" &&
        item.y > figure.height - 30
    );

    if (marks.length === 0) {
      continue;
    }

    checked += 1;

    for (let index = 0; index < marks.length - 1; index += 1) {
      const a = marks[index];
      const b = marks[index + 1];

      if (a === undefined || b === undefined) {
        continue;
      }

      const overlap =
        a.x +
        categoryLabelWidth(a.content) / 2 -
        (b.x - categoryLabelWidth(b.content) / 2);

      if (overlap > 0.5) {
        bad.push(
          `${figure.title} "${a.content}" x "${b.content}" overlap ${Math.round(overlap)}px`
        );
      }
    }
  }

  recordCheck(
    `chart-labels-${token}`,
    bad.length === 0 && checked > 0,
    bad.length === 0
      ? `${checked} cartesian charts have non-overlapping category labels`
      : bad.join("; ")
  );
};
