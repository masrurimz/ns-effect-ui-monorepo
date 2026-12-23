import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Exit, Schema } from "effect";
import * as Predicate from "effect/Predicate";
import type { Canvas } from "effect/ui/html";
import { chromium } from "playwright-core";
import type { Browser, BrowserContext, Locator, Page } from "playwright-core";

import {
  categoryLabelWidth,
  layoutChart,
} from "../../shared-app/src/shared/ui/chart/chart-layout.ts";
import { chartPalette } from "../../shared-app/src/shared/ui/chart/chart-palette.ts";
import { ChartSpec } from "../../shared-app/src/shared/ui/chart/chart-spec.ts";
import type { ChartRow } from "../../shared-app/src/shared/ui/chart/chart-spec.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const run = process.argv[2] ?? "ui-audit";

const stateFile = path.join(root, ".verify", run, "state.json");

const outputDir = path.join(root, "artifacts", "verify", "audit");

const email = "audit@example.com";

const password = "audit-password-123";

const longTitle =
  "Audit very long title task that should wrap gracefully across narrow viewports without pushing row actions off screen or causing horizontal overflow anywhere in the list row layout";

const doneTitle = "Audit seed high task";

const StateSchema = Schema.Struct({ webPort: Schema.Int });

interface WidthConfig {
  readonly coarse: boolean;
  readonly height: number;
  readonly token: string;
  readonly width: number;
}

interface ElementInfo {
  readonly bottom: number;
  readonly clientWidth: number;
  readonly height: number;
  readonly hitTestable: boolean;
  readonly inGrid: boolean;
  readonly interactive: boolean;
  readonly label: string;
  readonly left: number;
  readonly right: number;
  readonly scrollWidth: number;
  readonly selector: string;
  readonly tag: string;
  readonly text: string;
  readonly top: number;
  readonly width: number;
}

interface Hit {
  readonly height: number;
  readonly label: string;
  readonly left: number;
  readonly right: number;
  readonly selector: string;
  readonly tag: string;
  readonly text: string;
  readonly top: number;
  readonly width: number;
}

interface ShotRecord {
  readonly description: string;
  readonly file: string;
  readonly height: number;
  readonly state: string;
  readonly token: string;
  readonly width: number;
}

interface ShotFindings {
  readonly clippedText: Hit[];
  readonly consoleErrors: string[];
  readonly file: string;
  readonly horizontalScroll: boolean;
  readonly overlaps: { readonly a: string; readonly b: string }[];
  readonly rightEdgeCrossers: Hit[];
  readonly scrollWidth: number;
  readonly state: string;
  readonly tapTargetExemptions: Hit[];
  readonly tapTargetsUnder44: Hit[];
  readonly token: string;
  readonly viewportWidth: number;
  readonly width: number;
}

const widths: readonly WidthConfig[] = [
  { coarse: false, height: 700, token: "320", width: 320 },
  { coarse: false, height: 844, token: "390", width: 390 },
  { coarse: false, height: 1024, token: "768", width: 768 },
  { coarse: true, height: 768, token: "1024coarse", width: 1024 },
  { coarse: false, height: 900, token: "1440", width: 1440 },
];

const shotRecords: ShotRecord[] = [];

const shotFindings: ShotFindings[] = [];

const failures: string[] = [];

const defectChecks: {
  readonly detail: string;
  readonly name: string;
  readonly pass: boolean;
}[] = [];

const recordCheck = (name: string, pass: boolean, detail: string): void => {
  defectChecks.push({ detail, name, pass });

  if (!pass) {
    failures.push(`check ${name}: ${detail}`);
  }

  console.log(`${pass ? "PASS" : "FAIL"} ${name} ${detail}`);
};

const unreachable: readonly {
  readonly reason: string;
  readonly state: string;
}[] = [];

interface CaptureState {
  counter: number;
  errors: string[];
}

const capture: CaptureState = { counter: 0, errors: [] };

const toHit = (element: ElementInfo): Hit => ({
  height: Math.round(element.height),
  label: element.label,
  left: Math.round(element.left),
  right: Math.round(element.right),
  selector: element.selector,
  tag: element.tag,
  text: element.text,
  top: Math.round(element.top),
  width: Math.round(element.width),
});

const sweep = async (
  page: Page
): Promise<{
  elements: ElementInfo[];
  scrollWidth: number;
  viewportWidth: number;
}> =>
  await page.evaluate(() => {
    const controls = {
      a: true,
      button: true,
      input: true,
      select: true,
      summary: true,
      textarea: true,
    } satisfies Record<string, true>;

    const elements: ElementInfo[] = [];

    for (const element of document.querySelectorAll("*")) {
      const rect = element.getBoundingClientRect();

      if (rect.width === 0 || rect.height === 0 || !element.checkVisibility()) {
        continue;
      }

      const tag = element.tagName.toLowerCase();
      const role = element.getAttribute("role");

      const text = (element.textContent ?? "")
        .trim()
        .replaceAll(/\s+/gu, " ")
        .slice(0, 60);

      const id = element.getAttribute("id");
      const aria = element.getAttribute("aria-label");
      let selector = tag;

      if (id !== null && id !== "") {
        selector = `${tag}#${id}`;
      } else if (aria !== null && aria !== "") {
        selector = `${tag}[aria-label="${aria.replaceAll('"', '\\"')}"]`;
      } else {
        const classes = (element.getAttribute("class") ?? "")
          .split(/\s+/u)
          .filter((name) => name !== "")
          .slice(0, 2);

        if (classes.length > 0) {
          selector = `${tag}.${classes.join(".")}`;
        }
      }

      const centreX = rect.left + rect.width / 2;
      const centreY = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(centreX, centreY);

      const hitTestable =
        hit !== null &&
        (hit === element || element.contains(hit) || hit.contains(element));

      elements.push({
        bottom: rect.bottom,
        clientWidth: element.clientWidth,
        height: rect.height,
        hitTestable,
        inGrid: element.closest('[role="grid"]') !== null,
        interactive:
          Object.hasOwn(controls, tag) ||
          role === "button" ||
          role === "option",
        label:
          element.getAttribute("aria-label") ??
          element.getAttribute("id") ??
          text.slice(0, 48),
        left: rect.left,
        right: rect.right,
        scrollWidth: element.scrollWidth,
        selector,
        tag,
        text,
        top: rect.top,
        width: rect.width,
      });
    }

    return {
      elements,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    };
  });

const containsBox = (outer: ElementInfo, inner: ElementInfo): boolean =>
  outer.left <= inner.left + 0.5 &&
  outer.right >= inner.right - 0.5 &&
  outer.top <= inner.top + 0.5 &&
  outer.bottom >= inner.bottom - 0.5;

const analyse = (
  config: WidthConfig,
  state: string,
  file: string,
  metrics: {
    elements: ElementInfo[];
    scrollWidth: number;
    viewportWidth: number;
  },
  consoleErrors: string[]
): ShotFindings => {
  const rightEdgeCrossers = metrics.elements
    .filter(
      (element) =>
        element.right > metrics.viewportWidth + 0.5 || element.left < -0.5
    )
    .map(toHit);

  const clippedText = metrics.elements
    .filter(
      (element) =>
        element.text !== "" &&
        element.clientWidth > 0 &&
        element.scrollWidth > element.clientWidth + 1
    )
    .map(toHit);

  const under44 =
    config.width <= 430
      ? metrics.elements.filter(
          (element) =>
            element.interactive && (element.height < 44 || element.width < 44)
        )
      : [];

  const tapTargetsUnder44 = under44
    .filter((element) => !element.inGrid)
    .map(toHit);

  const tapTargetExemptions = under44
    .filter((element) => element.inGrid)
    .map(toHit);

  const interactives = metrics.elements.filter(
    (element) => element.interactive && element.hitTestable
  );

  const overlaps: { a: string; b: string }[] = [];

  for (let i = 0; i < interactives.length; i += 1) {
    for (let j = i + 1; j < interactives.length; j += 1) {
      const a = interactives[i];
      const b = interactives[j];

      if (a === undefined || b === undefined) {
        continue;
      }

      if (containsBox(a, b) || containsBox(b, a)) {
        continue;
      }

      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);

      if (overlapX > 1 && overlapY > 1) {
        overlaps.push({ a: a.selector, b: b.selector });
      }
    }
  }

  return {
    clippedText,
    consoleErrors,
    file,
    horizontalScroll: metrics.scrollWidth > metrics.viewportWidth,
    overlaps,
    rightEdgeCrossers,
    scrollWidth: metrics.scrollWidth,
    state,
    tapTargetExemptions,
    tapTargetsUnder44,
    token: config.token,
    viewportWidth: metrics.viewportWidth,
    width: config.width,
  };
};

const shot = async (
  page: Page,
  config: WidthConfig,
  state: string,
  description: string,
  fullPage: boolean
): Promise<void> => {
  await page.waitForTimeout(250);
  const metrics = await sweep(page);
  capture.counter += 1;
  const nn = String(capture.counter).padStart(2, "0");
  const file = `${config.token}-${nn}-${state}.png`;
  await page.screenshot({ fullPage, path: path.join(outputDir, file) });
  const drained = capture.errors;
  capture.errors = [];
  shotRecords.push({
    description,
    file,
    height: config.height,
    state,
    token: config.token,
    width: config.width,
  });
  shotFindings.push(analyse(config, state, file, metrics, drained));
  console.log(`shot ${file}`);
};

