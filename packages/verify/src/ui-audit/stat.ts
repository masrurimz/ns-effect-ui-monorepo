import type { Page } from "playwright-core";

import { recordCheck } from "./shared.ts";

export const checkStatColumnEdges = async (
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

export const checkStatType = async (
  page: Page,
  token: string
): Promise<void> => {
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

export const checkStatCards = async (
  page: Page,
  token: string
): Promise<void> => {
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
