import { existsSync } from "node:fs";

import { chromium, firefox, webkit } from "playwright-core";
import type { Browser, Page } from "playwright-core";

const engines = { chromium, firefox, webkit };

type Engine = keyof typeof engines;

const isEngine = (value: string): value is Engine =>
  Object.hasOwn(engines, value);

const requested = process.env.VERIFY_ENGINE ?? "chromium";

if (!isEngine(requested)) {
  console.error(
    `Unknown VERIFY_ENGINE "${requested}". Use one of: ${Object.keys(engines).join(", ")}`
  );

  process.exit(1);
}

const engine: Engine = requested;

export const launchBrowser = async (): Promise<Browser> => {
  const executablePath = process.env.VERIFY_BROWSER;

  if (
    executablePath === undefined &&
    !existsSync(engines[engine].executablePath())
  ) {
    console.error(
      `No Playwright ${engine}. Run: bunx playwright-core install ${engine}, or set VERIFY_BROWSER to a Chromium you have.`
    );

    process.exit(1);
  }

  return await engines[engine].launch(
    executablePath === undefined ? {} : { executablePath }
  );
};

export const waitForSettledAnimations = async (page: Page): Promise<void> => {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => {
      if (animation.playState !== "running") {
        return true;
      }

      if (animation.timeline !== document.timeline) {
        return true;
      }

      return animation.effect?.getComputedTiming().iterations === Infinity;
    })
  );
};