const checkTapTargets = async (
  page: Page,
  token: string,
  label: string,
  selectors: readonly string[]
): Promise<void> => {
  const failuresFound = await page.evaluate((sels) => {
    const bad: string[] = [];

    for (const sel of sels) {
      const el = document.querySelector(sel);

      if (el === null) {
        bad.push(`${sel} missing`);
        continue;
      }

      const r = el.getBoundingClientRect();

      if (r.height < 44 || r.width < 44) {
        bad.push(`${sel} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }

    return bad;
  }, selectors);

  recordCheck(
    `tap44-${label}-${token}`,
    failuresFound.length === 0,
    failuresFound.length === 0 ? "all at least 44px" : failuresFound.join(", ")
  );
};

const checkRowMeta = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const del = [...document.querySelectorAll("button")].find((b) =>
      (b.getAttribute("aria-label") ?? "").startsWith(
        "Delete Audit seed due task"
      )
    );

    if (del === undefined) {
      return { detail: "due row not found", pass: false };
    }

    const card = del.parentElement;

    const due = [...(card?.querySelectorAll("span") ?? [])].find((s) =>
      (s.textContent ?? "").trim().startsWith("Due ")
    );

    if (card === null || card === undefined || due === undefined) {
      return { detail: "due text not found", pass: false };
    }

    const c = card.getBoundingClientRect();
    const d = due.getBoundingClientRect();
    const x = del.getBoundingClientRect();

    const overlap =
      Math.min(d.right, x.right) - Math.max(d.left, x.left) > 0.5 &&
      Math.min(d.bottom, x.bottom) - Math.max(d.top, x.top) > 0.5;

    return {
      detail: `due right ${Math.round(d.right)} card right ${Math.round(c.right)} deleteOverlap=${String(overlap)}`,
      pass: d.right <= c.right + 0.5 && !overlap,
    };
  });

  recordCheck(`row-meta-inside-card-${token}`, result.pass, result.detail);
};

/* oxlint-disable eslint/complexity -- rendered-page audit branches on many independent row measurements in one DOM snapshot */
const checkFlushList = async (
  page: Page,
  token: string,
  probeScroll: boolean
): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const borderWidths = (el: Element): readonly number[] => {
      const style = getComputedStyle(el);

      return [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ].map((value) => Number(value.replace("px", "")));
    };

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const radiusValues = (el: Element): readonly string[] => {
      const style = getComputedStyle(el);

      return [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius,
      ];
    };

    const hasAllSideBorder = (el: Element): boolean =>
      borderWidths(el).every((width) => width > 0);

    const hasRadius = (el: Element): boolean =>
      radiusValues(el).some((value) => value !== "0px" && value !== "0");

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const luminance = (color: string): number => {
      const parts = color
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
      const channel = (value: number): number => {
        const scaled = value / 255;

        return scaled <= 0.03928
          ? scaled / 12.92
          : ((scaled + 0.055) / 1.055) ** 2.4;
      };

      return (
        0.2126 * channel(parts[0] ?? 0) +
        0.7152 * channel(parts[1] ?? 0) +
        0.0722 * channel(parts[2] ?? 0)
      );
    };

    const deletes = [
      ...document.querySelectorAll<HTMLButtonElement>("button"),
    ].filter((button) =>
      (button.getAttribute("aria-label") ?? "").startsWith("Delete ")
    );

    const rows: HTMLElement[] = [];

    for (const del of deletes) {
      const el = del.parentElement;

      if (el !== null && el.getBoundingClientRect().height > 0) {
        rows.push(el);
      }
    }

    rows.sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
    );

    const rowProblems: string[] = [];
    let cardBackground = "";
    let cardFound = false;

    for (const row of rows) {
      if (hasAllSideBorder(row)) {
        rowProblems.push(
          `row "${(row.textContent ?? "").trim().slice(0, 24)}" border=${borderWidths(row).join("/")}`
        );
      }

      let ancestor = row.parentElement;

      while (ancestor !== null && !Object.hasOwn(ancestor.dataset, "size")) {
        if (hasAllSideBorder(ancestor)) {
          rowProblems.push(
            `intermediate border on ${ancestor.tagName.toLowerCase()}`
          );
        }

        if (hasRadius(ancestor)) {
          rowProblems.push(
            `intermediate radius on ${ancestor.tagName.toLowerCase()} radius=${radiusValues(ancestor).join("/")}`
          );
        }

        ancestor = ancestor.parentElement;
      }

      if (ancestor !== null) {
        cardFound = true;
        cardBackground = getComputedStyle(ancestor).backgroundColor;
      }
    }

    const listCard = rows.at(0)?.closest<HTMLElement>("[data-size]");

    const separators = [
      ...(listCard?.querySelectorAll<HTMLElement>("[data-row-separator]") ??
        []),
    ]
      .filter((el) => {
        const rect = el.getBoundingClientRect();

        return rect.height > 0 && rect.width > 0;
      })
      .toSorted(
        (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
      );

    const hairlineProblems: string[] = [];
    const hairlineDetails: string[] = [];

    if (separators.length !== Math.max(0, rows.length - 1)) {
      hairlineProblems.push(
        `separators ${separators.length} for ${rows.length} rows`
      );
    }

    for (const [index, separator] of separators.entries()) {
      const rowBelow = rows[index + 1];
      const title = rowBelow?.querySelector("p");
      const rect = separator.getBoundingClientRect();
      const inner = separator.querySelector('[role="separator"]') ?? separator;
      const background = getComputedStyle(inner).backgroundColor;
      const line = luminance(background);
      const cardLine = luminance(cardBackground);

      const ratio =
        (Math.max(line, cardLine) + 0.05) / (Math.min(line, cardLine) + 0.05);

      hairlineDetails.push(
        `sep${index} '${background}' on '${cardBackground}' ratio ${ratio.toFixed(3)}`
      );

      if (rowBelow === undefined || title === undefined || title === null) {
        hairlineProblems.push(`sep${index} has no row below`);
        continue;
      }

      const titleRect = title.getBoundingClientRect();
      const inset = Math.abs(rect.left - titleRect.left);

      if (inset > 1) {
        hairlineProblems.push(
          `sep${index} left ${rect.left.toFixed(1)} title left ${titleRect.left.toFixed(1)}`
        );
      }

      if (ratio < 1.08) {
        hairlineProblems.push(`sep${index} contrast ratio ${ratio.toFixed(3)}`);
      }
    }

    return {
      cardFound,
      hairlineDetail: hairlineDetails.join("; "),
      hairlineProblems,
      heights: rows.map((row) =>
        Math.round(row.getBoundingClientRect().height)
      ),
      rowCount: rows.length,
      rowProblems,
    };
  });

  recordCheck(
    `flush-rows-${token}`,
    result.rowCount > 0 && result.cardFound && result.rowProblems.length === 0,
    result.rowProblems.length === 0
      ? `${result.rowCount} rows borderless inside one card, heights ${result.heights.join(",")}`
      : result.rowProblems.join("; ")
  );
  recordCheck(
    `flush-hairlines-${token}`,
    result.rowCount > 1 && result.hairlineProblems.length === 0,
    result.hairlineProblems.length === 0
      ? result.hairlineDetail
      : `${result.hairlineProblems.join("; ")} | ${result.hairlineDetail}`
  );

  if (probeScroll) {
    await page.evaluate(() => {
      const deletes = [
        ...document.querySelectorAll<HTMLButtonElement>("button"),
      ].filter((button) =>
        (button.getAttribute("aria-label") ?? "").startsWith("Delete ")
      );

      deletes.at(-1)?.parentElement?.scrollIntoView({ block: "end" });
    });
    await page.waitForTimeout(700);

    const probe = await page.evaluate(() => {
      const freshDeletes = [
        ...document.querySelectorAll<HTMLButtonElement>("button"),
      ].filter((button) =>
        (button.getAttribute("aria-label") ?? "").startsWith("Delete ")
      );

      const freshLast = freshDeletes.at(-1);
      const freshRow = freshLast?.parentElement;
      const rect = freshRow?.getBoundingClientRect();
      const delRect = freshLast?.getBoundingClientRect();

      const hit =
        delRect === undefined || freshLast === undefined
          ? null
          : document.elementFromPoint(
              delRect.left + delRect.width / 2,
              Math.min(delRect.top + delRect.height / 2, innerHeight - 1)
            );

      const hitOk =
        freshLast !== undefined &&
        hit !== null &&
        (hit === freshLast ||
          freshLast.contains(hit) ||
          hit.contains(freshLast));

      window.scrollTo(0, 0);

      return {
        detail: `last row height ${rect === undefined ? 0 : Math.round(rect.height)} deleteHit=${String(hitOk)} rows ${freshDeletes.length}`,
        pass:
          rect !== undefined && rect.height >= 40 && rect.width > 0 && hitOk,
      };
    });

    recordCheck(`virtual-scroll-end-${token}`, probe.pass, probe.detail);
  }
};

/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- rendered-page audit branches on many independent grouped-list measurements in one DOM snapshot */
const checkGroupedList = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const luminance = (color: string): number => {
      const parts = color
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
      const channel = (value: number): number => {
        const scaled = value / 255;

        return scaled <= 0.03928
          ? scaled / 12.92
          : ((scaled + 0.055) / 1.055) ** 2.4;
      };

      return (
        0.2126 * channel(parts[0] ?? 0) +
        0.7152 * channel(parts[1] ?? 0) +
        0.0722 * channel(parts[2] ?? 0)
      );
    };

    const deletes = [
      ...document.querySelectorAll<HTMLButtonElement>("button"),
    ].filter((button) =>
      (button.getAttribute("aria-label") ?? "").startsWith("Delete ")
    );

    const rows: HTMLElement[] = [];

    for (const del of deletes) {
      const el = del.parentElement;

      if (el !== null && el.getBoundingClientRect().height > 0) {
        rows.push(el);
      }
    }

    rows.sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
    );

    const firstRow = rows.at(0);

    const missing = {
      alignDetail: "no rows",
      alignPass: false,
      gapDetail: "no rows",
      gapPass: false,
      headerDetail: "no rows",
      headerPass: false,
      surfacesDetail: "no rows",
      surfacesPass: false,
    };

    if (firstRow === undefined) {
      return missing;
    }

    const card = firstRow.closest<HTMLElement>("[data-size]");

    if (card === null || card === undefined) {
      return { ...missing, headerDetail: "no list card" };
    }

    const cardStyle = getComputedStyle(card);
    const cardRect = card.getBoundingClientRect();
    const firstRect = firstRow.getBoundingClientRect();
    const problems: string[] = [];
    const details: string[] = [];

    const heading = [...document.querySelectorAll("h2")].find(
      (el) => (el.textContent ?? "").trim() === "Tasks"
    );

    const header = document.querySelector("[data-list-header]");

    if (heading === undefined || header === null) {
      problems.push("Tasks heading or list header missing");
    } else {
      if (card.contains(heading) || card.contains(header)) {
        problems.push("list header inside the card");
      }

      const headingRect = heading.getBoundingClientRect();

      if (headingRect.bottom > cardRect.top + 0.5) {
        problems.push("Tasks heading not above the card");
      }

      details.push(
        `heading left ${headingRect.left.toFixed(1)} top ${headingRect.top.toFixed(1)}`
      );

      const countSpan = heading.parentElement?.querySelector("span");
      const countText = (countSpan?.textContent ?? "").trim();
      const srShown = countSpan?.querySelector(".sr-only")?.textContent.trim();

      if (!/^\d+ shown$/u.test(countText)) {
        problems.push(`count text is '${countText}'`);
      }

      if (srShown !== "shown") {
        problems.push("count has no sr-only shown");
      }

      if (countSpan?.getAttribute("aria-label") !== null) {
        problems.push("count span carries an aria-label");
      }
    }

    let firstTextInsideRow = false;

    for (const el of card.querySelectorAll("*")) {
      if (firstRow.contains(el)) {
        firstTextInsideRow = true;
        break;
      }

      if (el.children.length === 0 && (el.textContent ?? "").trim() !== "") {
        break;
      }
    }

    if (!firstTextInsideRow) {
      problems.push("card text before the first row");
    }

    const headerSeps = [...card.querySelectorAll('[role="separator"]')].filter(
      (el) => el.getBoundingClientRect().bottom <= firstRect.top + 1
    );

    if (headerSeps.length > 0) {
      problems.push(`${headerSeps.length} header separator(s) in the card`);
    }

    const main = document.querySelector("main");
    const pageBg = main === null ? "" : getComputedStyle(main).backgroundColor;
    const cardBg = cardStyle.backgroundColor;

    const borderWidths = [
      cardStyle.borderTopWidth,
      cardStyle.borderRightWidth,
      cardStyle.borderBottomWidth,
      cardStyle.borderLeftWidth,
    ].map((value) => Number(value.replace("px", "")));

    const lumDiff = Math.abs(luminance(pageBg) - luminance(cardBg));

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const channelDiff = (a: string, b: string): number => {
      const pa = a
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      const pb = b
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      return Math.max(
        Math.abs((pa[0] ?? 0) - (pb[0] ?? 0)),
        Math.abs((pa[1] ?? 0) - (pb[1] ?? 0)),
        Math.abs((pa[2] ?? 0) - (pb[2] ?? 0))
      );
    };

    const step = channelDiff(pageBg, cardBg);

    const surfacesPass =
      pageBg !== cardBg &&
      step >= 8 &&
      borderWidths.every((width) => width === 0);

    const headerRect = header?.getBoundingClientRect();

    const gap =
      headerRect === undefined ? -1 : cardRect.top - headerRect.bottom;

    const circle = firstRow.querySelector("[data-done]");

    const align =
      heading === undefined || circle === null
        ? -1
        : Math.abs(
            circle.getBoundingClientRect().left -
              heading.getBoundingClientRect().left
          );

    return {
      alignDetail: `circle-title align ${align.toFixed(1)}`,
      alignPass: align >= 0 && align <= 1,
      gapDetail: `header to card gap ${gap.toFixed(1)}`,
      gapPass: gap >= 11 && gap <= 13,
      headerDetail:
        problems.length === 0
          ? details.join("; ")
          : `${problems.join("; ")} | ${details.join("; ")}`,
      headerPass: problems.length === 0,
      surfacesDetail: `page ${pageBg} card ${cardBg} lumDiff ${lumDiff.toFixed(3)} step ${step} borders ${borderWidths.join("/")}`,
      surfacesPass,
    };
  });

  recordCheck(
    `grouped-header-${token}`,
    result.headerPass,
    result.headerDetail
  );
  recordCheck(
    `grouped-surfaces-${token}`,
    result.surfacesPass,
    result.surfacesDetail
  );
  recordCheck(`grouped-gap-${token}`, result.gapPass, result.gapDetail);
  recordCheck(`title-circle-${token}`, result.alignPass, result.alignDetail);
};

const checkControlHeights = async (
  page: Page,
  token: string
): Promise<void> => {
  const result = await page.evaluate(() => {
    const track = document.querySelector("#task-filters");
    const fresh = document.querySelector("#new-task-btn");

    if (track === null || fresh === null) {
      return { detail: "track or new task missing", pass: false };
    }

    const t = track.getBoundingClientRect();
    const n = fresh.getBoundingClientRect();
    const diff = Math.abs(t.height - n.height);

    const rangePass =
      innerWidth >= 768
        ? t.height >= 32 && t.height <= 36 && n.height >= 32 && n.height <= 36
        : t.height >= 43 && t.height <= 45 && n.height >= 43 && n.height <= 45;

    return {
      detail: `track ${t.height.toFixed(1)} newtask ${n.height.toFixed(1)} diff ${diff.toFixed(1)} vw ${innerWidth}`,
      pass: diff <= 1 && rangePass,
    };
  });

  recordCheck(`control-heights-${token}`, result.pass, result.detail);
};

/* oxlint-enable eslint/complexity */

const checkSegmentedRaised = async (
  page: Page,
  token: string
): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const luminance = (color: string): number => {
      const parts = color
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
      const channel = (value: number): number => {
        const scaled = value / 255;

        return scaled <= 0.03928
          ? scaled / 12.92
          : ((scaled + 0.055) / 1.055) ** 2.4;
      };

      return (
        0.2126 * channel(parts[0] ?? 0) +
        0.7152 * channel(parts[1] ?? 0) +
        0.0722 * channel(parts[2] ?? 0)
      );
    };

    const track = document.querySelector("#task-filters");

    const selected = document.querySelector(
      '#task-filters [data-active="true"]'
    );

    if (track === null || selected === null) {
      return { detail: "track or selected segment missing", pass: false };
    }

    const surface = selected.querySelector("span") ?? selected;
    const trackBg = getComputedStyle(track).backgroundColor;
    const selectedBg = getComputedStyle(surface).backgroundColor;
    const ratio = (luminance(selectedBg) + 0.05) / (luminance(trackBg) + 0.05);

    return {
      detail: `selected ${selectedBg} track ${trackBg} contrast ${ratio.toFixed(2)}`,
      pass:
        selectedBg !== "rgba(0, 0, 0, 0)" &&
        selectedBg !== "transparent" &&
        ratio >= 1.2,
    };
  });

  recordCheck(`segmented-raised-${token}`, result.pass, result.detail);
};

/* oxlint-disable eslint/complexity -- rendered-page audit branches on many independent inset measurements in one DOM snapshot */
const checkContentInset = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const heading = [...document.querySelectorAll("h2")].find(
      (el) => (el.textContent ?? "").trim() === "Tasks"
    );

    const row = document.querySelector<HTMLElement>("[data-task-row]");
    const listCard = row?.closest<HTMLElement>("[data-size]");
    const circle = row?.querySelector("[data-done]");

    const chartCard = document
      .querySelector('canvas[aria-label="Tasks by Priority"]')
      ?.closest<HTMLElement>("figure")
      ?.closest<HTMLElement>("[data-size]");

    const chartTitle = [...(chartCard?.querySelectorAll("h2") ?? [])].find(
      (el) => (el.textContent ?? "").trim() === "Tasks by Priority"
    );

    const settingsHeading = [...document.querySelectorAll("h2")].find(
      (el) => (el.textContent ?? "").trim() === "Settings"
    );

    const switchBtn = document.querySelector("#switch-haptics");
    const settingsCard = switchBtn?.closest<HTMLElement>("[data-size]");

    const settingsText = [...(settingsCard?.querySelectorAll("p") ?? [])].find(
      (el) => (el.textContent ?? "").trim() === "Native Haptics Layer"
    );

    const deleteSvg = row?.querySelector('button[aria-label^="Delete "] svg');
    const trackEl = switchBtn?.querySelector(":scope > div");

    if (
      heading === undefined ||
      listCard === undefined ||
      listCard === null ||
      circle === null ||
      circle === undefined ||
      chartCard === undefined ||
      chartCard === null ||
      chartTitle === undefined ||
      settingsHeading === undefined ||
      settingsCard === undefined ||
      settingsCard === null ||
      settingsText === undefined ||
      deleteSvg === null ||
      deleteSvg === undefined ||
      trackEl === null ||
      trackEl === undefined
    ) {
      return { detail: "inset element missing", pass: false };
    }

    const offsets = [
      heading.getBoundingClientRect().left -
        listCard.getBoundingClientRect().left,
      circle.getBoundingClientRect().left -
        listCard.getBoundingClientRect().left,
      chartTitle.getBoundingClientRect().left -
        chartCard.getBoundingClientRect().left,
      settingsHeading.getBoundingClientRect().left -
        settingsCard.getBoundingClientRect().left,
      settingsText.getBoundingClientRect().left -
        settingsCard.getBoundingClientRect().left,
    ];

    const trailing = [
      listCard.getBoundingClientRect().right -
        deleteSvg.getBoundingClientRect().right,
      settingsCard.getBoundingClientRect().right -
        trackEl.getBoundingClientRect().right,
    ];

    const all = [...offsets, ...trailing];

    return {
      detail: `insets ${offsets.map((value) => value.toFixed(1)).join(",")} trailing ${trailing.map((value) => value.toFixed(1)).join(",")}`,
      pass: all.every((value) => Math.abs(value - 20) <= 0.5),
    };
  });

  recordCheck(`content-inset-${token}`, result.pass, result.detail);
};

/* oxlint-enable eslint/complexity */

const checkSectionGaps = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const chartCard = document
      .querySelector('canvas[aria-label="Tasks by Priority"]')
      ?.closest<HTMLElement>("figure")
      ?.closest<HTMLElement>("[data-size]")
      ?.getBoundingClientRect();

    const row = document.querySelector("[data-task-row]");

    const listCard = row
      ?.closest<HTMLElement>("[data-size]")
      ?.getBoundingClientRect();

    const settingsHeading = [...document.querySelectorAll("h2")].find(
      (el) => (el.textContent ?? "").trim() === "Settings"
    );

    if (
      chartCard === undefined ||
      listCard === undefined ||
      settingsHeading === undefined
    ) {
      return { detail: "section element missing", pass: false };
    }

    const gap =
      innerWidth < 768
        ? chartCard.top - listCard.bottom
        : settingsHeading.getBoundingClientRect().top - chartCard.bottom;

    return {
      detail: `gap ${gap.toFixed(1)} vw ${innerWidth}`,
      pass: gap >= 31 && gap <= 33,
    };
  });

  recordCheck(`section-gap-${token}`, result.pass, result.detail);
};

const checkDanglingDots = async (page: Page, token: string): Promise<void> => {
  await page
    .getByText("Audit seed due task", { exact: true })
    .first()
    .scrollIntoViewIfNeeded()
    .catch(() => null);
  await page.waitForTimeout(400);

  const result = await page.evaluate(() => {
    const rows = [...document.querySelectorAll<HTMLElement>("[data-task-row]")];

    const targets = rows.filter(
      (row) =>
        (row.textContent ?? "").includes("Audit seed due task") ||
        (row.textContent ?? "").includes("Audit created at")
    );

    const problems: string[] = [];
    let visibleDots = 0;

    for (const row of targets) {
      const rowText = (row.textContent ?? "").trim().slice(0, 32);

      const dots = [...row.querySelectorAll("span")].filter(
        (el) =>
          el.children.length === 0 && (el.textContent ?? "").trim() === "·"
      );

      const leaves = [...row.querySelectorAll("*")].flatMap((el) => {
        const text = [...el.childNodes]
          .flatMap((node) =>
            node.nodeType === 3 ? [node.nodeValue ?? ""] : []
          )
          .join("")
          .trim();

        const rect = el.getBoundingClientRect();

        return text !== "" &&
          text !== "·" &&
          el.closest(".sr-only") === null &&
          rect.width > 0 &&
          rect.height > 0
          ? [rect]
          : [];
      });

      for (const dot of dots) {
        const rect = dot.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) {
          continue;
        }

        const hit = document.elementFromPoint(cx, cy);
        const visible = hit === dot || (hit !== null && dot.contains(hit));

        if (!visible) {
          continue;
        }

        visibleDots += 1;

        const sameLine = (leaf: DOMRect): boolean =>
          Math.min(leaf.bottom, rect.bottom) - Math.max(leaf.top, rect.top) > 0;

        const before = leaves.some(
          (leaf) => sameLine(leaf) && leaf.right <= rect.left + 1
        );

        const after = leaves.some(
          (leaf) => sameLine(leaf) && leaf.left >= rect.right - 1
        );

        if (!before || !after) {
          problems.push(
            `dot at ${rect.left.toFixed(0)},${rect.top.toFixed(0)} before=${String(before)} after=${String(after)} in '${rowText}'`
          );
        }
      }
    }

    return {
      detail: `rows ${targets.length} visible dots ${visibleDots}${problems.length === 0 ? "" : ` | ${problems.join("; ")}`}`,
      pass: targets.length > 0 && visibleDots > 0 && problems.length === 0,
    };
  });

  recordCheck(`dangling-dots-${token}`, result.pass, result.detail);
};

/* oxlint-disable eslint/complexity -- rendered-page audit branches on many independent supporting-line measurements in one DOM snapshot */
const checkRowSupporting = async (page: Page, token: string): Promise<void> => {
  await page
    .getByText("Audit seed due task", { exact: true })
    .first()
    .scrollIntoViewIfNeeded()
    .catch(() => null);
  await page.waitForTimeout(400);

  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const directText = (el: Element): string =>
      [...el.childNodes]
        .flatMap((node) => (node.nodeType === 3 ? [node.nodeValue ?? ""] : []))
        .join("");

    const rows = [...document.querySelectorAll<HTMLElement>("[data-task-row]")];

    const dueRow = rows.find((row) =>
      (row.textContent ?? "").includes("Audit seed due task")
    );

    if (dueRow === undefined) {
      return {
        detail: "due row not found",
        dueDetail: "due row not found",
        duePass: false,
        pass: false,
      };
    }

    const problems: string[] = [];
    const dueProblems: string[] = [];
    const details: string[] = [];

    const dueCount = [...dueRow.querySelectorAll("*")].filter((el) =>
      /Jan 15/u.test(directText(el))
    ).length;

    if (dueCount !== 1) {
      dueProblems.push(`due text rendered ${dueCount} times`);
    }

    const srText = [...dueRow.querySelectorAll(".sr-only")]
      .map((el) => el.textContent ?? "")
      .join(" ");

    if (!srText.includes("Due")) {
      dueProblems.push("no sr-only Due for assistive tech");
    }

    const visibleLeaves = [...dueRow.querySelectorAll("*")].filter(
      (el) =>
        el.children.length === 0 &&
        el.closest(".sr-only") === null &&
        (el.textContent ?? "").trim() !== ""
    );

    const visibleText = visibleLeaves
      .map((el) => (el.textContent ?? "").trim())
      .join(" ");

    if (/\bDue\b/u.test(visibleText)) {
      dueProblems.push("visible Due word still shown");
    }

    const priorityEl = visibleLeaves.find((el) =>
      /^(?:High|Normal|Low)$/u.test((el.textContent ?? "").trim())
    );

    if (priorityEl === undefined) {
      problems.push("no plain priority text");
    } else {
      const style = getComputedStyle(priorityEl);
      const bg = style.backgroundColor;

      const borders = [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ].map((value) => Number(value.replace("px", "")));

      if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
        problems.push(`priority has pill background ${bg}`);
      }

      if (borders.some((width) => width > 0)) {
        problems.push(`priority has pill border ${borders.join("/")}`);
      }
    }

    const title = dueRow.querySelector("p");

    const dueEl = [...dueRow.querySelectorAll("*")].find((el) =>
      /Jan 15/u.test(directText(el))
    );

    const coarse = matchMedia("(pointer: coarse)").matches;
    const inline = innerWidth < 768 || coarse;

    if (title === null || dueEl === undefined) {
      dueProblems.push("title or due text missing");
    } else {
      const t = title.getBoundingClientRect();
      const d = dueEl.getBoundingClientRect();

      if (inline) {
        const shortRow = rows.find((row) =>
          (row.textContent ?? "").includes("Audit seed normal task")
        );

        const shortContainer =
          shortRow?.querySelector("p")?.parentElement?.children[1];

        const containerHeight =
          shortContainer?.getBoundingClientRect().height ?? -1;

        details.push(
          `short supporting height ${containerHeight.toFixed(1)} due top ${d.top.toFixed(1)} title bottom ${t.bottom.toFixed(1)}`
        );

        if (containerHeight < 0 || containerHeight > 20) {
          problems.push(
            `short supporting line wraps height ${containerHeight.toFixed(1)}`
          );
        }

        if (d.top < t.bottom - 1) {
          dueProblems.push("due text not below the headline on a phone width");
        }
      } else {
        const del = dueRow.querySelector('button[aria-label^="Delete "]');
        const delRect = del?.getBoundingClientRect();
        const rowRect = dueRow.getBoundingClientRect();

        details.push(
          `due right ${d.right.toFixed(1)} delete left ${delRect?.left.toFixed(1)} row right ${rowRect.right.toFixed(1)}`
        );

        if (delRect === undefined) {
          dueProblems.push("delete missing");
        } else {
          const centreDelta = Math.abs(
            d.top + d.height / 2 - (t.top + t.height / 2)
          );

          if (d.right > delRect.left - 2) {
            dueProblems.push("due text not before delete");
          }

          if (centreDelta > 10) {
            dueProblems.push(
              `due not on the headline line delta ${centreDelta.toFixed(1)}`
            );
          }
        }

        if (d.right > rowRect.right + 0.5) {
          dueProblems.push("due text outside the card");
        }
      }
    }

    return {
      detail:
        problems.length === 0
          ? `visible: ${visibleText} | ${details.join("; ")}`
          : `${problems.join("; ")} | ${details.join("; ")}`,
      dueDetail:
        dueProblems.length === 0
          ? `due once, sr-only Due, at ${inline ? "supporting line" : "trailing"}`
          : dueProblems.join("; "),
      duePass: dueProblems.length === 0,
      pass: problems.length === 0,
    };
  });

  recordCheck(`row-supporting-${token}`, result.pass, result.detail);
  recordCheck(`row-due-${token}`, result.duePass, result.dueDetail);
};

/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- rendered-page audit branches on heading, hairline and switch measurements in one DOM snapshot */
const checkSettings = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const heading = [...document.querySelectorAll("h2")].find(
      (el) => (el.textContent ?? "").trim() === "Settings"
    );

    const switchBtn = document.querySelector("#switch-haptics");
    const card = switchBtn?.closest<HTMLElement>("[data-size]");

    if (
      heading === undefined ||
      switchBtn === null ||
      card === undefined ||
      card === null
    ) {
      return {
        detail: "settings heading, switch or card missing",
        groupedPass: false,
        switchDetail: "settings heading, switch or card missing",
        switchPass: false,
      };
    }

    const problems: string[] = [];

    if (card.contains(heading)) {
      problems.push("Settings heading inside its card");
    }

    const sep = card.querySelector<HTMLElement>("[data-row-separator]");

    const textEl = [...card.querySelectorAll("p")].find(
      (el) => (el.textContent ?? "").trim() === "Native Haptics Layer"
    );

    const marginLeft =
      sep === null
        ? -1
        : Number(sep.style.marginLeft.replace("px", "") || "-1");

    const inset =
      textEl === undefined
        ? -1
        : Math.abs(
            card.getBoundingClientRect().left +
              marginLeft -
              textEl.getBoundingClientRect().left
          );

    if (inset < 0 || inset > 1) {
      problems.push(`settings hairline inset ${inset.toFixed(1)}`);
    }

    const track = switchBtn
      .querySelector<HTMLElement>(":scope > div")
      ?.getBoundingClientRect();

    const tap = switchBtn.getBoundingClientRect();

    const switchPass =
      track !== undefined &&
      track.width >= 41 &&
      track.width <= 43 &&
      track.height >= 23 &&
      track.height <= 25 &&
      (innerWidth >= 768 || tap.height >= 44);

    return {
      detail:
        problems.length === 0
          ? `heading outside card, hairline inset ${inset.toFixed(1)} margin ${marginLeft}`
          : problems.join("; "),
      groupedPass: problems.length === 0,
      switchDetail: `track ${track?.width.toFixed(1)}x${track?.height.toFixed(1)} tap height ${tap.height.toFixed(1)} vw ${innerWidth}`,
      switchPass,
    };
  });

  recordCheck(`settings-grouped-${token}`, result.groupedPass, result.detail);
  recordCheck(`switch-track-${token}`, result.switchPass, result.switchDetail);
};

/* oxlint-enable eslint/complexity */

const checkMutedContrast = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const luminance = (color: string): number => {
      const parts = color
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
      const channel = (value: number): number => {
        const scaled = value / 255;

        return scaled <= 0.03928
          ? scaled / 12.92
          : ((scaled + 0.055) / 1.055) ** 2.4;
      };

      return (
        0.2126 * channel(parts[0] ?? 0) +
        0.7152 * channel(parts[1] ?? 0) +
        0.0722 * channel(parts[2] ?? 0)
      );
    };

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const ratio = (fg: string, bg: string): number => {
      const hi = Math.max(luminance(fg), luminance(bg));
      const lo = Math.min(luminance(fg), luminance(bg));

      return (hi + 0.05) / (lo + 0.05);
    };

    const target = [...document.querySelectorAll("*")].find(
      (el) =>
        el.children.length === 0 &&
        (el.getAttribute("class") ?? "").includes("text-muted-foreground") &&
        el.checkVisibility()
    );

    if (target === undefined) {
      return { detail: "no muted text element", pass: false };
    }

    const fg = getComputedStyle(target).color;
    const main = document.querySelector("main");
    const pageBg = main === null ? "" : getComputedStyle(main).backgroundColor;
    const row = document.querySelector("[data-task-row]");
    const card = row?.closest("[data-size]");

    const cardBg =
      card === undefined || card === null
        ? ""
        : getComputedStyle(card).backgroundColor;

    const onPage = ratio(fg, pageBg);
    const onCard = ratio(fg, cardBg);

    return {
      detail: `fg ${fg} on page ${pageBg} ${onPage.toFixed(2)} on card ${cardBg} ${onCard.toFixed(2)} via '${(target.textContent ?? "").trim().slice(0, 24)}'`,
      pass: onPage >= 4.5 && onCard >= 4.5,
    };
  });

  recordCheck(`muted-contrast-${token}`, result.pass, result.detail);
};

const checkStatColumnEdges = async (
  page: Page,
  token: string
): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live in module scope
    const cardRect = (id: string): DOMRect | undefined =>
      document
        .querySelector(`#${id}`)
        ?.closest<HTMLElement>("[data-size]")
        ?.getBoundingClientRect();

    const total = cardRect("stat-total");
    const rate = cardRect("stat-rate");
    const row = document.querySelector("[data-task-row]");

    const listCard = row
      ?.closest<HTMLElement>("[data-size]")
      ?.getBoundingClientRect();

    const chart = document
      .querySelector('canvas[aria-label="Tasks by Priority"]')
      ?.closest<HTMLElement>("figure")
      ?.closest<HTMLElement>("[data-size]")
      ?.getBoundingClientRect();

    if (
      total === undefined ||
      rate === undefined ||
      listCard === undefined ||
      chart === undefined
    ) {
      return { detail: "stat or column card missing", pass: false };
    }

    const diffs = [
      Math.abs(total.left - listCard.left),
      Math.abs(rate.left - chart.left),
      Math.abs(rate.right - chart.right),
    ];

    const worst = Math.max(...diffs);

    return {
      detail: `left ${diffs[0]?.toFixed(2)} colLeft ${diffs[1]?.toFixed(2)} right ${diffs[2]?.toFixed(2)}`,
      pass: worst <= 0.5,
    };
  });

  recordCheck(`stat-column-edges-${token}`, result.pass, result.detail);
};

const checkHoverInset = async (page: Page, token: string): Promise<void> => {
  const before = await page.evaluate(() => {
    const row = document.querySelector("[data-task-row]");

    return row?.querySelector("p")?.getBoundingClientRect().left ?? -1;
  });

  await page.locator("[data-task-row]").first().hover();
  await page.waitForTimeout(300);

  const result = await page.evaluate((beforeLeft) => {
    const row = document.querySelector<HTMLElement>("[data-task-row]");
    const card = row?.closest<HTMLElement>("[data-size]");

    if (
      row === undefined ||
      row === null ||
      card === undefined ||
      card === null
    ) {
      return { detail: "row or card missing", pass: false };
    }

    const rect = row.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const style = getComputedStyle(row);
    const radius = Number(style.borderTopLeftRadius.replace("px", ""));
    const leftGap = rect.left - cardRect.left;
    const rightGap = cardRect.right - rect.right;

    const titleLeft =
      row.querySelector("p")?.getBoundingClientRect().left ?? -1;

    const shift = Math.abs(titleLeft - beforeLeft);

    return {
      detail: `bg ${style.backgroundColor} gaps ${leftGap.toFixed(1)}/${rightGap.toFixed(1)} radius ${radius} shift ${shift.toFixed(1)}`,
      pass:
        style.backgroundColor !== "rgba(0, 0, 0, 0)" &&
        leftGap >= 5 &&
        leftGap <= 7 &&
        rightGap >= 5 &&
        rightGap <= 7 &&
        radius >= 6 &&
        radius <= 10 &&
        shift <= 0.5,
    };
  }, before);

  recordCheck(`hover-inset-${token}`, result.pass, result.detail);
};

const checkStatType = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const problems: string[] = [];
    const details: string[] = [];

    for (const id of ["stat-total", "stat-done", "stat-rate"]) {
      const value = document.querySelector(`#${id}`);

      if (value === null) {
        problems.push(`${id} missing`);
        continue;
      }

      if (/^H[1-6]$/u.test(value.tagName)) {
        problems.push(`${id} is a heading (${value.tagName.toLowerCase()})`);
      }

      const valueSize = Number(
        getComputedStyle(value).fontSize.replace("px", "")
      );

      if (valueSize < 24) {
        problems.push(`${id} font-size ${valueSize}px`);
      }

      const card =
        value.closest<HTMLElement>("[data-size]") ??
        value.parentElement?.parentElement ??
        value.parentElement;

      const leaves =
        card === null || card === undefined
          ? []
          : [...card.querySelectorAll("*")].filter(
              (el) =>
                el.children.length === 0 && (el.textContent ?? "").trim() !== ""
            );

      const context = leaves.find((el) =>
        /open$|^of \d+|complete$/u.test((el.textContent ?? "").trim())
      );

      if (context === undefined) {
        problems.push(`${id} has no context line`);
        continue;
      }

      const contextStyle = getComputedStyle(context);

      const lineHeight =
        Number(contextStyle.lineHeight.replace("px", "")) ||
        Number(contextStyle.fontSize.replace("px", "")) * 1.2;

      const contextHeight = context.getBoundingClientRect().height;

      if (contextHeight > lineHeight * 1.5) {
        problems.push(
          `${id} context wraps height ${Math.round(contextHeight)} line ${Math.round(lineHeight)}`
        );
      }

      const contextText = context.firstChild;

      const original = contextText?.nodeValue ?? "";

      if (contextText !== null) {
        contextText.nodeValue = original.replace(/\d+/u, "127");
      }

      const longHeight = context.getBoundingClientRect().height;

      const longOverflow = context.scrollWidth - context.clientWidth;

      if (contextText !== null) {
        contextText.nodeValue = original;
      }

      if (longHeight > lineHeight * 1.5 || longOverflow > 1) {
        problems.push(
          `${id} context does not fit 127 tasks: height ${Math.round(longHeight)} overflow ${longOverflow}`
        );
      }

      details.push(
        `${id} font ${valueSize}px ctxHeight ${Math.round(contextHeight)}/${Math.round(lineHeight)}`
      );
    }

    return { detail: details.join("; "), problems };
  });

  recordCheck(
    `stat-type-${token}`,
    result.problems.length === 0,
    result.problems.length === 0
      ? result.detail
      : `${result.problems.join("; ")} | ${result.detail}`
  );
};

