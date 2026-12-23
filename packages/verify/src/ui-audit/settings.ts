import type { Page } from "playwright-core";

import { recordCheck } from "./shared.ts";

/* oxlint-disable eslint/complexity -- rendered-page audit branches on heading, hairline and switch measurements in one DOM snapshot */
export const checkSettings = async (
  page: Page,
  token: string
): Promise<void> => {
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
