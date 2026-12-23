import { existsSync } from "node:fs";

import { chromium } from "playwright-core";
import type { Locator } from "playwright-core";

import type { Driver, RunPorts, TargetValue } from "../journey.ts";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const locatorCentres = async (locator: Locator): Promise<number[]> => {
  const boxes = await Promise.all(
    Array.from({ length: await locator.count() }, async (_, index) => {
      const box = await locator.nth(index).boundingBox();

      return box === null ? null : box.x + box.width / 2;
    })
  );

  return boxes.filter((centre): centre is number => centre !== null);
};

export const createWebDriver = async ({
  webPort,
}: RunPorts): Promise<Driver> => {
  const base = `http://127.0.0.1:${webPort}`;

  const executablePath = process.env.VERIFY_BROWSER;

  if (executablePath === undefined && !existsSync(chromium.executablePath())) {
    fail(
      "No Playwright Chromium. Set VERIFY_BROWSER=/usr/bin/chromium or run: bunx playwright-core install chromium"
    );
  }

  const browser = await chromium.launch(
    executablePath === undefined ? {} : { executablePath }
  );

  const page = await browser.newPage({
    timezoneId: "Asia/Jakarta",
    viewport: {
      height: Number(process.env.VERIFY_HEIGHT ?? 900),
      width: Number(process.env.VERIFY_WIDTH ?? 1280),
    },
  });

  const consoleErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    consoleErrors.push(error.message);
  });

  const locate = (target: TargetValue): Locator =>
    target.label === undefined
      ? page.getByText(target.text ?? "", { exact: true })
      : page.getByLabel(target.label, { exact: true });

  return {
    back: async () => {
      await page.goBack();

      return `url ${new URL(page.url()).pathname}`;
    },
    click: async (target) => {
      await locate(target).click({ timeout: 10_000 });
    },
    close: async () => {
      await browser.close();
    },
    dismiss: async () => {
      await page.keyboard.press("Escape");

      return "dismissed";
    },
    errors: () => Promise.resolve([...consoleErrors]),
    expect: async (target, has) => {
      const locator = locate(target);

      await locator.first().waitFor({ state: "visible", timeout: 10_000 });

      if (has !== undefined) {
        const matched = locator.filter({ hasText: has }).first();

        await matched.waitFor({ state: "visible", timeout: 10_000 });

        return `text "${(await matched.textContent()) ?? ""}"`;
      }

      return "visible";
    },
    expectCalendarColumns: async () => {
      const headers = page.locator('table[role="grid"] thead th');

      await headers.first().waitFor({ state: "visible", timeout: 10_000 });

      const days = page
        .locator('table[role="grid"] tbody tr')
        .first()
        .locator("button");

      const headerCentres = await locatorCentres(headers);
      const dayCentres = await locatorCentres(days);

      if (headerCentres.length !== 7 || dayCentres.length !== 7) {
        throw new Error(
          `Calendar columns ${headerCentres.length} weekdays and ${dayCentres.length} days, want 7 each`
        );
      }

      const gridBox = await page.locator('table[role="grid"]').boundingBox();

      if (gridBox === null) {
        throw new Error("Calendar grid has no box");
      }

      const trackWidth = gridBox.width / 7;

      const offsets = headerCentres.map((centre, index) => {
        const trackCentre = gridBox.x + trackWidth * (index + 0.5);
        const dayCentre = dayCentres[index] ?? centre;

        return Math.max(
          Math.abs(centre - trackCentre),
          Math.abs(dayCentre - trackCentre)
        );
      });

      const maxOffset = Math.max(...offsets);

      if (maxOffset > 4) {
        throw new Error(
          `Calendar column offsets ${offsets.map((offset) => offset.toFixed(1)).join(",")}px, want at most 4px`
        );
      }

      return `calendar columns max offset ${maxOffset.toFixed(1)}px`;
    },
    expectCentered: async (target) => {
      const locator = locate(target).first();

      await locator.waitFor({ state: "visible", timeout: 10_000 });

      const centres = await locator.evaluate((el) => {
        const box = el.getBoundingClientRect();

        const range = document.createRange();

        range.selectNodeContents(el);

        const [text] = range.getClientRects();

        if (text === undefined) {
          return null;
        }

        return {
          boxCentre: box.top + box.height / 2,
          textCentre: text.top + text.height / 2,
        };
      });

      if (centres === null) {
        throw new Error(`No text in ${JSON.stringify(target)}`);
      }

      const offset = Math.abs(centres.textCentre - centres.boxCentre);

      if (offset > 3) {
        throw new Error(
          `Text centre offset ${offset.toFixed(1)}px in ${JSON.stringify(target)}, want at most 3px`
        );
      }

      return `centred offset ${offset.toFixed(1)}px`;
    },
    expectComposerDialog: async () => {
      const state = await page.evaluate(() => {
        const dialog = document.querySelector("dialog#task-composer-dialog");

        return {
          behind: (document.body.textContent ?? "").includes("+ New Task"),
          open: dialog?.hasAttribute("open") ?? false,
        };
      });

      if (!state.open || !state.behind) {
        throw new Error(
          `Composer is not a dialog over the task list: ${JSON.stringify(state)}`
        );
      }

      return "dialog open over tasks";
    },
    expectFullWidth: async (target) => {
      await locate(target)
        .first()
        .waitFor({ state: "visible", timeout: 10_000 });

      const sheet = page.locator('dialog[data-presentation="sheet"][open]');

      if ((await sheet.count()) === 0) {
        return "no sheet";
      }

      const box = await sheet.boundingBox();

      const viewportWidth = page.viewportSize()?.width ?? 0;

      const want = Math.min(viewportWidth, 640);

      if (
        box === null ||
        Math.abs(box.width - want) > 1 ||
        Math.abs(box.x - (viewportWidth - want) / 2) > 1
      ) {
        throw new Error(
          `Sheet bounds ${box === null ? "none" : `[${box.x},${box.x + box.width}]`}, want width ${want} centred in ${viewportWidth}`
        );
      }

      return `sheet width ${want}`;
    },
    expectMinHeight: async (target, dp) => {
      const locator = locate(target).first();

      await locator.waitFor({ state: "visible", timeout: 10_000 });

      const box = await locator.boundingBox();

      if (box === null || box.height < dp - 0.5) {
        throw new Error(
          `Height ${box?.height ?? 0}px for ${JSON.stringify(target)}, want at least ${dp}px`
        );
      }

      return `height ${box.height.toFixed(1)}px`;
    },
    expectThumbInside: async (target) => {
      const locator = locate(target).first();

      await locator.waitFor({ state: "visible", timeout: 10_000 });

      const result = await locator.evaluate((el) => {
        const box = el.getBoundingClientRect();

        const spans = [...el.querySelectorAll("span")].map((span) => {
          const rect = span.getBoundingClientRect();

          return {
            right: rect.right - box.right,
            width: rect.width,
          };
        });

        const thumb = spans.at(-1);

        return {
          margin: thumb === undefined ? -1 : -thumb.right,
          thumbWidth: thumb?.width ?? 0,
        };
      });

      if (result.thumbWidth <= 0 || result.margin < 1) {
        throw new Error(
          `Switch thumb margin ${result.margin.toFixed(1)}px in ${JSON.stringify(target)}, want at least 1px inside the track`
        );
      }

      return `thumb inside by ${result.margin.toFixed(1)}px`;
    },
    expectGone: async (target) => {
      await locate(target).waitFor({ state: "hidden", timeout: 10_000 });
    },
    fill: async (target, value) => {
      await locate(target).fill(value, { timeout: 10_000 });
    },
    foreground: () => {
      const current = page.url();

      if (!current.startsWith(base)) {
        throw new Error(`Page not on app origin: ${current}`);
      }

      return Promise.resolve(`url ${new URL(current).pathname}`);
    },
    goto: async (path) => {
      await page.goto(`${base}${path}`);
    },
    reload: async () => {
      await page.reload();
    },
    shot: async (file) => {
      await page.screenshot({ fullPage: true, path: file });
    },
    url: async (path) => {
      await page.waitForFunction(
        (want) => globalThis.location.pathname === want,
        path,
        { timeout: 10_000 }
      );

      return `url ${new URL(page.url()).pathname}`;
    },
  };
};