const checkStatCards = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const problems: string[] = [];
    const details: string[] = [];

    for (const id of ["stat-total", "stat-done", "stat-rate"]) {
      const value = document.querySelector(`#${id}`);

      if (value === null) {
        problems.push(`${id} missing`);
        continue;
      }

      const card =
        value.closest<HTMLElement>("[data-size]") ??
        value.parentElement?.parentElement ??
        value.parentElement;

      if (card === null || card === undefined) {
        problems.push(`${id} has no card`);
        continue;
      }

      const cardRect = card.getBoundingClientRect();

      const leaves = [...card.querySelectorAll("*")].filter(
        (el) => el.children.length === 0 && (el.textContent ?? "").trim() !== ""
      );

      const context = leaves.find((el) =>
        /open$|^of \d+|complete$/u.test((el.textContent ?? "").trim())
      );

      if (context === undefined) {
        problems.push(`${id} has no context line`);
      }

      for (const leaf of leaves) {
        const rect = leaf.getBoundingClientRect();

        if (
          leaf.scrollWidth > leaf.clientWidth + 1 ||
          rect.right > cardRect.right + 1 ||
          rect.left < cardRect.left - 1 ||
          rect.bottom > cardRect.bottom + 1
        ) {
          problems.push(
            `${id} clipped '${(leaf.textContent ?? "").trim()}' scroll ${leaf.scrollWidth}/${leaf.clientWidth} rect ${Math.round(rect.left)}-${Math.round(rect.right)} card ${Math.round(cardRect.left)}-${Math.round(cardRect.right)}`
          );
        }
      }

      details.push(
        `${id}='${(value.textContent ?? "").trim()}' ctx='${context?.textContent?.trim() ?? ""}' card ${Math.round(cardRect.width)}x${Math.round(cardRect.height)}`
      );
    }

    return { detail: details.join("; "), problems };
  });

  recordCheck(
    `stat-cards-${token}`,
    result.problems.length === 0,
    result.problems.length === 0
      ? result.detail
      : `${result.problems.join("; ")} | ${result.detail}`
  );
};

const checkChartCards = async (page: Page, token: string): Promise<void> => {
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

const checkHeadings = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const heads = [
      ...document.querySelectorAll("h1, h2, h3, h4, h5, h6"),
    ].filter((el) => {
      const rect = el.getBoundingClientRect();

      return rect.width > 0 && rect.height > 0 && el.checkVisibility();
    });

    const problems: string[] = [];
    const detail: string[] = [];
    let previous = 0;

    for (const [index, head] of heads.entries()) {
      const level = Number(head.tagName.slice(1));

      detail.push(`h${level} ${(head.textContent ?? "").trim().slice(0, 24)}`);

      if (index === 0 && level !== 1) {
        problems.push(`first heading is h${level}`);
      }

      if (index > 0 && level > previous + 1) {
        problems.push(
          `skip h${previous} to h${level} at "${(head.textContent ?? "").trim().slice(0, 24)}"`
        );
      }

      previous = level;
    }

    return { detail: detail.join("; "), problems };
  });

  recordCheck(
    `headings-${token}`,
    result.problems.length === 0,
    result.problems.length === 0
      ? result.detail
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

const checkChartLabels = async (page: Page, token: string): Promise<void> => {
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

const checkTriggerHeights = async (
  page: Page,
  token: string
): Promise<void> => {
  const heights = await page.evaluate(() => {
    const dueEl =
      document.querySelector("#draft-due-date-picker") ??
      document.querySelector("#due-date-input");

    const priorityEl = document.querySelector("#draft-priority-select");
    const titleEl = document.querySelector("#draft-title-input");
    const searchEl = document.querySelector('[aria-label="Search tags"]');
    let tagEl: Element | null = document.querySelector("#draft-tag-combobox");

    if (tagEl?.tagName === "INPUT") {
      tagEl = tagEl.parentElement ?? tagEl;
    }

    if (tagEl === null && searchEl !== null) {
      tagEl = searchEl.tagName === "BUTTON" ? searchEl : searchEl.parentElement;
    }

    return {
      due: dueEl === null ? null : dueEl.getBoundingClientRect().height,
      priority:
        priorityEl === null ? null : priorityEl.getBoundingClientRect().height,
      tag: tagEl === null ? null : tagEl.getBoundingClientRect().height,
      title: titleEl === null ? null : titleEl.getBoundingClientRect().height,
    };
  });

  const values = [
    heights.title,
    heights.tag,
    heights.priority,
    heights.due,
  ].filter((v): v is number => v !== null);

  const pass =
    values.length === 4 && Math.max(...values) - Math.min(...values) <= 1;

  recordCheck(
    `trigger-heights-${token}`,
    pass,
    `title=${heights.title} tag=${heights.tag} priority=${heights.priority} due=${heights.due}`
  );
};

const checkDueOpen = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const dateEl = document.querySelector('[aria-label="Due date text"]');
    const timeEl = document.querySelector('[aria-label="Due time"]');

    const dateText =
      dateEl instanceof HTMLInputElement && dateEl.value !== ""
        ? dateEl.value
        : (dateEl?.textContent ?? "").trim();

    const timeText =
      timeEl instanceof HTMLInputElement && timeEl.value !== ""
        ? timeEl.value
        : (timeEl?.textContent ?? "").trim();

    const year = String(new Date().getFullYear());
    const emptyPass = !dateText.includes(year) && !/9:00/u.test(timeText);

    const sheetOpen = [
      ...document.querySelectorAll('dialog[data-presentation="sheet"]'),
    ].some((el) => el.hasAttribute("open"));

    let headings = 0;

    for (const el of document.querySelectorAll("*")) {
      if (
        (el.textContent ?? "").trim() !== "Due date" ||
        el.children.length > 0
      ) {
        continue;
      }

      const r = el.getBoundingClientRect();

      if (r.width === 0 || !el.checkVisibility()) {
        continue;
      }

      if (getComputedStyle(el).visibility !== "visible") {
        continue;
      }

      if (sheetOpen) {
        const hit = document.elementFromPoint(
          r.left + r.width / 2,
          r.top + r.height / 2
        );

        if (hit !== el && !el.contains(hit)) {
          continue;
        }
      }

      headings += 1;
    }

    return { dateText, emptyPass, headings, timeText };
  });

  recordCheck(
    `due-fields-empty-${token}`,
    result.emptyPass,
    `date=${JSON.stringify(result.dateText)} time=${JSON.stringify(result.timeText)}`
  );
  recordCheck(
    `due-heading-single-${token}`,
    result.headings === 1,
    `css-visible Due date texts=${result.headings}`
  );
};

const checkDialogViewport = async (
  page: Page,
  token: string
): Promise<void> => {
  const result = await page.evaluate(() => {
    const dialog = document.querySelector("#task-composer-dialog");

    if (dialog === null) {
      const pageComposer = document.querySelector("#task-composer");

      return pageComposer === null
        ? { detail: "dialog and page composer both missing", pass: false }
        : { detail: "no dialog present (page composer)", pass: true };
    }

    const d = dialog.getBoundingClientRect();
    const submitEl = document.querySelector("#submit-task-btn");

    const cancelEl = [...dialog.querySelectorAll("button")].find(
      (b) => (b.textContent ?? "").trim() === "Cancel"
    );

    const submitRect = submitEl?.getBoundingClientRect();
    const cancelRect = cancelEl?.getBoundingClientRect();
    let submitHit = false;
    let cancelHit = false;

    if (submitEl !== null && submitRect !== undefined) {
      const hit = document.elementFromPoint(
        submitRect.left + submitRect.width / 2,
        submitRect.top + submitRect.height / 2
      );

      submitHit = hit !== null && (hit === submitEl || submitEl.contains(hit));
    }

    if (cancelEl !== undefined && cancelRect !== undefined) {
      const hit = document.elementFromPoint(
        cancelRect.left + cancelRect.width / 2,
        cancelRect.top + cancelRect.height / 2
      );

      cancelHit = hit !== null && (hit === cancelEl || cancelEl.contains(hit));
    }

    return {
      detail: `dialog bottom ${Math.round(d.bottom)} vh ${innerHeight} top ${Math.round(d.top)} submitHit=${String(submitHit)} cancelHit=${String(cancelHit)}`,
      pass:
        d.bottom <= innerHeight + 0.5 &&
        d.top >= -0.5 &&
        submitHit &&
        cancelHit,
    };
  });

  recordCheck(`dialog-viewport-${token}`, result.pass, result.detail);
};

const checkDarkContrast = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const named: { readonly el: Element; readonly name: string }[] = [];

    for (const label of ["Priority High", "Priority Normal"]) {
      const el = document.querySelector(`[aria-label="${label}"]`);

      if (el !== null) {
        named.push({ el, name: label });
      }
    }

    const heading = [...document.querySelectorAll("h2")].find(
      (h) => (h.textContent ?? "").trim() === "Priority"
    );

    if (heading !== undefined) {
      named.push({ el: heading, name: "sheet-title" });
    }

    const weights = [0.2126, 0.7152, 0.0722];
    const ratios: string[] = [];
    let min = Number.POSITIVE_INFINITY;

    for (const target of named) {
      let bg = "rgb(255, 255, 255)";
      let cur: Element | null = target.el;

      while (cur !== null) {
        const candidate = getComputedStyle(cur).backgroundColor;
        const parts = candidate.match(/[\d.]+/gu) ?? [];
        const alpha = parts.length > 3 ? Number(parts[3]) : 1;

        if (alpha > 0) {
          bg = candidate;
          break;
        }

        cur = cur.parentElement;
      }

      const fgParts = (
        getComputedStyle(target.el).color.match(/[\d.]+/gu) ?? []
      )
        .slice(0, 3)
        .map(Number);

      const bgParts = (bg.match(/[\d.]+/gu) ?? []).slice(0, 3).map(Number);
      let l1 = 0;
      let l2 = 0;

      for (let i = 0; i < 3; i += 1) {
        const w = weights[i] ?? 0;
        const f = (fgParts[i] ?? 0) / 255;
        const b = (bgParts[i] ?? 0) / 255;

        l1 += w * (f <= 0.03928 ? f / 12.92 : ((f + 0.055) / 1.055) ** 2.4);
        l2 += w * (b <= 0.03928 ? b / 12.92 : ((b + 0.055) / 1.055) ** 2.4);
      }

      const hi = Math.max(l1, l2);
      const lo = Math.min(l1, l2);
      const value = (hi + 0.05) / (lo + 0.05);

      min = Math.min(min, value);
      ratios.push(`${target.name} ${value.toFixed(2)}`);
    }

    return { min, ratios };
  });

  recordCheck(
    `dark-picker-contrast-${token}`,
    result.ratios.length > 0 && result.min >= 4.5,
    result.ratios.join(", ")
  );
};

const approx = (
  actual: number | null,
  expected: number,
  tolerance: number
): boolean => actual !== null && Math.abs(actual - expected) <= tolerance;

const parseColor = (color: string) => {
  const parts = (color.match(/[\d.]+/gu) ?? []).map(Number);

  return {
    alpha: parts.length > 3 ? (parts[3] ?? 1) : 1,
    rgb: [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0],
  };
};

const srgbChannel = (value: number): number => {
  const scaled = value / 255;

  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
};

const luminanceOf = (rgb: readonly number[]): number =>
  0.2126 * srgbChannel(rgb[0] ?? 0) +
  0.7152 * srgbChannel(rgb[1] ?? 0) +
  0.0722 * srgbChannel(rgb[2] ?? 0);

const contrastOf = (foreground: string, background: string): number => {
  const fg = parseColor(foreground);
  const bg = parseColor(background);

  const blended = fg.rgb.map((value, index) => {
    const base = bg.rgb[index] ?? 0;

    return fg.alpha * value + (1 - fg.alpha) * base;
  });

  const l1 = luminanceOf(blended);
  const l2 = luminanceOf(bg.rgb);

  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

interface BoxMetrics {
  readonly bottom: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly width: number;
}

interface SheetRowMetrics {
  readonly ariaSelected: string | null;
  readonly bg: string;
  readonly fontWeight: string;
  readonly hasSvg: boolean;
  readonly height: number;
  readonly svgRight: number | null;
  readonly text: string;
  readonly textLeft: number | null;
}

interface SheetDueFieldMetrics {
  readonly bg: string;
  readonly borderTopColor: string;
  readonly fontSize: string;
  readonly height: number;
}

interface SheetMetrics {
  readonly calendarInCard: boolean;
  readonly cardBg: string | null;
  readonly cardBorders: readonly number[];
  readonly cardRect: BoxMetrics | null;
  readonly closeButtonHeight: number | null;
  readonly closeSvgRight: number | null;
  readonly doneButtonHeight: number | null;
  readonly doneTextRight: number | null;
  readonly dueFieldsInCard: readonly SheetDueFieldMetrics[];
  readonly missing: string;
  readonly noMatchVisible: boolean;
  readonly probes: {
    readonly accent: string;
    readonly background: string;
    readonly card: string;
    readonly foreground: string;
    readonly input: string;
  };
  readonly rows: readonly SheetRowMetrics[];
  readonly search: null | {
    readonly bg: string;
    readonly borderTopWidth: string;
    readonly height: number;
    readonly width: number;
  };
  readonly separatorsLeft: readonly number[];
  readonly sheetBg: string | null;
  readonly sheetRect: BoxMetrics | null;
  readonly titleLeft: number | null;
  readonly useRow: null | {
    readonly hasSvg: boolean;
    readonly height: number;
    readonly inCard: boolean;
  };
}

/* oxlint-disable eslint/complexity -- sheet snapshot branches on many independent grouped measurements in one DOM pass */
const sheetMetricsInPage = (kind: string): SheetMetrics => {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
  const rectOf = (el: Element | null) => {
    if (el === null) {
      return null;
    }

    const r = el.getBoundingClientRect();

    return {
      bottom: r.bottom,
      height: r.height,
      left: r.left,
      right: r.right,
      top: r.top,
      width: r.width,
    };
  };

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
  const probe = (property: "backgroundColor" | "color", value: string) => {
    const span = document.createElement("span");
    span.style[property] = value;
    document.body.append(span);

    const computed =
      property === "backgroundColor"
        ? getComputedStyle(span).backgroundColor
        : getComputedStyle(span).color;

    span.remove();

    return computed;
  };

  const probes = {
    accent: probe("backgroundColor", "var(--accent)"),
    background: probe("backgroundColor", "var(--background)"),
    card: probe("backgroundColor", "var(--card)"),
    foreground: probe("color", "var(--foreground)"),
    input: probe("backgroundColor", "var(--input)"),
  };

  const sheet = [
    ...document.querySelectorAll('dialog[data-presentation="sheet"]'),
  ].find((el) => el.hasAttribute("open"));

  const empty: SheetMetrics = {
    calendarInCard: false,
    cardBg: null,
    cardBorders: [],
    cardRect: null,
    closeButtonHeight: null,
    closeSvgRight: null,
    doneButtonHeight: null,
    doneTextRight: null,
    dueFieldsInCard: [],
    missing: "",
    noMatchVisible: false,
    probes,
    rows: [],
    search: null,
    separatorsLeft: [],
    sheetBg: null,
    sheetRect: null,
    titleLeft: null,
    useRow: null,
  };

  if (sheet === undefined) {
    return { ...empty, missing: "no open sheet" };
  }

  const card = sheet.querySelector("[data-sheet-card]");
  const cardStyle = card === null ? null : getComputedStyle(card);

  const title = [...sheet.querySelectorAll("h2")].find(
    (el) => el.getBoundingClientRect().width > 0
  );

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
  const textLeftOf = (row: Element): number | null => {
    const span = row.querySelector("span");

    if (span === null) {
      return null;
    }

    const range = document.createRange();
    range.selectNodeContents(span);

    return range.getBoundingClientRect().left;
  };

  const rows =
    card === null
      ? []
      : [...card.querySelectorAll('[role="option"]')].map((row) => {
          const svg = row.querySelector("svg");
          const style = getComputedStyle(row);
          const svgRect = svg?.getBoundingClientRect();

          return {
            ariaSelected: row.getAttribute("aria-selected"),
            bg: style.backgroundColor,
            fontWeight: style.fontWeight,
            hasSvg: svg !== null,
            height: row.getBoundingClientRect().height,
            svgRight: svgRect === undefined ? null : svgRect.right,
            text: (row.textContent ?? "").trim(),
            textLeft: textLeftOf(row),
          };
        });

  const separatorsLeft =
    card === null
      ? []
      : [...card.querySelectorAll("[data-row-separator]")].map((wrap) => {
          const sep = wrap.querySelector('[role="separator"]') ?? wrap;

          return sep.getBoundingClientRect().left;
        });

  const closeButton = sheet.querySelector('button[aria-label="Close"]');
  const closeSvg = closeButton?.querySelector("svg");

  const doneButton =
    kind === "tag"
      ? [...sheet.querySelectorAll("button")].find(
          (button) => (button.textContent ?? "").trim() === "Done"
        )
      : undefined;

  let doneTextRight: number | null = null;

  if (doneButton !== undefined) {
    const range = document.createRange();
    range.selectNodeContents(doneButton);
    doneTextRight = range.getBoundingClientRect().right;
  }

  const searchInput = sheet.querySelector('input[aria-label="Search tags"]');

  const searchStyle =
    searchInput === null ? null : getComputedStyle(searchInput);

  const searchRect =
    searchInput === null ? null : searchInput.getBoundingClientRect();

  const useCandidate =
    card === null
      ? undefined
      : [...card.querySelectorAll("button")].find((button) =>
          (button.getAttribute("aria-label") ?? "").startsWith("+ Use")
        );

  let noMatchVisible = false;

  for (const el of sheet.querySelectorAll("*")) {
    if (
      el.children.length === 0 &&
      (el.textContent ?? "").trim() === "No matching tag" &&
      el.getBoundingClientRect().width > 0 &&
      el.checkVisibility()
    ) {
      noMatchVisible = true;
    }
  }

  const dueFieldsInCard =
    card === null
      ? []
      : [...card.querySelectorAll("input")].map((input) => {
          const style = getComputedStyle(input);

          return {
            bg: style.backgroundColor,
            borderTopColor: style.borderTopColor,
            fontSize: style.fontSize,
            height: input.getBoundingClientRect().height,
          };
        });

  return {
    calendarInCard: card?.querySelector("table") !== null,
    cardBg: cardStyle?.backgroundColor ?? null,
    cardBorders:
      cardStyle === null
        ? []
        : [
            cardStyle.borderTopWidth,
            cardStyle.borderRightWidth,
            cardStyle.borderBottomWidth,
            cardStyle.borderLeftWidth,
          ].map((value) => Number(value.replace("px", ""))),
    cardRect: rectOf(card),
    closeButtonHeight:
      closeButton === null ? null : closeButton.getBoundingClientRect().height,
    closeSvgRight:
      closeSvg === undefined || closeSvg === null
        ? null
        : closeSvg.getBoundingClientRect().right,
    doneButtonHeight:
      doneButton === undefined
        ? null
        : doneButton.getBoundingClientRect().height,
    doneTextRight,
    dueFieldsInCard,
    missing: card === null ? "no sheet card" : "",
    noMatchVisible,
    probes,
    rows,
    search:
      searchStyle === null || searchRect === null
        ? null
        : {
            bg: searchStyle.backgroundColor,
            borderTopWidth: searchStyle.borderTopWidth,
            height: searchRect.height,
            width: searchRect.width,
          },
    separatorsLeft,
    sheetBg: getComputedStyle(sheet).backgroundColor,
    sheetRect: rectOf(sheet),
    titleLeft: title === undefined ? null : title.getBoundingClientRect().left,
    useRow:
      useCandidate === undefined
        ? null
        : {
            hasSvg: useCandidate.querySelector("svg") !== null,
            height: useCandidate.getBoundingClientRect().height,
            inCard: true,
          },
  };
};
/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- tag sheet audit swaps text in one DOM pass and restores it */
const checkTagSheetText = async (page: Page, prefix: string): Promise<void> => {
  const result = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>(
      "dialog[open] [data-sheet-card]"
    );

    const list = card?.firstElementChild ?? null;
    const trigger = document.querySelector("#draft-tag-combobox");

    const row = card?.querySelector(
      '[role="option"][aria-selected="false"]:not([aria-label^="+ Use"])'
    );

    if (
      card === null ||
      list === null ||
      row === null ||
      row === undefined ||
      trigger === null
    ) {
      return { long: ["tag sheet, row or trigger missing"], peek: null };
    }

    const listBottom = list.getBoundingClientRect().bottom;

    const cut = [...list.querySelectorAll('[role="option"]')]
      .map((option) => option.getBoundingClientRect())
      .find((rect) => rect.top < listBottom && rect.bottom > listBottom + 1);

    const scrolls = list.scrollHeight > list.clientHeight + 1;

    const peek = scrolls
      ? Math.round(cut === undefined ? 0 : listBottom - cut.top)
      : null;

    const long: string[] = [];

    for (const [name, target] of [
      ["row", row],
      ["trigger", trigger],
    ] as const) {
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);

      let longest: Node | null = null;

      while (walker.nextNode() !== null) {
        if (
          (walker.currentNode.nodeValue ?? "").length >
          (longest?.nodeValue ?? "").length
        ) {
          longest = walker.currentNode;
        }
      }

      if (longest === null) {
        long.push(`${name} has no text`);
        continue;
      }

      const original = longest.nodeValue;
      const before = target.getBoundingClientRect();

      longest.nodeValue = "t".repeat(100);

      const after = target.getBoundingClientRect();
      const icon = target.lastElementChild?.getBoundingClientRect();

      if (Math.abs(after.height - before.height) > 1) {
        long.push(
          `${name} height ${Math.round(before.height)} to ${Math.round(after.height)}`
        );
      }

      if (icon === undefined || icon.right > before.right || icon.width < 15) {
        long.push(
          `${name} icon pushed to ${Math.round(icon?.right ?? -1)} of ${Math.round(before.right)}`
        );
      }

      longest.nodeValue = original;
    }

    return { long, peek };
  });

  recordCheck(
    `${prefix}-peek`,
    result.peek === null || (result.peek >= 12 && result.peek <= 36),
    `cutRowVisible=${result.peek ?? "list fits"}`
  );

  recordCheck(
    `${prefix}-long-text`,
    result.long.length === 0,
    result.long.length === 0
      ? "100 characters stay inside"
      : result.long.join("; ")
  );
};

/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- sheet audit branches on many independent grouped measurements from one DOM snapshot */
const checkSheetGrouped = async (
  page: Page,
  token: string,
  kind: "priority" | "tag" | "due",
  expectPicked = true
): Promise<void> => {
  const metrics = await page.evaluate(sheetMetricsInPage, kind);
  const prefix = `sheet-${kind}-${token}`;

  if (
    metrics.missing !== "" ||
    metrics.sheetRect === null ||
    metrics.cardRect === null
  ) {
    recordCheck(
      prefix,
      false,
      metrics.missing === "" ? "sheet or card rect missing" : metrics.missing
    );

    return;
  }

  const { sheetRect } = metrics;
  const { cardRect } = metrics;

  recordCheck(
    `${prefix}-surface`,
    metrics.sheetBg === metrics.probes.background &&
      metrics.cardBg === metrics.probes.card &&
      metrics.sheetBg !== metrics.cardBg &&
      metrics.cardBorders.every((width) => width === 0) &&
      approx(cardRect.left - sheetRect.left, 16, 1),
    `sheet=${metrics.sheetBg} card=${metrics.cardBg} page=${metrics.probes.background} cardProbe=${metrics.probes.card} borders=${metrics.cardBorders.join("/")} cardInset=${(cardRect.left - sheetRect.left).toFixed(1)}`
  );

  if (kind === "due") {
    const fieldsPass =
      metrics.dueFieldsInCard.length >= 2 &&
      metrics.dueFieldsInCard.every(
        (field) =>
          approx(field.height, 44, 1) &&
          field.bg === metrics.probes.card &&
          field.borderTopColor === metrics.probes.input &&
          field.fontSize === "14px"
      );

    recordCheck(
      `${prefix}-card`,
      metrics.calendarInCard && fieldsPass,
      `calendarInCard=${String(metrics.calendarInCard)} fields=${metrics.dueFieldsInCard.map((field) => `${field.height.toFixed(0)}/${field.bg}/${field.fontSize}`).join(",")}`
    );

    return;
  }

  const firstTextLeft = metrics.rows[0]?.textLeft ?? null;

  recordCheck(
    `${prefix}-inset`,
    approx(
      metrics.titleLeft === null ? null : metrics.titleLeft - sheetRect.left,
      36,
      1.5
    ) &&
      approx(
        firstTextLeft === null ? null : firstTextLeft - cardRect.left,
        20,
        1.5
      ),
    `titleFromSheet=${metrics.titleLeft === null ? "?" : (metrics.titleLeft - sheetRect.left).toFixed(1)} textFromCard=${firstTextLeft === null ? "?" : (firstTextLeft - cardRect.left).toFixed(1)}`
  );

  recordCheck(
    `${prefix}-hairline`,
    metrics.separatorsLeft.length === Math.max(0, metrics.rows.length - 1) &&
      metrics.separatorsLeft.every((left) =>
        approx(firstTextLeft === null ? null : left - cardRect.left, 20, 1.5)
      ),
    `separators=${metrics.separatorsLeft.map((left) => (left - cardRect.left).toFixed(1)).join(",")} rows=${metrics.rows.length}`
  );

  const picked = metrics.rows.filter((row) => row.ariaSelected === "true");

  if (expectPicked) {
    recordCheck(
      `${prefix}-picked`,
      metrics.rows.length > 0 &&
        picked.length === 1 &&
        picked[0]?.bg === "rgba(0, 0, 0, 0)" &&
        Number(picked[0]?.fontWeight) >= 600 &&
        picked[0]?.hasSvg &&
        metrics.rows
          .filter((row) => row.ariaSelected !== "true")
          .every((row) => row.ariaSelected === "false"),
      `picked=${picked.map((row) => `${row.text}@${row.bg}/w${row.fontWeight}/svg${String(row.hasSvg)}`).join(",")}`
    );
  }

  recordCheck(
    `${prefix}-rows`,
    metrics.rows.length > 0 && metrics.rows.every((row) => row.height >= 48),
    `heights=${metrics.rows.map((row) => row.height.toFixed(1)).join(",")}`
  );

  const trailingRight =
    kind === "tag" ? metrics.doneTextRight : metrics.closeSvgRight;

  const trailingHeight =
    kind === "tag" ? metrics.doneButtonHeight : metrics.closeButtonHeight;

  recordCheck(
    `${prefix}-trailing`,
    approx(
      trailingRight === null ? null : sheetRect.right - trailingRight,
      36,
      1.5
    ) &&
      (!expectPicked ||
        approx(
          picked[0]?.svgRight === null || picked[0]?.svgRight === undefined
            ? null
            : sheetRect.right - (picked[0]?.svgRight ?? 0),
          36,
          1.5
        )) &&
      (trailingHeight ?? 0) >= 44,
    `trailingFromSheetEdge=${trailingRight === null ? "?" : (sheetRect.right - trailingRight).toFixed(1)} height=${trailingHeight ?? "?"} pickedSvgInset=${picked[0]?.svgRight === null || picked[0]?.svgRight === undefined ? "?" : (sheetRect.right - (picked[0]?.svgRight ?? 0)).toFixed(1)} rows=${metrics.rows.length}`
  );

  if (kind === "tag") {
    recordCheck(
      `${prefix}-search`,
      metrics.search !== null &&
        approx(metrics.search.height, 44, 1) &&
        metrics.search.bg === metrics.probes.card &&
        metrics.search.borderTopWidth === "0px" &&
        approx(metrics.search.width, cardRect.width, 1.5),
      metrics.search === null
        ? "search field missing"
        : `h=${metrics.search.height.toFixed(1)} bg=${metrics.search.bg} border=${metrics.search.borderTopWidth} w=${metrics.search.width.toFixed(1)} cardW=${cardRect.width.toFixed(1)}`
    );

    await checkTagSheetText(page, prefix);
  }

  if (kind === "priority") {
    const label = page.getByLabel("Priority Normal", { exact: true });
    const box = await label.boundingBox();

    if (box !== null) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(200);

      const pressedBg = await page.evaluate(() => {
        const row = document.querySelector('[aria-label="Priority Normal"]');

        return row === null ? "" : getComputedStyle(row).backgroundColor;
      });

      await page.mouse.move(sheetRect.left + 20, sheetRect.top + 8);
      await page.mouse.up();
      await page.waitForTimeout(200);

      const ratio = contrastOf(pressedBg, metrics.probes.card);

      recordCheck(
        `${prefix}-pressed`,
        pressedBg !== "" && ratio >= 1.15,
        `pressedBg=${pressedBg} card=${metrics.probes.card} contrast=${ratio.toFixed(2)}`
      );
    }
  }
};

/* oxlint-enable eslint/complexity */

const checkTagUseRow = async (page: Page, token: string): Promise<void> => {
  const metrics = await page.evaluate(sheetMetricsInPage, "tag");

  const pass =
    metrics.missing === "" &&
    metrics.useRow !== null &&
    metrics.useRow.inCard &&
    metrics.useRow.hasSvg &&
    metrics.useRow.height >= 48 &&
    !metrics.noMatchVisible;

  recordCheck(
    `sheet-tag-use-${token}`,
    pass,
    `use=${JSON.stringify(metrics.useRow)} noMatchVisible=${String(metrics.noMatchVisible)} missing=${metrics.missing}`
  );
};

/* oxlint-disable eslint/complexity -- field audit branches on many independent style measurements from one DOM snapshot */
const checkFieldStylesComposer = async (
  page: Page,
  token: string
): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
    const probe = (cssVar: string) => {
      const span = document.createElement("span");
      span.style.backgroundColor = `var(${cssVar})`;
      document.body.append(span);
      const computed = getComputedStyle(span).backgroundColor;

      span.remove();

      return computed;
    };

    const fgSpan = document.createElement("span");
    fgSpan.style.color = "var(--foreground)";
    document.body.append(fgSpan);
    const foreground = getComputedStyle(fgSpan).color;
    fgSpan.remove();

    const probes = {
      card: probe("--card"),
      foreground,
      input: probe("--input"),
    };

    const tagInPage = document.querySelector("#draft-tag-combobox");

    const tagGroup =
      tagInPage?.tagName === "INPUT"
        ? (tagInPage.parentElement ?? tagInPage)
        : tagInPage;

    const tagInput =
      tagInPage?.tagName === "INPUT"
        ? tagInPage
        : (tagGroup?.querySelector("input") ?? tagGroup);

    const dueEl =
      document.querySelector("#draft-due-date-picker") ??
      document.querySelector("#due-date-input");

    const fields = [
      {
        el: document.querySelector("#draft-title-input"),
        fontEl: document.querySelector("#draft-title-input"),
        label: "Task Title",
        name: "title",
      },
      { el: tagGroup, fontEl: tagInput, label: "Category Tag", name: "tag" },
      {
        el: document.querySelector("#draft-priority-select"),
        fontEl: document.querySelector("#draft-priority-select"),
        label: "Priority",
        name: "priority",
      },
      { el: dueEl, fontEl: dueEl, label: "Due date", name: "due" },
    ];

    const problems: string[] = [];
    const details: string[] = [];
    const radii = new Set<string>();

    for (const field of fields) {
      if (field.el === null || field.el === undefined) {
        problems.push(`${field.name} missing`);
        continue;
      }

      const style = getComputedStyle(field.el);

      const fontStyle =
        field.fontEl === null || field.fontEl === undefined
          ? style
          : getComputedStyle(field.fontEl);

      const rect = field.el.getBoundingClientRect();
      radii.add(style.borderTopLeftRadius);
      details.push(
        `${field.name} h${rect.height.toFixed(1)} bg${style.backgroundColor} bord${style.borderTopColor}/${style.borderTopWidth} font${fontStyle.fontSize} r${style.borderTopLeftRadius}`
      );

      if (
        Math.abs(rect.height - 44) > 1 ||
        style.backgroundColor !== probes.card ||
        style.borderTopColor !== probes.input ||
        style.borderTopWidth !== "1px" ||
        fontStyle.fontSize !== "14px"
      ) {
        problems.push(`${field.name} field style`);
      }

      let labelEl: Element | null = null;

      for (const candidate of document.querySelectorAll("*")) {
        if (
          candidate.children.length === 0 &&
          (candidate.textContent ?? "").trim() === field.label &&
          candidate.getBoundingClientRect().width > 0 &&
          candidate.checkVisibility()
        ) {
          labelEl = candidate;
          break;
        }
      }

      if (labelEl === null) {
        problems.push(`${field.name} label missing`);
        continue;
      }

      const labelStyle = getComputedStyle(labelEl);
      const gap = rect.top - labelEl.getBoundingClientRect().bottom;
      details.push(
        `${field.name}Label fs${labelStyle.fontSize} w${labelStyle.fontWeight} color${labelStyle.color} ls${labelStyle.letterSpacing} gap${gap.toFixed(1)}`
      );

      if (
        labelStyle.fontSize !== "13px" ||
        Number(labelStyle.fontWeight) < 500 ||
        Number(labelStyle.fontWeight) > 600 ||
        labelStyle.color !== probes.foreground ||
        (labelStyle.letterSpacing !== "normal" &&
          labelStyle.letterSpacing !== "0px") ||
        gap < 5 ||
        gap > 9
      ) {
        problems.push(`${field.name} label style`);
      }
    }

    if (radii.size !== 1) {
      problems.push(`radii differ ${[...radii].join(",")}`);
    }

    return {
      detail: details.join("; "),
      pass: problems.length === 0,
      problems,
    };
  });

  recordCheck(
    `field-style-composer-${token}`,
    result.pass,
    result.pass
      ? result.detail
      : `${result.problems.join("; ")} | ${result.detail}`
  );
  await page.locator("#draft-title-input").click();
  await page.waitForTimeout(200);

  const shadow = await page.evaluate(() => {
    const el = document.querySelector("#draft-title-input");

    return el === null ? "" : getComputedStyle(el).boxShadow;
  });

  recordCheck(
    `field-focus-ring-${token}`,
    shadow !== "" && shadow !== "none",
    `title boxShadow=${shadow}`
  );
};

const checkSigninFields = async (page: Page, token: string): Promise<void> => {
  const result = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
    const luminance = (color: string): number => {
      const parts = color
        .replace(/rgba?\(/u, "")
        .replace(/\)/u, "")
        .split(",")
        .map(Number);

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
      const channel = (value: number): number => {
        const scaled = value / 255;

        return scaled <= 0.03928
          ? scaled / 12.92
          : ((scaled + 0.055) / 1.055) ** 2.4;
      };

      return (
        0.2126 * channel(parts[0] ?? 0) +
        0.7152 * channel(parts[1] ?? 0) +
        0.0722 * channel(parts[2] ?? 0)
      );
    };

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
    const probeBg = (cssVar: string) => {
      const span = document.createElement("span");
      span.style.backgroundColor = `var(${cssVar})`;
      document.body.append(span);
      const computed = getComputedStyle(span).backgroundColor;

      span.remove();

      return computed;
    };

    const card = probeBg("--card");
    const input = probeBg("--input");
    const secondary = probeBg("--secondary");
    const problems: string[] = [];
    const details: string[] = [];
    const radii = new Set<string>();

    for (const [name, id, labelText] of [
      ["email", "#email-input", "Email"],
      ["password", "#password-input", "Password"],
    ] as const) {
      const el = document.querySelector(id);
      const labelEl = document.querySelector(`label[for="${id.slice(1)}"]`);

      if (el === null || labelEl === null) {
        problems.push(`${name} missing`);
        continue;
      }

      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const labelStyle = getComputedStyle(labelEl);
      const gap = rect.top - labelEl.getBoundingClientRect().bottom;
      radii.add(style.borderTopLeftRadius);
      details.push(
        `${name} h${rect.height.toFixed(1)} bg${style.backgroundColor} font${style.fontSize} labelFs${labelStyle.fontSize} w${labelStyle.fontWeight} gap${gap.toFixed(1)}`
      );

      if (
        Math.abs(rect.height - 44) > 1 ||
        style.backgroundColor !== card ||
        style.borderTopColor !== input ||
        style.borderTopWidth !== "1px" ||
        style.fontSize !== "14px" ||
        labelStyle.fontSize !== "13px" ||
        Number(labelStyle.fontWeight) < 500 ||
        Number(labelStyle.fontWeight) > 600 ||
        gap < 5 ||
        gap > 9 ||
        (labelEl.textContent ?? "").trim() !== labelText
      ) {
        problems.push(`${name} style`);
      }
    }

    if (radii.size !== 1) {
      problems.push("radii differ");
    }

    const signInBtn = document.querySelector<HTMLElement>("#auth-mode-sign-in");
    const signUpBtn = document.querySelector<HTMLElement>("#auth-mode-sign-up");
    const track = signInBtn?.parentElement ?? null;

    const activeBtn = document.querySelector<HTMLElement>(
      '[data-active="true"]'
    );

    const activeSpan = activeBtn?.querySelector("span") ?? activeBtn;

    const trackBg =
      track === null ? "" : getComputedStyle(track).backgroundColor;

    const activeBg =
      activeSpan === null ? "" : getComputedStyle(activeSpan).backgroundColor;

    const ratio =
      trackBg === "" || activeBg === ""
        ? 0
        : (Math.max(luminance(activeBg), luminance(trackBg)) + 0.05) /
          (Math.min(luminance(activeBg), luminance(trackBg)) + 0.05);

    const segmentedPass =
      signInBtn !== null &&
      signUpBtn !== null &&
      track !== null &&
      track.getAttribute("role") === "group" &&
      signInBtn.dataset.active !== undefined &&
      signUpBtn.dataset.active !== undefined &&
      trackBg === secondary &&
      activeBg === card &&
      ratio >= 1.15;

    return {
      detail: details.join("; "),
      pass: problems.length === 0,
      problems,
      segmentedDetail: `track=${trackBg} secondary=${secondary} active=${activeBg} card=${card} ratio=${ratio.toFixed(2)} role=${track?.getAttribute("role") ?? "?"}`,
      segmentedPass,
    };
  });

  recordCheck(
    `field-style-signin-${token}`,
    result.pass,
    result.pass
      ? result.detail
      : `${result.problems.join("; ")} | ${result.detail}`
  );
  recordCheck(
    `segmented-signin-${token}`,
    result.segmentedPass,
    result.segmentedDetail
  );
};

const checkTintContrast = async (page: Page, token: string): Promise<void> => {
  const ratio = await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
    const luminance = (color: string): number => {
      const parts = (color.match(/[\d.]+/gu) ?? []).map(Number);

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
      const channel = (value: number): number => {
        const scaled = value / 255;

        return scaled <= 0.03928
          ? scaled / 12.92
          : ((scaled + 0.055) / 1.055) ** 2.4;
      };

      return (
        0.2126 * channel(parts[0] ?? 0) +
        0.7152 * channel(parts[1] ?? 0) +
        0.0722 * channel(parts[2] ?? 0)
      );
    };

    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
    const probe = (cssVar: string) => {
      const span = document.createElement("span");
      span.style.backgroundColor = `var(${cssVar})`;
      document.body.append(span);
      const computed = getComputedStyle(span).backgroundColor;

      span.remove();

      return computed;
    };

    const accent = luminance(probe("--accent"));
    const card = luminance(probe("--card"));

    return (Math.max(accent, card) + 0.05) / (Math.min(accent, card) + 0.05);
  });

  recordCheck(
    `tint-contrast-${token}`,
    ratio >= 1.15,
    `accent vs card contrast ${ratio.toFixed(2)}`
  );
};
/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- popover snapshot branches on many independent grouped measurements in one DOM pass */
const popoverMetricsInPage = (kind: string) => {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
  const probeBg = (cssVar: string) => {
    const span = document.createElement("span");
    span.style.backgroundColor = `var(${cssVar})`;
    document.body.append(span);
    const computed = getComputedStyle(span).backgroundColor;

    span.remove();

    return computed;
  };

  const positioner = [
    ...document.querySelectorAll<HTMLElement>("[popover]"),
  ].find((el) => el.matches(":popover-open"));

  const popup = positioner?.firstElementChild ?? null;

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
  const textLeftOf = (el: Element): number | null => {
    const first = el.querySelector("span, div");

    if (first === null) {
      return null;
    }

    const range = document.createRange();
    range.selectNodeContents(first);

    return range.getBoundingClientRect().left;
  };

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback, helpers cannot live at module scope
  const inputTextLeft = (input: Element): number => {
    const style = getComputedStyle(input);
    const rect = input.getBoundingClientRect();

    return (
      rect.left +
      Number(style.borderLeftWidth.replace("px", "")) +
      Number(style.paddingLeft.replace("px", ""))
    );
  };

  const tagCandidate = document.querySelector("#draft-tag-combobox");

  const tagInput =
    tagCandidate instanceof HTMLInputElement ? tagCandidate : null;

  const priorityTrigger = document.querySelector("#draft-priority-select");
  const dueInput = document.querySelector("#due-date-input");

  let field: Element | null = null;

  if (kind === "priority") {
    field = priorityTrigger;
  } else if (kind === "tag") {
    field =
      tagInput?.parentElement ?? document.querySelector("#draft-tag-combobox");
  } else {
    field = dueInput;
  }

  let fieldTextLeft: number | null = null;

  if (kind === "priority" && priorityTrigger !== null) {
    fieldTextLeft = textLeftOf(priorityTrigger);
  } else if (kind === "tag" && tagInput !== null) {
    fieldTextLeft = inputTextLeft(tagInput);
  } else if (dueInput !== null) {
    fieldTextLeft = inputTextLeft(dueInput);
  }

  let chevronButton: Element | null = null;

  if (kind === "priority") {
    chevronButton = priorityTrigger;
  } else if (kind === "tag") {
    const buttons = field?.querySelectorAll("button");

    chevronButton =
      buttons === undefined ? null : ([...buttons].at(-1) ?? null);
  } else {
    chevronButton = document.querySelector('button[aria-label="Due date"]');
  }

  const chevronSvg = chevronButton?.querySelector("svg") ?? null;

  const rows =
    popup === null
      ? []
      : [...popup.querySelectorAll<HTMLElement>('[role="option"]')].map(
          (row) => {
            const style = getComputedStyle(row);
            const textEl = row.querySelector("div, span");

            return {
              fontSize:
                textEl === null
                  ? style.fontSize
                  : getComputedStyle(textEl).fontSize,
              fontWeight: style.fontWeight,
              hasSvg: row.querySelector("svg") !== null,
              height: row.getBoundingClientRect().height,
              selected: Object.hasOwn(row.dataset, "selected"),
              text: (row.textContent ?? "").trim(),
              textLeft: textLeftOf(row),
            };
          }
        );

  const list = popup?.querySelector('[role="listbox"]') ?? null;
  const popupStyle = popup === null ? null : getComputedStyle(popup);
  const fieldRect = field?.getBoundingClientRect();
  const popupRect = popup?.getBoundingClientRect();

  const checkSvg =
    popup?.querySelector('[role="option"][data-selected] svg') ?? null;

  const listStyle = list === null ? null : getComputedStyle(list);
  const timeInput = popup?.querySelector('[aria-label="Due time"]') ?? null;
  const timeStyle = timeInput === null ? null : getComputedStyle(timeInput);

  return {
    cardProbe: probeBg("--card"),
    checkColor: checkSvg === null ? null : getComputedStyle(checkSvg).color,
    edgeOffsets:
      fieldRect === undefined || popupRect === undefined
        ? null
        : [popupRect.left - fieldRect.left, popupRect.right - fieldRect.right],
    foreground: probeBg("--foreground"),
    chevronInset:
      field === null ||
      field === undefined ||
      chevronSvg === null ||
      chevronSvg === undefined
        ? null
        : field.getBoundingClientRect().right -
          chevronSvg.getBoundingClientRect().right,
    fieldTextLeft,
    insetTop:
      popupStyle !== null && listStyle !== null
        ? Number(popupStyle.paddingTop.replace("px", "")) +
          Number(listStyle.paddingTop.replace("px", ""))
        : null,
    popupBg: popupStyle?.backgroundColor ?? null,
    popupRadius: popupStyle?.borderTopLeftRadius ?? null,
    rows,
    separators: popup?.querySelectorAll('[role="separator"]').length ?? -1,
    timeInput:
      timeInput === null || timeStyle === null
        ? null
        : {
            bg: timeStyle.backgroundColor,
            borderTopColor: timeStyle.borderTopColor,
            fontSize: timeStyle.fontSize,
            height: timeInput.getBoundingClientRect().height,
          },
  };
};
/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- popover audit branches on row, highlight and chevron measurements from one DOM snapshot */
const checkPopoverGrouped = async (
  page: Page,
  prefix: string,
  kind: "priority" | "tag" | "due"
): Promise<void> => {
  const metrics = await page.evaluate(popoverMetricsInPage, kind);

  if (kind === "due") {
    const pass =
      metrics.popupBg === metrics.cardProbe &&
      metrics.popupRadius === "12px" &&
      metrics.timeInput !== null &&
      approx(metrics.timeInput.height, 44, 1) &&
      metrics.timeInput.bg === metrics.cardProbe &&
      metrics.timeInput.fontSize === "14px";

    recordCheck(
      `${prefix}-grouped`,
      pass,
      `popupBg=${metrics.popupBg} card=${metrics.cardProbe} radius=${metrics.popupRadius} time=${JSON.stringify(metrics.timeInput)}`
    );
  } else {
    const selected = metrics.rows.filter((row) => row.selected);

    recordCheck(
      `${prefix}-edges`,
      metrics.edgeOffsets?.every((offset) => Math.abs(offset) <= 1) === true,
      `popup minus field left/right=${metrics.edgeOffsets?.map((offset) => offset.toFixed(1)).join("/") ?? "?"}`
    );

    recordCheck(
      `${prefix}-check-color`,
      metrics.checkColor === metrics.foreground,
      `check=${metrics.checkColor ?? "?"} foreground=${metrics.foreground}`
    );

    const textDiff =
      metrics.fieldTextLeft === null || metrics.rows.length === 0
        ? -1
        : Math.abs((metrics.rows[0]?.textLeft ?? -1) - metrics.fieldTextLeft);

    recordCheck(
      `${prefix}-grouped`,
      metrics.rows.length >= 2 &&
        metrics.rows.every(
          (row) => approx(row.height, 36, 1) && row.fontSize === "14px"
        ) &&
        metrics.separators === 0 &&
        selected.length === 1 &&
        Number(selected[0]?.fontWeight) >= 600 &&
        selected[0]?.hasSvg === true &&
        textDiff >= 0 &&
        textDiff <= 1,
      `rows=${metrics.rows.map((row) => `${row.text}@h${row.height.toFixed(1)}/${row.fontSize}/w${row.fontWeight}/svg${String(row.hasSvg)}${row.selected ? "*" : ""}`).join(",")} separators=${metrics.separators} textDiff=${textDiff.toFixed(1)}`
    );

    const hoverPoint = await page.evaluate(() => {
      const popup = [
        ...document.querySelectorAll<HTMLElement>("[popover]"),
      ].find((el) => el.matches(":popover-open"));

      const row = popup?.querySelectorAll<HTMLElement>('[role="option"]')[0];

      const target =
        [
          ...(popup?.querySelectorAll<HTMLElement>('[role="option"]') ?? []),
        ].find((el) => !Object.hasOwn(el.dataset, "selected")) ?? row;

      if (target === undefined || target === null) {
        return null;
      }

      const rect = target.getBoundingClientRect();

      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });

    if (hoverPoint !== null) {
      await page.mouse.move(hoverPoint.x, hoverPoint.y);
      await page.waitForTimeout(300);

      const highlighted = await page.evaluate(() => {
        const popup = [
          ...document.querySelectorAll<HTMLElement>("[popover]"),
        ].find((el) => el.matches(":popover-open"));

        const named = popup?.querySelector<HTMLElement>("[data-highlighted]");

        if (named === undefined || named === null || popup === undefined) {
          return { bg: "", insetLeft: -1, popupBg: "", radius: "" };
        }

        const first = popup.firstElementChild;
        const style = getComputedStyle(named);
        const rowRect = named.getBoundingClientRect();
        const popupRect = first === null ? null : first.getBoundingClientRect();

        return {
          bg: style.backgroundColor,
          insetLeft: popupRect === null ? -1 : rowRect.left - popupRect.left,
          popupBg:
            first === null ? "" : getComputedStyle(first).backgroundColor,
          radius: style.borderTopLeftRadius,
        };
      });

      const ratio =
        highlighted.bg === "" || highlighted.popupBg === ""
          ? 0
          : contrastOf(highlighted.bg, highlighted.popupBg);

      const radiusNumber = Number(highlighted.radius.replace("px", ""));

      const popupRadiusNumber = Number(
        (metrics.popupRadius ?? "").replace("px", "")
      );

      recordCheck(
        `${prefix}-highlight`,
        highlighted.bg !== "" &&
          ratio >= 1.15 &&
          highlighted.radius === "8px" &&
          approx(highlighted.insetLeft, 5, 1) &&
          approx(
            popupRadiusNumber - radiusNumber,
            Math.max(0, highlighted.insetLeft - 1),
            1
          ),
        `bg=${highlighted.bg} popup=${highlighted.popupBg} contrast=${ratio.toFixed(2)} rowRadius=${highlighted.radius} popupRadius=${metrics.popupRadius} insetLeft=${highlighted.insetLeft.toFixed(1)} paddingInset=${metrics.insetTop ?? "?"}`
      );
    }
  }

  recordCheck(
    `${prefix}-chevron`,
    approx(metrics.chevronInset, 13, 1.5),
    `chevronInset=${metrics.chevronInset?.toFixed(1) ?? "?"}`
  );
};

const checkUnbrokenTitle = async (
  page: Page,
  base: string,
  token: string
): Promise<void> => {
  const title = `https://example.com/${"a".repeat(64)}-${token}`;

  await openComposer(page, base);
  await page.getByLabel("Task Title", { exact: true }).fill(title);
  await composerSubmit(page).click();
  await waitText(page, title);
  await page.waitForTimeout(400);

  const result = await page.evaluate((text) => {
    const titleEl = [...document.querySelectorAll("[data-done]")].find(
      (el) => (el.textContent ?? "").trim() === text
    );

    if (titleEl === undefined) {
      return { detail: "title missing", pass: false };
    }

    const row = titleEl.closest("[data-task-row]");
    const del = row?.querySelector('button[aria-label^="Delete "]');
    const range = document.createRange();
    range.selectNodeContents(titleEl);
    const textRect = range.getBoundingClientRect();
    const delRect = del?.getBoundingClientRect();

    const pass =
      delRect !== undefined &&
      textRect.right <= delRect.left + 1 &&
      textRect.height > 24 &&
      document.documentElement.scrollWidth <= innerWidth + 1;

    return {
      detail: `textRight=${textRect.right.toFixed(1)} delLeft=${delRect?.left.toFixed(1) ?? "?"} textH=${textRect.height.toFixed(1)} docScrollW=${document.documentElement.scrollWidth} vw=${innerWidth}`,
      pass,
    };
  }, title);

  recordCheck(`unbroken-title-${token}`, result.pass, result.detail);
  await shot(
    page,
    { coarse: false, height: 844, token, width: Number(token) },
    "task-row-unbroken-title",
    "Task created with a 100-character unbroken URL title, breaking inside its column without running under the delete button.",
    false
  );
};
/* oxlint-enable eslint/complexity */

const popupState = async (page: Page) =>
  await page.evaluate(() => {
    const dialog = document.querySelector("#task-composer-dialog");

    const open = [
      ...document.querySelectorAll<HTMLElement>("[popover]"),
    ].filter((el) => el.matches(":popover-open"));

    const [popup] = open;

    if (popup === undefined) {
      return {
        count: open.length,
        dialogOpen: dialog?.hasAttribute("open") ?? false,
        hit: false,
        rect: null,
        vh: innerHeight,
        vw: innerWidth,
      };
    }

    const r = popup.getBoundingClientRect();

    const hitEl = document.elementFromPoint(
      r.left + r.width / 2,
      r.top + r.height / 2
    );

    return {
      count: open.length,
      dialogOpen: dialog?.hasAttribute("open") ?? false,
      hit: hitEl !== null && popup.contains(hitEl),
      rect: { bottom: r.bottom, left: r.left, right: r.right, top: r.top },
      vh: innerHeight,
      vw: innerWidth,
    };
  });

const attachErrorLog = (page: Page): void => {
  page.on("console", (message) => {
    if (message.type() === "error") {
      capture.errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    capture.errors.push(error.message);
  });
};

const waitText = async (page: Page, text: string): Promise<Locator> => {
  const locator = page.getByText(text, { exact: true }).first();
  await locator.waitFor({ timeout: 15_000 });

  return locator;
};

const openComposer = async (page: Page, base: string): Promise<boolean> => {
  await page.goto(`${base}/tasks/new`);
  await waitText(page, "New Task");

  return (await page.locator("#task-composer").count()) > 0;
};

const composerSubmit = (page: Page): Locator =>
  page.locator(
    "#task-composer #submit-task-btn, #task-composer-dialog #submit-task-btn"
  );

const cancelComposer = async (page: Page): Promise<void> => {
  const back = page.locator("#back-composer-btn");

  if ((await back.count()) > 0) {
    await back
      .first()
      .waitFor({ state: "visible", timeout: 5000 })
      .catch(() => null);
  }

  const useBack = (await back.count()) > 0 && (await back.isVisible());
  await (useBack
    ? back.click()
    : page.getByRole("button", { exact: true, name: "Cancel" }).click());
  await page
    .getByText("New Task", { exact: true })
    .first()
    .waitFor({ state: "hidden", timeout: 15_000 });
};

const pickPriority = async (page: Page, label: string): Promise<void> => {
  await page.getByLabel("Priority", { exact: true }).click();
  await page
    .getByLabel(`Priority ${label}`, { exact: true })
    .waitFor({ timeout: 15_000 });
  await page.getByLabel(`Priority ${label}`, { exact: true }).click();
  await page
    .getByLabel(`Priority ${label}`, { exact: true })
    .waitFor({ state: "hidden", timeout: 15_000 });
};

const fillTagSearch = async (page: Page, value: string): Promise<void> => {
  await page.getByLabel("Search tags", { exact: true }).fill(value);
  await page.waitForTimeout(400);
};

const checkSearchField = async (page: Page, token: string): Promise<void> => {
  const field = page.getByLabel("Search tags", { exact: true });
  await field.fill("Audit");
  await field.blur();

  const layout = await field.evaluate((input) => {
    const sheet = input.closest("dialog");

    const row = sheet?.querySelector(
      '[role="option"][aria-label^="Category Tag"]'
    );

    const icon = [...(sheet?.querySelectorAll("svg") ?? [])].find((svg) => {
      const box = svg.getBoundingClientRect();
      const bounds = input.getBoundingClientRect();

      return (
        box.top >= bounds.top &&
        box.bottom <= bounds.bottom &&
        box.right < bounds.left + bounds.width / 2
      );
    });

    const text = document.createRange();

    if (row !== null && row !== undefined) {
      text.selectNodeContents(row);
    }

    const iconBox = icon?.getBoundingClientRect();
    const fieldBox = input.getBoundingClientRect();
    const style = getComputedStyle(input);

    return {
      iconLeft: iconBox?.left ?? -1,
      iconX: (iconBox?.left ?? 0) + (iconBox?.width ?? 0) / 2,
      iconY: (iconBox?.top ?? 0) + (iconBox?.height ?? 0) / 2,
      rowTextLeft: text.getBoundingClientRect().left,
      textGap:
        fieldBox.left +
        Number(style.paddingLeft.replace("px", "")) -
        (iconBox?.right ?? 0),
    };
  });

  recordCheck(
    `search-align-${token}`,
    Math.abs(layout.iconLeft - layout.rowTextLeft) <= 1 &&
      layout.textGap >= 6 &&
      layout.textGap <= 12,
    `icon ${layout.iconLeft.toFixed(1)} row text ${layout.rowTextLeft.toFixed(1)} icon-to-text ${layout.textGap.toFixed(1)}`
  );

  await page.mouse.click(layout.iconX, layout.iconY);

  const iconFocuses = await field.evaluate(
    (input) => document.activeElement === input
  );

  recordCheck(
    `search-icon-focus-${token}`,
    iconFocuses,
    `focused=${String(iconFocuses)}`
  );

  const clear = page.getByLabel("Clear search", { exact: true });
  const offered = await clear.isVisible();

  if (offered) {
    await field.focus();
    await clear.click();
  }

  const value = await field.inputValue();

  const keepsFocus = await field.evaluate(
    (input) => document.activeElement === input
  );

  recordCheck(
    `search-clear-${token}`,
    offered && value === "" && keepsFocus && !(await clear.isVisible()),
    `offered=${String(offered)} value=${JSON.stringify(value)} focused=${String(keepsFocus)}`
  );
};

const pickTagBySearch = async (page: Page, tag: string): Promise<void> => {
  await page.getByLabel("Category Tag", { exact: true }).click();
  await page
    .getByLabel("Search tags", { exact: true })
    .waitFor({ timeout: 15_000 });
  await fillTagSearch(page, tag);
  const item = page.getByLabel(`Category Tag ${tag}`, { exact: true });

  const itemVisible =
    (await item.count()) > 0 &&
    (await item
      .first()
      .isVisible()
      .catch(() => false));

  await (
    itemVisible
      ? item.first()
      : page.getByLabel(`+ Use “${tag}”`, { exact: true })
  ).click();

  await page.waitForTimeout(400);
};

const pickDueDate = async (
  page: Page,
  date: string,
  time: string
): Promise<void> => {
  await page.getByLabel("Due date", { exact: true }).click();
  await page.getByLabel("Due date Done", { exact: true }).waitFor();
  await page.getByLabel("Due date text", { exact: true }).fill(date);
  await page.getByLabel("Due time", { exact: true }).click();
  await page.getByLabel("Due time", { exact: true }).fill(time);
  await page.getByLabel("Due date Done", { exact: true }).click();
  await page
    .getByLabel("Due date Done", { exact: true })
    .waitFor({ state: "hidden" });
};

const createTaskViaUi = async (
  page: Page,
  base: string,
  task: {
    due?: { readonly date: string; readonly time: string };
    priority?: string;
    tag: string;
    title: string;
  }
): Promise<void> => {
  await openComposer(page, base);
  await page.getByLabel("Task Title", { exact: true }).fill(task.title);

  if (task.priority !== undefined && task.priority !== "Normal") {
    await pickPriority(page, task.priority);
  }

  await pickTagBySearch(page, task.tag);

  if (task.due !== undefined) {
    await pickDueDate(page, task.due.date, task.due.time);
  }

  await composerSubmit(page).click();
  await waitText(page, task.title);
  await page.waitForTimeout(400);
};

const toggleTask = async (page: Page, title: string): Promise<void> => {
  const locator = page.getByText(title, { exact: true }).first();

  /* oxlint-disable eslint/no-await-in-loop -- the virtual list must render the scrolled rows before the next visibility check */
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const visible =
      (await locator.count()) > 0 &&
      (await locator.isVisible().catch(() => false));

    if (visible) {
      break;
    }

    await page.evaluate(() => {
      const row = document.querySelector("[data-task-row]");
      let el = row === null ? null : row.parentElement;

      while (el !== null && el.scrollHeight <= el.clientHeight) {
        el = el.parentElement;
      }

      if (el !== null) {
        el.scrollTop = el.scrollHeight;
      }

      window.scrollTo(0, document.body.scrollHeight);
    });
    await page.waitForTimeout(300);
  }
  /* oxlint-enable eslint/no-await-in-loop */

  await locator.click();
  await page.waitForTimeout(700);
};

const signIn = async (page: Page, pass: string): Promise<void> => {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(pass);
  await page.getByText("Continue", { exact: true }).click();
};

const waitDashboard = async (page: Page): Promise<void> => {
  await page.locator("#new-task-btn").waitFor({ timeout: 15_000 });
  await page.locator("#telemetry-status").waitFor({ timeout: 15_000 });
  await page.waitForTimeout(400);
};

const newContext = async (
  browser: Browser,
  config: WidthConfig,
  colorScheme: "dark" | "light"
): Promise<BrowserContext> =>
  await browser.newContext({
    colorScheme,
    hasTouch: config.coarse,
    isMobile: config.coarse,
    viewport: { height: config.height, width: config.width },
  });

const seed = async (browser: Browser, base: string): Promise<void> => {
  const config: WidthConfig = {
    coarse: false,
    height: 844,
    token: "390",
    width: 390,
  };

  const context = await newContext(browser, config, "light");
  const page = await context.newPage();
  attachErrorLog(page);

  try {
    await page.goto(base);
    await page.getByText("Sign up", { exact: true }).click({ force: true });
    await signIn(page, password);
    await waitDashboard(page);
    await createTaskViaUi(page, base, {
      priority: "High",
      tag: "AuditCore",
      title: doneTitle,
    });
    await createTaskViaUi(page, base, {
      tag: "AuditLayout",
      title: "Audit seed normal task",
    });
    await createTaskViaUi(page, base, {
      priority: "Low",
      tag: "AuditCore",
      title: longTitle,
    });
    await createTaskViaUi(page, base, {
      priority: "High",
      tag: "Platform",
      title: "Audit seed platform task",
    });
    await createTaskViaUi(page, base, {
      due: { date: "2027-01-15", time: "09:05" },
      tag: "AuditDue",
      title: "Audit seed due task",
    });
    await toggleTask(page, doneTitle);
  } finally {
    await context.close();
  }
};

const shotAccountPages = async (
  page: Page,
  config: WidthConfig,
  base: string
): Promise<void> => {
  await page.goto(`${base}/forgot-password`);
  await page.getByText("Send reset link", { exact: true }).waitFor();
  await shot(
    page,
    config,
    "forgot-password",
    "Forgot password page with the account email field and Send reset link button.",
    false
  );
  await page.goto(`${base}/reset-password?token=audit-bogus-token`);
  await page.getByText("Set new password", { exact: true }).waitFor();
  await shot(
    page,
    config,
    "reset-password",
    "Reset password page reached from a mail link, new password field and Set new password button.",
    false
  );
  await page.goto(`${base}/verify-email?token=audit-bogus-token`);
  await page
    .getByText("This verification link has expired or is invalid.", {
      exact: true,
    })
    .waitFor();
  await shot(
    page,
    config,
    "verify-email",
    "Verify email page with an invalid token showing the expired or invalid message.",
    false
  );
  recordCheck(
    `account-pages-${config.token}`,
    true,
    "forgot, reset and verify pages rendered with their expected states"
  );
};

const shotAccountPage = async (
  page: Page,
  config: WidthConfig,
  base: string
): Promise<void> => {
  await page.goto(base);
  await waitDashboard(page);
  await page.locator("#open-account-btn").click();
  await page.getByText("Sign out", { exact: true }).waitFor();
  await shot(
    page,
    config,
    "account",
    "Account page from the dashboard header, email row, email status row and Sign out button.",
    false
  );
  await page.goto(base);
  await waitDashboard(page);
};

/* oxlint-disable eslint/complexity -- width driver branches on per-width checks and flows in one scenario */
const runWidth = async (
  browser: Browser,
  base: string,
  config: WidthConfig
): Promise<void> => {
  capture.counter = 0;
  capture.errors = [];
  const context = await newContext(browser, config, "light");
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  attachErrorLog(page);
  const createdTitle = `Audit created at ${config.token} width`;
  const freeTag = `AuditNewTag${config.token}`;

  try {
    await page.goto(base);
    await page.locator("#auth-mode-sign-in").waitFor();
    await shot(
      page,
      config,
      "sign-in",
      "Sign-in mode on load, Email and Password fields, Continue button, Sign in and Sign up tabs.",
      false
    );

    await checkSigninFields(page, config.token);

    if (config.width <= 430) {
      await checkTapTargets(page, config.token, "signin", [
        "#auth-mode-sign-in",
        "#auth-mode-sign-up",
        "#email-input",
        "#password-input",
        "#submit-auth-btn",
      ]);
    }

    await shotAccountPages(page, config, base);
    await page.goto(base);
    await page.locator("#auth-mode-sign-in").waitFor();

    await page.locator("#auth-mode-sign-up").click();
    await page.waitForTimeout(300);
    await shot(
      page,
      config,
      "sign-up",
      "Sign-up mode after tapping Sign up, same fields with new-password autocomplete, helper text switches to create-account copy.",
      false
    );
    await page.locator("#auth-mode-sign-in").click();
    await signIn(page, "wrong-password-999");
    await page.locator("#auth-error").waitFor({ timeout: 15_000 });
    await shot(
      page,
      config,
      "auth-error",
      "Sign-in submitted with a wrong password, red role=alert auth error under the fields.",
      false
    );
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByText("Continue", { exact: true }).click();
    await waitDashboard(page);

    await shot(
      page,
      config,
      "dashboard-all",
      "Dashboard with the default All filter, hero, stats, five seeded tasks plus any created earlier, Tasks heading with count and segmented filters on the page, borderless list card holding only rows with one quiet supporting line each.",
      false
    );

    await shotAccountPage(page, config, base);

    await checkFlushList(
      page,
      config.token,
      config.token === "390" || config.token === "1440"
    );
    await checkGroupedList(page, config.token);
    await checkControlHeights(page, config.token);
    await checkSegmentedRaised(page, config.token);
    await checkContentInset(page, config.token);
    await checkSettings(page, config.token);
    await checkMutedContrast(page, config.token);
    await checkTintContrast(page, config.token);

    if (config.token === "1440") {
      await checkStatColumnEdges(page, config.token);
    }

    if (config.token === "320" || config.token === "390") {
      await checkDanglingDots(page, config.token);
    }

    if (config.token === "390" || config.token === "1440") {
      await checkRowSupporting(page, config.token);
      await checkSectionGaps(page, config.token);
    }

    await checkStatCards(page, config.token);
    await checkStatType(page, config.token);
    await checkChartCards(page, `dashboard-${config.token}`);
    await checkHeadings(page, `dashboard-${config.token}`);

    if (config.width <= 430) {
      await checkTapTargets(page, config.token, "filter", [
        "#filter-all",
        "#filter-active",
        "#filter-done",
        "#new-task-btn",
      ]);
    }

    if (config.token === "320" || config.token === "390") {
      await page
        .getByText("Audit seed due task", { exact: true })
        .first()
        .scrollIntoViewIfNeeded()
        .catch(() => null);
      await checkRowMeta(page, config.token);
    }

    await shot(
      page,
      config,
      "dashboard-all-fullpage",
      "Full-page variant of the default All dashboard, whole scrolling page including side panels.",
      true
    );

    await page.locator("#filter-active").click();
    await page.waitForTimeout(400);
    await shot(
      page,
      config,
      "filter-active",
      "Active filter selected, only not-done tasks listed, Active button marked active.",
      false
    );

    await page.locator("#filter-done").click();
    await page.waitForTimeout(400);
    await shot(
      page,
      config,
      "filter-done",
      "Done filter selected, only the toggled seed task listed.",
      false
    );

    await toggleTask(page, doneTitle);
    await shot(
      page,
      config,
      "filter-empty",
      "Done filter with no done tasks, empty-view message telling the user to tap New Task.",
      false
    );
    await page.locator("#filter-all").click();
    await page.waitForTimeout(400);
    await toggleTask(page, doneTitle);

    const longLocator = page.getByText(longTitle, { exact: true }).first();
    await longLocator.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(
      page,
      config,
      "task-row-long",
      "The very long title task row scrolled into view, with its Low supporting line, AuditCore tag and delete action.",
      false
    );

    if (config.token === "1440") {
      await longLocator.hover();
      await page.waitForTimeout(300);
      await checkHoverInset(page, config.token);
      await shot(
        page,
        config,
        "task-row-hover",
        "Long title row hovered at 1440, row actions in their hover presentation.",
        false
      );
      await page.locator(`button[aria-label="Delete ${longTitle}"]`).focus();
      await page.waitForTimeout(300);
      await shot(
        page,
        config,
        "task-row-focus-actions",
        "Delete action of the long title row focused at 1440, focus ring on the row actions.",
        false
      );
      await page.evaluate(() => {
        const active = document.activeElement;

        if (active instanceof HTMLElement) {
          active.blur();
        }
      });
      let toggleFocused = false;

      for (let attempts = 0; attempts < 60 && !toggleFocused; attempts += 1) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Tab presses must land one at a time so the observed focus order is the real one
        await page.keyboard.press("Tab");
        // oxlint-disable-next-line eslint/no-await-in-loop -- each Tab press must settle before focus is read
        toggleFocused = await page.evaluate(() => {
          const active = document.activeElement;

          return (
            active?.tagName === "BUTTON" &&
            active.closest("[data-task-row]") !== null &&
            !(active.getAttribute("aria-label") ?? "").startsWith("Delete ")
          );
        });
      }

      await page.waitForTimeout(300);

      const ring = await page.evaluate(() => {
        const active = document.activeElement;
        const row = active?.closest("[data-task-row]");
        const style = active === null ? null : getComputedStyle(active);
        const rect = active?.getBoundingClientRect();

        return {
          boxShadow: style?.boxShadow ?? "",
          pass:
            active !== null &&
            style !== null &&
            style.boxShadow !== "none" &&
            rect !== undefined &&
            rect.left >= 0 &&
            rect.right <= innerWidth &&
            row !== null &&
            row !== undefined &&
            getComputedStyle(row).backgroundColor === "rgba(0, 0, 0, 0)",
        };
      });

      recordCheck(
        `row-toggle-focus-ring-${config.token}`,
        toggleFocused && ring.pass,
        `tabbed=${String(toggleFocused)} boxShadow=${ring.boxShadow}`
      );
      await shot(
        page,
        config,
        "task-row-toggle-focus",
        "Toggle button of a task row reached by keyboard Tab at 1440, focus ring visible inside the list card and no row tint stuck on.",
        false
      );
    }

    await page.locator("#open-charts-btn").scrollIntoViewIfNeeded();
    await page.locator("#open-charts-btn").click();
    await page.locator("#back-to-tasks-btn").waitFor();
    await page.waitForTimeout(400);
    await shot(
      page,
      config,
      "charts",
      "Charts page opened from the hero Charts button, Back to Tasks button and every chart card.",
      false
    );
    await checkChartLabels(page, config.token);
    await checkChartCards(page, `charts-${config.token}`);
    await checkHeadings(page, `charts-${config.token}`);
    await shot(
      page,
      config,
      "charts-fullpage",
      "Full-page variant of the Charts page, all chart cards in the grid.",
      true
    );
    await page.locator("#back-to-tasks-btn").click();
    await page.locator("#open-charts-btn").waitFor();
    await shot(
      page,
      config,
      "back-from-charts",
      "Dashboard again after Back to Tasks from Charts.",
      false
    );

    const isPageComposer = await openComposer(page, base);
    await shot(
      page,
      config,
      "composer-empty",
      isPageComposer
        ? "Composer as a full page on compact presentation, Back button, New Task heading, Create Task action, empty title, tag, priority and due date fields."
        : "Composer as a dialog on expansive presentation, Close button, New Task heading, empty title, tag, priority and due date fields, Cancel and Create Task footer.",
      false
    );
    await checkTriggerHeights(page, config.token);
    await checkFieldStylesComposer(page, config.token);

    if (isPageComposer) {
      await shot(
        page,
        config,
        "composer-empty-fullpage",
        "Full-page variant of the compact composer page.",
        true
      );
    }

    await page.getByLabel("Task Title", { exact: true }).fill(createdTitle);
    await shot(
      page,
      config,
      "composer-filled",
      "Composer with the Task Title filled, tag and priority still at their defaults.",
      false
    );

    if (isPageComposer) {
      await shot(
        page,
        config,
        "composer-filled-fullpage",
        "Full-page variant of the filled compact composer page.",
        true
      );
    }

    await page.getByLabel("Priority", { exact: true }).click();
    await page.getByLabel("Priority High", { exact: true }).waitFor();
    await page.waitForTimeout(300);
    await shot(
      page,
      config,
      "priority-open",
      "Priority Select open with High, Normal and Low options, as a bottom sheet on compact or an anchored popover on expansive.",
      false
    );

    if (isPageComposer) {
      await checkSheetGrouped(page, config.token, "priority");
    }

    await page.getByLabel("Priority High", { exact: true }).click();
    await page
      .getByLabel("Priority High", { exact: true })
      .waitFor({ state: "hidden" });

    await page.getByLabel("Category Tag", { exact: true }).click();
    await page.getByLabel("Search tags", { exact: true }).waitFor();
    await page.waitForTimeout(300);
    await shot(
      page,
      config,
      "tag-open",
      "Category Tag Combobox open with the existing tag list and a search input.",
      false
    );

    if (isPageComposer) {
      await checkSheetGrouped(page, config.token, "tag", false);
    }

    await fillTagSearch(page, "Audit");
    await page
      .getByLabel("Category Tag AuditCore", { exact: true })
      .first()
      .waitFor();
    await shot(
      page,
      config,
      "tag-filtered",
      "Tag search typed as Audit, list filtered to matching existing tags.",
      false
    );

    if (isPageComposer) {
      await page
        .getByLabel("Category Tag AuditCore", { exact: true })
        .first()
        .click();
      await page.waitForTimeout(400);
      await page.getByLabel("Category Tag", { exact: true }).click();
      await page.getByLabel("Search tags", { exact: true }).waitFor();
      await page.waitForTimeout(300);
      await checkSheetGrouped(page, config.token, "tag");
      await page.locator("#draft-tag-combobox-done").click();
      await page.waitForTimeout(400);
      await page.getByLabel("Category Tag", { exact: true }).click();
      await page.getByLabel("Search tags", { exact: true }).waitFor();
      await checkSearchField(page, config.token);
    }

    await fillTagSearch(page, freeTag);
    await page
      .getByLabel(`\u002B Use \u201C${freeTag}\u201D`, { exact: true })
      .waitFor();
    await shot(
      page,
      config,
      "tag-free-entry",
      `Tag search with a new value, the plus Use ${freeTag} free-entry row offered.`,
      false
    );

    if (isPageComposer) {
      await checkTagUseRow(page, config.token);
    }

    await page
      .getByLabel(`\u002B Use \u201C${freeTag}\u201D`, { exact: true })
      .click();
    await page.waitForTimeout(400);
    await shot(
      page,
      config,
      "tag-picked",
      "Composer after picking the free-entry tag, tag field showing the new tag and the picker closed.",
      false
    );

    const chooseDate = page.getByLabel("Choose date", { exact: true });

    await ((await chooseDate.count()) > 0
      ? chooseDate.click()
      : page.getByLabel("Due date", { exact: true }).click());
    await page.getByLabel("Due date Done", { exact: true }).waitFor();
    await shot(
      page,
      config,
      "due-picker-open",
      "Due date picker open, calendar month grid with Previous month and Next month buttons, due date text and Due time fields, Clear date, Cancel and Done actions.",
      false
    );
    await checkDueOpen(page, config.token);

    if (isPageComposer) {
      await checkSheetGrouped(page, config.token, "due");
    }

    await checkDialogViewport(page, config.token);

    await page.getByLabel("Next month", { exact: true }).click();
    await page.waitForTimeout(400);
    await shot(
      page,
      config,
      "due-month-navigated",
      "Calendar moved one month forward after Next month, heading showing the new month.",
      false
    );
    await page.getByLabel("Due time", { exact: true }).click();
    await page.waitForTimeout(300);
    await shot(
      page,
      config,
      "due-time-focused",
      "Due time field focused inside the open due date picker.",
      false
    );
    await page.getByLabel("Due time", { exact: true }).fill("09:05");
    await page.getByLabel("Due date text", { exact: true }).fill("2027-01-15");
    await page.getByLabel("Due date Done", { exact: true }).click();
    await page
      .getByLabel("Due date Done", { exact: true })
      .waitFor({ state: "hidden" });

    const submit = composerSubmit(page);
    await submit.scrollIntoViewIfNeeded();
    await submit.click();
    await waitText(page, createdTitle);
    await shot(
      page,
      config,
      "after-create",
      "Dashboard after Create Task, the newly created task present in the list with its tag, priority and due text.",
      false
    );
    await shot(
      page,
      config,
      "after-create-fullpage",
      "Full-page variant of the dashboard after creating the task.",
      true
    );
    await page
      .getByText(createdTitle, { exact: true })
      .first()
      .scrollIntoViewIfNeeded();
    await shot(
      page,
      config,
      "due-row-after-create",
      "Created task row scrolled into view showing the due text set in the composer, with its tag and priority.",
      false
    );

    await openComposer(page, base);
    await cancelComposer(page);
    await page.waitForTimeout(400);
    await shot(
      page,
      config,
      "back-from-composer",
      "Dashboard again after Back, Close or Cancel from the composer without creating a task.",
      false
    );

    if (config.token === "320" || config.token === "390") {
      await checkUnbrokenTitle(page, base, config.token);
    }
  } catch (error) {
    const message = `${config.token}: ${String(error)}`;
    failures.push(message);
    console.error(message);

    try {
      const nn = String(capture.counter + 1).padStart(2, "0");
      await page.screenshot({
        path: path.join(outputDir, `${config.token}-${nn}-failed.png`),
      });
    } catch {
      failures.push(`${config.token}: failure screenshot failed`);
    }
  } finally {
    await context.close();
  }
};

/* oxlint-enable eslint/complexity */

/* oxlint-disable eslint/complexity -- dark driver branches on per-width checks in one scenario */
const runDark = async (
  browser: Browser,
  base: string,
  config: WidthConfig
): Promise<void> => {
  const darkConfig: WidthConfig = { ...config, token: `${config.token}-dark` };
  capture.counter = 0;
  capture.errors = [];
  const context = await newContext(browser, darkConfig, "dark");
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  attachErrorLog(page);

  try {
    await page.goto(base);
    await page.locator("#auth-mode-sign-in").waitFor();
    await signIn(page, password);
    await waitDashboard(page);
    await shot(
      page,
      darkConfig,
      "dashboard-all-dark",
      "Dark scheme dashboard under prefers-color-scheme dark, dark class on the root element.",
      false
    );

    await shotAccountPages(page, darkConfig, base);
    await shotAccountPage(page, darkConfig, base);

    await checkFlushList(page, darkConfig.token, false);
    await checkGroupedList(page, darkConfig.token);
    await checkSegmentedRaised(page, darkConfig.token);
    await checkContentInset(page, darkConfig.token);
    await checkSettings(page, darkConfig.token);
    await checkMutedContrast(page, darkConfig.token);
    await checkTintContrast(page, darkConfig.token);

    if (config.token === "390") {
      await checkRowSupporting(page, darkConfig.token);
      await checkDanglingDots(page, darkConfig.token);
      await checkSectionGaps(page, darkConfig.token);
    }

    if (config.token === "1440") {
      await checkSectionGaps(page, darkConfig.token);
    }

    if (config.token === "390") {
      await page
        .getByText("Audit seed due task", { exact: true })
        .first()
        .scrollIntoViewIfNeeded()
        .catch(() => null);
      await checkRowMeta(page, darkConfig.token);
    }

    await shot(
      page,
      darkConfig,
      "dashboard-all-dark-fullpage",
      "Full-page dark scheme dashboard.",
      true
    );
    const isPageComposer = await openComposer(page, base);
    await shot(
      page,
      darkConfig,
      "composer-dark",
      isPageComposer
        ? "Dark scheme composer as a full page."
        : "Dark scheme composer as a dialog.",
      false
    );
    await page.getByLabel("Priority", { exact: true }).click();
    await page.getByLabel("Priority High", { exact: true }).waitFor();
    await page.waitForTimeout(300);
    await shot(
      page,
      darkConfig,
      "picker-open-dark",
      "Dark scheme with the Priority picker open.",
      false
    );
    await checkDarkContrast(page, darkConfig.token);

    if (config.token === "390") {
      await checkSheetGrouped(page, darkConfig.token, "priority");
      await page
        .locator(
          'dialog[data-presentation="sheet"][open] button[aria-label="Close"]'
        )
        .click();
      await page.waitForTimeout(400);
      await page.getByLabel("Category Tag", { exact: true }).click();
      await page.getByLabel("Search tags", { exact: true }).waitFor();
      await page.waitForTimeout(300);
      await checkSheetGrouped(page, darkConfig.token, "tag", false);
      await shot(
        page,
        darkConfig,
        "tag-sheet-dark",
        "Dark scheme tag sheet open with the search field and grouped option card.",
        false
      );
      await page.locator("#draft-tag-combobox-done").click();
      await page.waitForTimeout(400);
      await page.getByLabel("Due date", { exact: true }).click();
      await page.getByLabel("Due date Done", { exact: true }).waitFor();
      await page.waitForTimeout(300);
      await checkSheetGrouped(page, darkConfig.token, "due");
      await shot(
        page,
        darkConfig,
        "due-sheet-dark",
        "Dark scheme due sheet open with the calendar in a white card on the tinted sheet.",
        false
      );
      await page
        .locator(
          'dialog[data-presentation="sheet"][open] button[aria-label="Close"]'
        )
        .click();
    } else {
      await checkPopoverGrouped(
        page,
        `grouped-${darkConfig.token}-priority`,
        "priority"
      );
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      await page.getByLabel("Category Tag", { exact: true }).click();
      await page
        .getByLabel("Category Tag AuditCore", { exact: true })
        .first()
        .waitFor();
      await page.waitForTimeout(300);
      await shot(
        page,
        darkConfig,
        "tag-popover-dark",
        "Dark scheme tag popover open.",
        false
      );
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      const choose = page.getByLabel("Choose date", { exact: true });

      await ((await choose.count()) > 0
        ? choose.click()
        : page.getByLabel("Due date", { exact: true }).click());
      await page.getByLabel("Due date Done", { exact: true }).waitFor();
      await page.waitForTimeout(300);
      await shot(
        page,
        darkConfig,
        "due-popover-dark",
        "Dark scheme due popover open.",
        false
      );
      await page.keyboard.press("Escape");
    }

    await page.waitForTimeout(400);
  } catch (error) {
    const message = `${darkConfig.token}: ${String(error)}`;
    failures.push(message);
    console.error(message);
  } finally {
    await context.close();
  }
};

/* oxlint-enable eslint/complexity */

type PartAKind = "priority" | "tag" | "due";

const partAKinds: readonly PartAKind[] = ["priority", "tag", "due"];

const partAConfigs: readonly WidthConfig[] = [
  { coarse: false, height: 1024, token: "768pop", width: 768 },
  { coarse: false, height: 900, token: "1440pop", width: 1440 },
  { coarse: false, height: 640, token: "1440short", width: 1440 },
];

const openPartAPicker = async (
  page: Page,
  base: string,
  kind: PartAKind
): Promise<void> => {
  await page.goto(`${base}/tasks/new`);
  await waitText(page, "New Task");
  await page.waitForTimeout(400);

  if (kind === "priority") {
    await page.getByLabel("Priority", { exact: true }).click();
    await page.getByLabel("Priority High", { exact: true }).waitFor();
  } else if (kind === "tag") {
    await page.getByLabel("Category Tag", { exact: true }).click();
    await page.getByLabel("Category Tag AuditCore", { exact: true }).waitFor();
  } else {
    const choose = page.getByLabel("Choose date", { exact: true });

    await ((await choose.count()) > 0
      ? choose.click()
      : page.getByLabel("Due date", { exact: true }).click());
    await page.getByLabel("Due date Done", { exact: true }).waitFor();
  }

  await page.waitForTimeout(400);
};

const pickPartAValue = async (
  page: Page,
  kind: PartAKind
): Promise<{ readonly detail: string; readonly pass: boolean }> => {
  if (kind === "priority") {
    await page.getByLabel("Priority High", { exact: true }).click();
    await page.waitForTimeout(500);

    const txt = await page
      .getByLabel("Priority", { exact: true })
      .textContent();

    const ae = await page.evaluate(() => document.activeElement?.id ?? "");

    return {
      detail: `text=${JSON.stringify(txt)} active=${ae}`,
      pass: (txt ?? "").includes("High") && ae === "draft-priority-select",
    };
  }

  if (kind === "tag") {
    await page.getByLabel("Search tags", { exact: true }).fill("PartA");
    await page.getByLabel("+ Use “PartA”", { exact: true }).waitFor();
    await page.getByLabel("+ Use “PartA”", { exact: true }).click();
    await page.waitForTimeout(500);

    const val = await page
      .getByLabel("Search tags", { exact: true })
      .inputValue()
      .catch(() => "?");

    return { detail: `value=${JSON.stringify(val)}`, pass: val === "PartA" };
  }

  const dayPoint = await page.evaluate(() => {
    const popup = [...document.querySelectorAll<HTMLElement>("[popover]")].find(
      (el) => el.matches(":popover-open")
    );

    if (popup === undefined) {
      return null;
    }

    const btn = [...popup.querySelectorAll("button")].find(
      (b) => (b.textContent ?? "").trim() === "15"
    );

    if (btn === undefined) {
      return null;
    }

    const r = btn.getBoundingClientRect();

    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

  if (dayPoint !== null) {
    await page.mouse.click(dayPoint.x, dayPoint.y);
    await page.waitForTimeout(400);
  }

  await page.getByLabel("Due date Done", { exact: true }).click();
  await page.waitForTimeout(600);

  const dueVal = await page
    .locator("#due-date-input")
    .inputValue()
    .catch(() => "?");

  return {
    detail: `dueInput=${JSON.stringify(dueVal)}`,
    pass: dueVal !== "" && dueVal !== "?",
  };
};

const tabThroughDialog = async (
  page: Page,
  remaining: number,
  outside: string
): Promise<string> => {
  if (remaining <= 0) {
    return outside;
  }

  await page.keyboard.press("Tab");
  await page.waitForTimeout(70);

  const f = await page.evaluate(() => {
    const ae = document.activeElement;
    const dialog = document.querySelector("#task-composer-dialog");

    return {
      desc: `${ae?.tagName ?? ""}#${ae?.id ?? ""} ${ae?.getAttribute("aria-label") ?? ""}`,
      inDialog: ae !== null && dialog !== null && dialog.contains(ae),
      isBody: ae?.tagName === "BODY",
    };
  });

  const st = await popupState(page);
  let next = outside;

  if (f.inDialog || f.isBody) {
    if (!st.dialogOpen) {
      next = "dialog closed during tabs";
    }
  } else {
    next = f.desc;
  }

  return await tabThroughDialog(page, remaining - 1, next);
};

const runPartAScroll = async (
  page: Page,
  base: string,
  config: WidthConfig,
  kind: PartAKind,
  prefix: string
): Promise<void> => {
  await openPartAPicker(page, base, kind);
  const preScroll = await popupState(page);

  await page.mouse.move(config.width / 2, config.height * 0.45);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(500);
  const postScroll = await popupState(page);
  let trigSel = "#due-date-input";

  if (kind === "priority") {
    trigSel = "#draft-priority-select";
  } else if (kind === "tag") {
    trigSel = "#draft-tag-combobox";
  }

  const trig = await page.evaluate((sel) => {
    const el = document.querySelector(sel);

    if (el === null) {
      return null;
    }

    const r = el.getBoundingClientRect();

    return { bottom: r.bottom, left: r.left, right: r.right, top: r.top };
  }, trigSel);

  const centerGap =
    postScroll.rect === null || trig === null
      ? -1
      : Math.abs(
          (postScroll.rect.top + postScroll.rect.bottom) / 2 -
            (trig.top + trig.bottom) / 2
        );

  const overlapsTrigger =
    postScroll.rect !== null &&
    trig !== null &&
    postScroll.rect.left < trig.right &&
    postScroll.rect.right > trig.left &&
    postScroll.rect.top < trig.bottom &&
    postScroll.rect.bottom > trig.top;

  const edgeGap =
    postScroll.rect === null || trig === null
      ? -1
      : Math.min(
          Math.abs(postScroll.rect.top - trig.bottom),
          Math.abs(postScroll.rect.bottom - trig.top)
        );

  const anchored =
    postScroll.count === 1 &&
    postScroll.rect !== null &&
    trig !== null &&
    (overlapsTrigger || edgeGap < 80);

  recordCheck(
    `${prefix}-g-scroll`,
    preScroll.count === 1 && (postScroll.count === 0 || anchored),
    `pre=${preScroll.count} post=${postScroll.count} anchored=${String(anchored)} centerGap=${centerGap.toFixed(1)} edgeGap=${edgeGap.toFixed(1)} overlaps=${String(overlapsTrigger)}`
  );
};

const runPartAClick = async (
  page: Page,
  base: string,
  kind: PartAKind,
  prefix: string
): Promise<void> => {
  await openPartAPicker(page, base, kind);
  const preClick = await popupState(page);

  const clickPoint = await page.evaluate(() => {
    const dlg = document.querySelector("#task-composer-dialog");

    const pop = [...document.querySelectorAll<HTMLElement>("[popover]")].find(
      (el) => el.matches(":popover-open")
    );

    if (dlg === null) {
      return null;
    }

    const d = dlg.getBoundingClientRect();
    const p = pop?.getBoundingClientRect();

    const candidates = [
      { x: d.right - 24, y: d.top + d.height / 2 },
      { x: d.left + 24, y: d.top + d.height / 2 },
      { x: d.right - 24, y: d.bottom - 24 },
      { x: d.left + d.width / 2, y: d.top + 16 },
    ];

    for (const c of candidates) {
      if (
        p === undefined ||
        c.x < p.left ||
        c.x > p.right ||
        c.y < p.top ||
        c.y > p.bottom
      ) {
        return c;
      }
    }

    return null;
  });

  if (clickPoint !== null) {
    await page.mouse.click(clickPoint.x, clickPoint.y);
  }

  await page.waitForTimeout(500);
  const postClick = await popupState(page);

  recordCheck(
    `${prefix}-d-outside-click`,
    preClick.count === 1 && postClick.count === 0 && postClick.dialogOpen,
    `pre=${preClick.count} post=${postClick.count} dialogOpen=${String(postClick.dialogOpen)}`
  );
};

const openTagItems = async (
  page: Page
): Promise<
  readonly {
    readonly hasSvg: boolean;
    readonly height: number;
    readonly label: string;
    readonly selected: boolean;
    readonly text: string;
  }[]
> =>
  await page.evaluate(() => {
    const pop = [...document.querySelectorAll<HTMLElement>("[popover]")].find(
      (el) => el.matches(":popover-open")
    );

    if (pop === undefined) {
      return [];
    }

    return [...pop.querySelectorAll<HTMLElement>("[role='option']")].map(
      (el) => ({
        hasSvg: el.querySelector("svg") !== null,
        height: el.getBoundingClientRect().height,
        label: el.getAttribute("aria-label") ?? "",
        selected: Object.hasOwn(el.dataset, "selected"),
        text: (el.textContent ?? "").trim(),
      })
    );
  });

const checkTagReopen = async (
  page: Page,
  base: string,
  config: WidthConfig
): Promise<void> => {
  await page.goto(`${base}/tasks/new`);
  await waitText(page, "New Task");
  await page.waitForTimeout(400);
  await page.getByLabel("Task Title", { exact: true }).fill("Audit tag reopen");
  await page.getByLabel("Category Tag", { exact: true }).click();
  await page.getByLabel("Category Tag AuditCore", { exact: true }).waitFor();
  await page.getByLabel("Category Tag AuditCore", { exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByLabel("Category Tag", { exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByLabel("Search tags", { exact: true }).fill("PartA");
  await page.waitForTimeout(500);

  const typedItems = await openTagItems(page);

  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.getByLabel("Category Tag", { exact: true }).click();
  await page.waitForTimeout(500);

  const reopenedItems = await openTagItems(page);

  const inputValue = await page
    .getByLabel("Search tags", { exact: true })
    .inputValue()
    .catch(() => "?");

  await shot(
    page,
    config,
    "popover-tag-reopen",
    "Composer dialog open with the tag popover reopened after typing a query without picking, listing every saved tag with the selected tag checked.",
    false
  );

  const savedTags = ["AuditCore", "AuditLayout", "Platform"];

  const typedFiltered = !typedItems.some((item) => item.text === "AuditLayout");

  const allSaved = savedTags.every((tag) =>
    reopenedItems.some((item) => item.text === tag)
  );

  const coreSelected = reopenedItems.some(
    (item) => item.text === "AuditCore" && item.selected
  );

  const noUseRow = !reopenedItems.some((item) =>
    item.label.startsWith("+ Use")
  );

  const queryCleared = inputValue === "";

  const useItem = typedItems.find((item) => item.label.startsWith("+ Use"));

  recordCheck(
    `popa-${config.token}-tag-use-row`,
    useItem !== undefined &&
      useItem.hasSvg &&
      approx(useItem.height, 36, 1) &&
      useItem.text.startsWith("Use"),
    `use=${JSON.stringify(useItem)}`
  );
  recordCheck(
    `popa-${config.token}-tag-h-reopen-lists-all`,
    typedFiltered && allSaved && coreSelected && noUseRow && queryCleared,
    `typedFiltered=${String(typedFiltered)} allSaved=${String(allSaved)} coreSelected=${String(coreSelected)} noUseRow=${String(noUseRow)} queryCleared=${String(queryCleared)} input=${JSON.stringify(inputValue)} reopened=${reopenedItems.map((item) => `${item.text}${item.selected ? "*" : ""}`).join(",")}`
  );

  const tagField = page.getByLabel("Search tags", { exact: true });

  await tagField.pressSequentially("Pa");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(500);

  const erasedItems = await openTagItems(page);

  const erasedKeepsTag = erasedItems.some(
    (item) => item.text === "AuditCore" && item.selected
  );

  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);

  const erasedField = await tagField.inputValue();

  recordCheck(
    `popa-${config.token}-tag-erase-search-keeps-tag`,
    erasedKeepsTag && erasedField === "AuditCore",
    `selected=${String(erasedKeepsTag)} field=${JSON.stringify(erasedField)} items=${erasedItems.length}`
  );

  await page.getByLabel("Category Tag Clear", { exact: true }).click();
  await page.waitForTimeout(500);

  const clearedField = await tagField.inputValue();
  const clearedPlaceholder = await tagField.getAttribute("placeholder");

  const dialogOpen = await page
    .locator("#task-composer-dialog[open]")
    .isVisible();

  recordCheck(
    `popa-${config.token}-tag-clear`,
    clearedField === "" && clearedPlaceholder === "General" && dialogOpen,
    `field=${JSON.stringify(clearedField)} placeholder=${JSON.stringify(clearedPlaceholder)} dialogOpen=${String(dialogOpen)}`
  );
  await shot(
    page,
    config,
    "popover-tag-cleared",
    "Composer dialog after clearing the tag, the tag field empty with a muted General placeholder.",
    false
  );
};

const dueLayoutInPage = () => {
  const found = [...document.querySelectorAll<HTMLElement>("[popover]")].find(
    (el) => el.matches(":popover-open")
  );

  const pos = found ?? document.body;

  const popup = pos.firstElementChild ?? pos;

  const heading = [...pos.querySelectorAll("h2")].find(
    (el) => (el.textContent ?? "").trim() === "Due date"
  );

  const named = {
    grid: pos.querySelector("table"),
    heading,
    prev: pos.querySelector('[aria-label="Previous month"]'),
    time: document.querySelector('[aria-label="Due time"]'),
  };

  const rects: Record<
    string,
    {
      readonly bottom: number;
      readonly left: number;
      readonly right: number;
      readonly top: number;
    } | null
  > = {};

  for (const [name, el] of Object.entries(named)) {
    if (el === null || el === undefined) {
      rects[name] = null;
    } else {
      const r = el.getBoundingClientRect();

      rects[name] = {
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        top: r.top,
      };
    }
  }

  const popupStyle = getComputedStyle(popup);

  const radii = [
    popupStyle.borderTopLeftRadius,
    popupStyle.borderTopRightRadius,
    popupStyle.borderBottomLeftRadius,
    popupStyle.borderBottomRightRadius,
  ];

  const posBg = getComputedStyle(pos).backgroundColor;

  let headings = 0;

  for (const el of document.querySelectorAll("*")) {
    if (
      (el.textContent ?? "").trim() !== "Due date" ||
      el.children.length > 0
    ) {
      continue;
    }

    const r = el.getBoundingClientRect();

    if (r.width === 0 || !el.checkVisibility()) {
      continue;
    }

    if (getComputedStyle(el).visibility !== "visible") {
      continue;
    }

    headings += 1;
  }

  return {
    grid: rects.grid ?? null,
    heading: rects.heading ?? null,
    headings,
    posBg,
    prev: rects.prev ?? null,
    radii,
    time: rects.time ?? null,
  };
};

const checkDuePopoverLayout = async (
  page: Page,
  config: WidthConfig
): Promise<void> => {
  const result = await page.evaluate(dueLayoutInPage);

  const aligned =
    result.grid !== null &&
    result.prev !== null &&
    result.time !== null &&
    Math.abs(result.grid.left - result.prev.left) <= 2 &&
    Math.abs(result.time.left - result.grid.left) <= 2;

  const rounded =
    result.radii.length === 4 &&
    result.radii.every(
      (radius) => radius === result.radii[0] && radius !== "0px"
    );

  const posClear = result.posBg === "rgba(0, 0, 0, 0)";

  recordCheck(
    `popa-${config.token}-due-h-layout`,
    aligned && result.headings === 1 && rounded && posClear,
    `aligned=${String(aligned)} headings=${result.headings} rounded=${String(rounded)} radii=${result.radii.join("/")} posClear=${String(posClear)} prevLeft=${result.prev?.left ?? "?"} gridLeft=${result.grid?.left ?? "?"} timeLeft=${result.time?.left ?? "?"}`
  );
};

interface ShadcnRect {
  readonly bottom: number;
  readonly left: number;
  readonly top: number;
}

interface ShadcnRects {
  dueField: ShadcnRect | null;
  fieldGroup: ShadcnRect | null;
  popupRect: ShadcnRect | null;
}

const shadcnMetricsInPage = () => {
  const tokens: Record<string, string> = {};

  for (const name of ["--border", "--input", "--ring"]) {
    const probe = document.createElement("span");
    probe.style.borderColor = `var(${name})`;
    document.body.append(probe);
    tokens[name] = getComputedStyle(probe).borderTopColor;
    probe.remove();
  }

  const positioner = [
    ...document.querySelectorAll<HTMLElement>("[popover]"),
  ].find((el) => el.matches(":popover-open"));

  const popup = positioner?.firstElementChild ?? null;

  const posStyle =
    positioner === undefined ? null : getComputedStyle(positioner);

  const tagInput = document.querySelector('[aria-label="Search tags"]');
  const dueField = document.querySelector("#due-date-input");

  const namedEls = [
    ["due", dueField],
    ["priority", document.querySelector("#draft-priority-select")],
    ["tagGroup", tagInput?.parentElement ?? null],
    ["title", document.querySelector("#draft-title-input")],
    ["popup", popup],
  ] as const;

  const colors: Record<string, string | null> = {};

  for (const [key, el] of namedEls) {
    colors[key] = el === null ? null : getComputedStyle(el).borderTopColor;
  }

  const rectEls = [
    ["dueField", dueField],
    ["fieldGroup", document.querySelector('[id$="-field"]')],
    ["popupRect", popup],
  ] as const;

  const rects: ShadcnRects = {
    dueField: null,
    fieldGroup: null,
    popupRect: null,
  };

  for (const [key, el] of rectEls) {
    const r = el?.getBoundingClientRect() ?? null;
    rects[key] =
      r === null ? null : { bottom: r.bottom, left: r.left, top: r.top };
  }

  return {
    border: tokens["--border"],
    dueField: rects.dueField,
    fieldGroup: rects.fieldGroup,
    input: tokens["--input"],
    inputs: {
      due: colors.due,
      priority: colors.priority,
      tagGroup: colors.tagGroup,
      title: colors.title,
    },
    popupBorder: colors.popup,
    popupRect: rects.popupRect,
    posBg: posStyle?.backgroundColor ?? null,
    posBorderWidth: posStyle?.borderTopWidth ?? null,
    ring: tokens["--ring"],
    tagPlaceholder:
      tagInput instanceof HTMLInputElement
        ? tagInput.getAttribute("placeholder")
        : null,
    tagValue: tagInput instanceof HTMLInputElement ? tagInput.value : null,
  };
};

const dueTextsInPage = () => {
  let dueTexts = 0;

  for (const el of document.querySelectorAll("*")) {
    if (
      (el.textContent ?? "").trim() !== "Due date" ||
      el.children.length > 0
    ) {
      continue;
    }

    const r = el.getBoundingClientRect();

    if (r.width === 0 || !el.checkVisibility()) {
      continue;
    }

    if (getComputedStyle(el).visibility !== "visible") {
      continue;
    }

    dueTexts += 1;
  }

  return dueTexts;
};

const dueLabelInPage = () => {
  const dueLabel = document.querySelector('label[for="due-date-input"]');

  if (dueLabel === null) {
    return { hit: false, overlap: -1, visible: false };
  }

  const r = dueLabel.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const hitEl = document.elementFromPoint(cx, cy);
  const caret = document.caretPositionFromPoint(cx, cy);

  const hit =
    (hitEl === dueLabel || dueLabel.contains(hitEl)) &&
    (caret?.offsetNode.nodeValue?.includes("Due date") ?? true);

  const positioner = [
    ...document.querySelectorAll<HTMLElement>("[popover]"),
  ].find((el) => el.matches(":popover-open"));

  const popupRect =
    positioner?.firstElementChild?.getBoundingClientRect() ?? null;

  let overlap = 0;

  if (popupRect !== null) {
    const ox = Math.max(
      0,
      Math.min(r.right, popupRect.right) - Math.max(r.left, popupRect.left)
    );

    const oy = Math.max(
      0,
      Math.min(r.bottom, popupRect.bottom) - Math.max(r.top, popupRect.top)
    );

    overlap = Math.round((ox * oy * 100) / Math.max(1, r.width * r.height));
  }

  return {
    hit,
    overlap,
    visible:
      dueLabel.checkVisibility() &&
      getComputedStyle(dueLabel).visibility === "visible",
  };
};

const checkShadcnBase = async (
  page: Page,
  config: WidthConfig,
  kind: PartAKind
): Promise<void> => {
  const result = await page.evaluate(shadcnMetricsInPage);
  const dueTexts = kind === "due" ? await page.evaluate(dueTextsInPage) : 0;

  const dueLabelInfo =
    kind === "due"
      ? await page.evaluate(dueLabelInPage)
      : { hit: false, overlap: -1, visible: false };

  const prefix = `shadcn-${config.token}-${kind}`;

  const fixedInputs = [
    result.inputs.due,
    result.inputs.priority,
    result.inputs.title,
  ];

  recordCheck(
    `${prefix}-border-token`,
    result.popupBorder === result.border &&
      fixedInputs.every((color) => color === result.input) &&
      (result.inputs.tagGroup === result.input ||
        result.inputs.tagGroup === result.ring),
    `popup=${result.popupBorder} border=${result.border} inputs=${JSON.stringify(result.inputs)} input=${result.input} ring=${result.ring}`
  );
  recordCheck(
    `${prefix}-positioner-clear`,
    result.posBg === "rgba(0, 0, 0, 0)" && result.posBorderWidth === "0px",
    `posBg=${result.posBg} posBorderWidth=${result.posBorderWidth}`
  );

  if (kind === "due") {
    const anchored =
      result.popupRect !== null &&
      result.dueField !== null &&
      Math.abs(result.popupRect.left - result.dueField.left) <= 2 &&
      (Math.abs(result.popupRect.top - result.dueField.bottom) <= 8 ||
        Math.abs(result.popupRect.bottom - result.dueField.top) <= 8 ||
        (result.fieldGroup !== null &&
          Math.abs(result.popupRect.bottom - result.fieldGroup.top) <= 8));

    recordCheck(
      `shadcn-${config.token}-due-anchor`,
      anchored,
      `popup=${JSON.stringify(result.popupRect)} field=${JSON.stringify(result.dueField)} group=${JSON.stringify(result.fieldGroup)}`
    );
    recordCheck(
      `shadcn-${config.token}-due-label-visible`,
      dueLabelInfo.visible &&
        dueLabelInfo.hit &&
        dueLabelInfo.overlap === 0 &&
        dueTexts === 1,
      `visible=${String(dueLabelInfo.visible)} hit=${String(dueLabelInfo.hit)} overlapPct=${dueLabelInfo.overlap} dueTexts=${dueTexts}`
    );
  }

  if (kind === "tag") {
    recordCheck(
      `shadcn-${config.token}-tag-placeholder`,
      result.tagValue === "" &&
        result.tagPlaceholder !== null &&
        result.tagPlaceholder.trim() !== "",
      `value=${JSON.stringify(result.tagValue)} placeholder=${JSON.stringify(result.tagPlaceholder)}`
    );
  }
};

const runPartAPicker = async (
  page: Page,
  base: string,
  config: WidthConfig,
  kind: PartAKind
): Promise<void> => {
  const prefix = `popa-${config.token}-${kind}`;

  await openPartAPicker(page, base, kind);
  const opened = await popupState(page);

  recordCheck(
    `${prefix}-a-hit`,
    opened.count === 1 && opened.hit,
    `popovers=${opened.count} hit=${String(opened.hit)}`
  );
  recordCheck(
    `${prefix}-b-viewport`,
    opened.count === 1 &&
      opened.rect !== null &&
      opened.rect.left >= -0.5 &&
      opened.rect.top >= -0.5 &&
      opened.rect.right <= opened.vw + 0.5 &&
      opened.rect.bottom <= opened.vh + 0.5,
    `rect=${JSON.stringify(opened.rect)} vw=${opened.vw} vh=${opened.vh}`
  );
  await shot(
    page,
    config,
    `popover-${kind}-open`,
    `Composer dialog open with the ${kind} picker as an anchored popover in the top layer.`,
    false
  );

  if (kind === "due") {
    await checkDuePopoverLayout(page, config);
  }

  await checkShadcnBase(page, config, kind);
  await checkPopoverGrouped(page, prefix, kind);

  const outside = await tabThroughDialog(page, 14, "");

  const endFocus = await page.evaluate(() => {
    const ae = document.activeElement;
    const dialog = document.querySelector("#task-composer-dialog");

    return ae !== null && dialog !== null && dialog.contains(ae);
  });

  recordCheck(
    `${prefix}-f-tab-trap`,
    outside === "" && endFocus,
    `outside=${outside} endInDialog=${String(endFocus)}`
  );
  await runPartAScroll(page, base, config, kind, prefix);
  await openPartAPicker(page, base, kind);
  const preEscape = await popupState(page);

  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const postEscape = await popupState(page);

  recordCheck(
    `${prefix}-c-escape`,
    preEscape.count === 1 && postEscape.count === 0 && postEscape.dialogOpen,
    `pre=${preEscape.count} post=${postEscape.count} dialogOpen=${String(postEscape.dialogOpen)}`
  );
  await runPartAClick(page, base, kind, prefix);
  await openPartAPicker(page, base, kind);
  const prePick = await popupState(page);
  const picked = await pickPartAValue(page, kind);
  const postPick = await popupState(page);

  recordCheck(
    `${prefix}-e-pick`,
    prePick.count === 1 && picked.pass && postPick.dialogOpen,
    `pre=${prePick.count} ${picked.detail} dialogOpen=${String(postPick.dialogOpen)}`
  );

  if (kind === "tag") {
    await checkTagReopen(page, base, config);
  }
};

const runPartAPickersAt = async (
  page: Page,
  base: string,
  config: WidthConfig,
  index: number
): Promise<void> => {
  const kind = partAKinds[index];

  if (kind === undefined) {
    return;
  }

  await runPartAPicker(page, base, config, kind);
  await runPartAPickersAt(page, base, config, index + 1);
};

const runPartAConfig = async (
  browser: Browser,
  base: string,
  config: WidthConfig
): Promise<void> => {
  const context = await newContext(browser, config, "light");
  const page = await context.newPage();

  page.setDefaultTimeout(15_000);
  attachErrorLog(page);

  try {
    await page.goto(base);
    await signIn(page, password);
    await waitDashboard(page);
    await runPartAPickersAt(page, base, config, 0);
  } catch (error) {
    const message = `${config.token} popa: ${String(error)}`;

    failures.push(message);
    console.error(message);
  } finally {
    await context.close();
  }
};

const runPartAConfigsAt = async (
  browser: Browser,
  base: string,
  index: number
): Promise<void> => {
  const config = partAConfigs[index];

  if (config === undefined) {
    return;
  }

  await runPartAConfig(browser, base, config);
  await runPartAConfigsAt(browser, base, index + 1);
};

const runPartA = (browser: Browser, base: string): Promise<void> =>
  runPartAConfigsAt(browser, base, 0);

const runShortDue = async (browser: Browser, base: string): Promise<void> => {
  const config: WidthConfig = {
    coarse: false,
    height: 640,
    token: "320short",
    width: 320,
  };

  const context = await newContext(browser, config, "light");
  const page = await context.newPage();

  page.setDefaultTimeout(15_000);
  attachErrorLog(page);

  try {
    await page.goto(base);
    await signIn(page, password);
    await waitDashboard(page);
    await page.goto(`${base}/tasks/new`);
    await waitText(page, "New Task");
    await page.getByLabel("Due date", { exact: true }).click();
    await page.getByLabel("Due date Done", { exact: true }).waitFor();
    await page.waitForTimeout(400);

    const result = await page.evaluate(() => {
      const done = document.querySelector('[aria-label="Due date Done"]');

      if (done === null) {
        return { detail: "done missing", pass: false };
      }

      done.scrollIntoView({ block: "nearest" });
      const rect = done.getBoundingClientRect();

      const hit = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      );

      const pass =
        rect.bottom <= innerHeight + 0.5 &&
        rect.top >= -0.5 &&
        (hit === done || done.contains(hit));

      return {
        detail: `done rect ${rect.left.toFixed(0)},${rect.top.toFixed(0)}-${rect.right.toFixed(0)},${rect.bottom.toFixed(0)} vh=${innerHeight} hit=${hit?.tagName ?? "?"}#${hit?.id ?? ""}`,
        pass,
      };
    });

    recordCheck("sheet-due-short-320", result.pass, result.detail);
    await shot(
      page,
      config,
      "due-sheet-320x640",
      "Due sheet at 320x640 with the footer Done action reachable inside the viewport.",
      false
    );
  } catch (error) {
    const message = `320short due: ${String(error)}`;

    failures.push(message);
    console.error(message);
  } finally {
    await context.close();
  }
};

const runAllWidths = async (
  browser: Browser,
  base: string,
  index: number
): Promise<void> => {
  const config = widths[index];

  if (config === undefined) {
    return;
  }

  await runWidth(browser, base, config);
  await runAllWidths(browser, base, index + 1);
};

rmSync(outputDir, { force: true, recursive: true });

mkdirSync(outputDir, { recursive: true });

const stackScript = path.join(root, "packages/verify/src/stack.ts");

const stackDown = async (): Promise<void> => {
  await $`bun ${stackScript} down ${run}`.cwd(root).nothrow().quiet();
};

if (existsSync(stateFile)) {
  await stackDown();
}

const up = await $`bun ${stackScript} up ${run}`.cwd(root).nothrow().quiet();

if (!up.stdout.toString().includes("READY")) {
  console.error(up.stdout.toString());
  console.error(up.stderr.toString());
  process.exit(1);
}

console.log(up.stdout.toString().trim());

const stateExit = Schema.decodeUnknownExit(Schema.fromJsonString(StateSchema))(
  await Bun.file(stateFile).text()
);

if (!Exit.isSuccess(stateExit)) {
  console.error(`Invalid state for run "${run}"`);
  await stackDown();
  process.exit(1);
}

const base = `http://127.0.0.1:${stateExit.value.webPort}`;

const executablePath = process.env.VERIFY_BROWSER;

const browser = await chromium.launch(
  executablePath === undefined ? {} : { executablePath }
);

try {
  await seed(browser, base);

  await runAllWidths(browser, base, 0);

  const dark390 = widths.find((config) => config.token === "390");
  const dark1440 = widths.find((config) => config.token === "1440");

  if (dark390 !== undefined) {
    await runDark(browser, base, dark390);
  }

  if (dark1440 !== undefined) {
    await runDark(browser, base, dark1440);
  }

  await runPartA(browser, base);
  await runShortDue(browser, base);
} finally {
  await browser.close();
  await stackDown();
}

const count = (pick: (entry: ShotFindings) => readonly unknown[]): number =>
  shotFindings.reduce((total, entry) => total + pick(entry).length, 0);

const summary = {
  checksFailed: defectChecks.filter((check) => !check.pass).length,
  checksPassed: defectChecks.filter((check) => check.pass).length,
  clippedText: count((entry) => entry.clippedText),
  consoleErrors: count((entry) => entry.consoleErrors),
  failures,
  horizontalScrollShots: shotFindings.filter((entry) => entry.horizontalScroll)
    .length,
  overlaps: count((entry) => entry.overlaps),
  rightEdgeCrossers: count((entry) => entry.rightEdgeCrossers),
  shots: shotFindings.length,
  tapTargetExemptions: count((entry) => entry.tapTargetExemptions),
  tapTargetsUnder44: count((entry) => entry.tapTargetsUnder44),
};

await Bun.write(
  path.join(outputDir, "findings.json"),
  JSON.stringify(
    { defectChecks, shots: shotFindings, summary, unreachable },
    null,
    2
  )
);

const unreachableRows = unreachable.flatMap((entry) => [
  `| — | all widths | ${entry.state} | Not captured. ${entry.reason} |`,
]);

const indexLines = [
  "# UI audit screenshots",
  "",
  "Web only. Each file is one screenshot from `bun packages/verify/src/ui-audit.ts ui-audit`. Widths are 320x700, 390x844, 768x1024, 1024x768 coarse pointer, and 1440x900. Dark shots use the dark token suffix and emulate prefers-color-scheme dark, which the web entry turns into the dark class on the root element.",
  "",
  "Seeded tasks: a High task tagged AuditCore toggled done, a Normal task tagged AuditLayout, a Low task with a very long title tagged AuditCore, a High task tagged Platform, and a task tagged AuditDue with due date 2027-01-15 at 09:05 set through the due picker. The composer is reached at the /tasks/new route.",
  "",
  "| File | Width | State | What a correct screen should show |",
  "| --- | --- | --- | --- |",
  ...shotRecords.map(
    (record) =>
      `| ${record.file} | ${record.token} ${record.width}x${record.height} | ${record.state} | ${record.description} |`
  ),
  ...unreachableRows,
  "",
  `Capture failures: ${failures.length === 0 ? "none" : failures.join("; ")}`,
  "",
  `Defect checks passed: ${summary.checksPassed}, failed: ${summary.checksFailed}.`,
  "",
  `Tap targets under 44px inside a calendar grid are exempt (recorded as tapTargetExemptions in findings.json, currently ${summary.tapTargetExemptions}); every other named control must be at least 44px at widths up to 430.`,
  "",
  ...defectChecks.flatMap((check) =>
    check.pass ? [] : [`- FAILED ${check.name}: ${check.detail}`]
  ),
  "",
];

await Bun.write(path.join(outputDir, "index.md"), indexLines.join("\n"));

console.log(
  `audit done: ${shotRecords.length} shots, ${failures.length} failure(s), findings at ${path.join(outputDir, "findings.json")}`
);

process.exit(failures.length === 0 ? 0 : 1);
