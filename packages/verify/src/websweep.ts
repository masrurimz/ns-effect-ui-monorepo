import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Exit, Schema } from "effect";
import type { Page } from "playwright-core";

import { launchBrowser, waitForSettledAnimations } from "./browser.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const run = process.argv[2] ?? "websweep";

const stateFile = path.join(root, ".verify", run, "state.json");

const outputDir = path.join(root, "artifacts", "verify", "websweep");

const widths = [390, 820, 1440] as const;

const pages = [
  "/",
  "/tasks/today",
  "/tasks/upcoming",
  "/tasks/all",
  "/tasks/done",
  "/charts/bars",
  "/charts/lines",
  "/charts/shares",
  "/projects",
  "/projects/new",
  "/members/people",
  "/members/invites",
  "/settings",
  "/account",
  "/account/spaces",
  "/account/alerts",
  "/account/look",
  "/account/security/sign-in",
  "/account/security/devices",
];

const projectPages = [
  "overview",
  "plan/board",
  "plan/timeline",
  "money/summary",
  "money/invoices",
  "money/reports/monthly",
  "money/reports/suppliers",
  "team",
  "files",
];

const StateSchema = Schema.Struct({ webPort: Schema.Int });

const failures: string[] = [];

const pageProblems = async (page: Page): Promise<readonly string[]> =>
  await page.evaluate(() => {
    const problems: string[] = [];
    const tolerance = 1;

    const sideways = document.documentElement.scrollWidth;

    if (sideways > innerWidth + tolerance) {
      problems.push(
        `page scrolls sideways (${sideways}px in a ${innerWidth}px viewport)`
      );
    }

    const dialog = document.querySelector("dialog[open]");

    const scope: ParentNode = dialog ?? document.body;

    const controls =
      "a[href], button, input, select, textarea, [role='option']";

    const popover = [...document.querySelectorAll(":popover-open")].findLast(
      (layer) => layer.querySelector(controls) !== null
    );

    const coverScope: ParentNode =
      (dialog === null || dialog.contains(popover ?? null) ? popover : null) ??
      dialog ??
      document.body;

    const shown = (el: Element, within: ParentNode): boolean => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);

      return (
        within.contains(el) &&
        rect.width > tolerance &&
        rect.height > tolerance &&
        rect.right > 0 &&
        rect.left < innerWidth &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    };

    const cutText = (): void => {
      for (const el of scope.querySelectorAll("*")) {
        if (el.children.length > 0) {
          continue;
        }

        const text = el.textContent?.trim() ?? "";

        if (
          text === "" ||
          !shown(el, scope) ||
          el.scrollWidth <= el.clientWidth + tolerance
        ) {
          continue;
        }

        let parent = el.parentElement;
        let scrolls = false;

        while (parent !== null && parent !== scope) {
          const overflow = getComputedStyle(parent).overflowX;

          if (
            (overflow === "auto" || overflow === "scroll") &&
            parent.scrollWidth > parent.clientWidth + tolerance
          ) {
            scrolls = true;
            break;
          }

          parent = parent.parentElement;
        }

        if (!scrolls) {
          problems.push(`text cut off: "${text.slice(0, 40)}"`);
        }
      }
    };

    const covered = (): void => {
      for (const el of coverScope.querySelectorAll(controls)) {
        if (
          !shown(el, coverScope) ||
          el.hasAttribute("disabled") ||
          el.closest("[inert]") !== null
        ) {
          continue;
        }

        el.scrollIntoView({ behavior: "instant", block: "center" });

        const rect = el.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        if (
          centerX < 0 ||
          centerY < 0 ||
          centerX > innerWidth ||
          centerY > innerHeight ||
          getComputedStyle(el).pointerEvents === "none"
        ) {
          continue;
        }

        const hit = document.elementFromPoint(centerX, centerY);

        if (
          hit === null ||
          hit === el ||
          el.contains(hit) ||
          hit.contains(el)
        ) {
          continue;
        }

        const label = (el.getAttribute("aria-label") ?? el.textContent ?? "")
          .trim()
          .slice(0, 40);

        problems.push(
          `covered ${el.tagName.toLowerCase()} "${label}" (hit <${hit.tagName.toLowerCase()}>)`
        );
      }
    };

    const misplacedFormButton = (): void => {
      const actions = document.querySelector(
        "[data-form-actions]:popover-open"
      );

      if (actions === null) {
        return;
      }

      const rect = actions.getBoundingClientRect();

      if (
        rect.right < innerWidth - 40 ||
        rect.right > innerWidth ||
        rect.bottom < innerHeight - 60 ||
        rect.bottom > innerHeight
      ) {
        problems.push("form button is not at the bottom right");
      }
    };

    cutText();

    covered();

    misplacedFormButton();

    return problems;
  });

const checkPage = async (
  page: Page,
  width: number,
  label: string
): Promise<void> => {
  await page
    .waitForFunction(
      () =>
        document.readyState === "complete" &&
        performance
          .getEntriesByType("resource")
          .every(
            (entry) =>
              entry instanceof PerformanceResourceTiming &&
              entry.responseEnd > 0
          ),
      undefined,
      { timeout: 10_000 }
    )
    .catch(() => null);

  await page.waitForFunction(
    () =>
      document.querySelector(".animate-pulse") === null &&
      !/\bLoading\b/u.test(document.body.textContent ?? ""),
    undefined,
    { timeout: 10_000 }
  );

  await waitForSettledAnimations(page).catch(() => null);

  await page.screenshot({
    path: path.join(
      outputDir,
      `${width}-${label === "/" ? "home" : label.replaceAll("/", "-").replace(/^-/u, "")}.png`
    ),
  });

  const problems = await pageProblems(page);

  for (const problem of problems) {
    failures.push(`${width} ${label}: ${problem}`);
  }
};

const closeOverlays = async (page: Page): Promise<void> => {
  await page.keyboard.press("Escape");

  await page
    .waitForFunction(
      () =>
        document.querySelector("dialog[open]") === null &&
        document.querySelector(":popover-open") === null,
      undefined,
      { timeout: 1500 }
    )
    .catch(() => null);
};

const auth = async (
  page: Page,
  base: string,
  mode: "create" | "sign-in"
): Promise<void> => {
  await page.goto(base);

  await page.getByText("Use a password", { exact: true }).click();

  if (mode === "create") {
    await page
      .getByText("Create an account", { exact: true })
      .click({ force: true });

    await page.getByLabel("Name").fill("Websweep User");
  }

  await page.getByLabel("Email").fill("websweep@example.com");

  await page
    .getByLabel("Password", { exact: true })
    .fill("verify-password-123");

  const submit =
    mode === "create"
      ? page.getByText("Create account", { exact: true })
      : page.getByLabel("Sign in", { exact: true });

  await submit.click({ force: true });
};

const enter = async (page: Page, base: string): Promise<void> => {
  await auth(page, base, "create");

  const created = await page
    .locator("#new-task-btn")
    .waitFor({ timeout: 8000 })
    .then(() => true)
    .catch(() => false);

  if (!created) {
    await auth(page, base, "sign-in");

    await page.locator("#new-task-btn").waitFor({ timeout: 10_000 });
  }
};

const finishesWithin = async (
  work: Promise<void>,
  timeoutMs: number
): Promise<boolean> => {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  const timer = setTimeout(resolve, timeoutMs, false);

  const done = work.then(() => true).catch(() => false);

  const finished = await Promise.race([done, promise]);

  clearTimeout(timer);

  return finished;
};

const runPages = async (
  page: Page,
  base: string,
  width: number,
  index: number
): Promise<void> => {
  const route = pages[index];

  if (route === undefined) {
    return;
  }

  const label = route.replace(/^\/projects\/[^/]+\/(?=.)/u, "/project/");

  const visit = async (): Promise<void> => {
    await page.goto(`${base}${route}`);

    await checkPage(page, width, label);
  };

  const finished =
    (await finishesWithin(visit(), 20_000)) ||
    (await finishesWithin(visit(), 20_000));

  if (!finished) {
    failures.push(`${width} ${label}: did not finish loading`);
  }

  await runPages(page, base, width, index + 1);
};

const runStates = async (
  page: Page,
  base: string,
  width: number
): Promise<void> => {
  await page.goto(`${base}/`);

  await page.locator("#new-task-btn").waitFor();

  await page.keyboard.press("Control+K");

  await page
    .getByRole("combobox", { exact: true, name: "Go to page or action" })
    .waitFor();

  await checkPage(page, width, "search");

  await closeOverlays(page);

  await page.locator("#new-task-btn").click();

  await page
    .getByLabel("Tag", { exact: true })
    .filter({ visible: true })
    .click();

  await page
    .locator('[role="dialog"][aria-label="Tag"], [role="listbox"]')
    .first()
    .waitFor();

  await checkPage(page, width, "new-task-picker");

  await closeOverlays(page);

  if (width === 390) {
    await page.goto(`${base}/`);

    await page
      .getByRole("button", { name: / menu$/u })
      .filter({ visible: true })
      .first()
      .click();

    await page
      .getByRole("dialog", { exact: true, name: "Menu" })
      .waitFor({ state: "visible" });

    await checkPage(page, width, "phone-menu");

    await closeOverlays(page);
  }
};

const runWidths = async (
  page: Page,
  base: string,
  index: number
): Promise<void> => {
  const width = widths[index];

  if (width === undefined) {
    return;
  }

  await page.setViewportSize({ height: width < 768 ? 844 : 900, width });

  await runPages(page, base, width, 0);

  await runStates(page, base, width);

  await runWidths(page, base, index + 1);
};

rmSync(outputDir, { force: true, recursive: true });

mkdirSync(outputDir, { recursive: true });

if (!existsSync(stateFile)) {
  console.error(
    `No stack state for run "${run}". Start one first: bun packages/verify/src/stack.ts up ${run}`
  );

  process.exit(1);
}

const stateExit = Schema.decodeExit(Schema.fromJsonString(StateSchema))(
  await Bun.file(stateFile).text()
);

if (!Exit.isSuccess(stateExit)) {
  console.error(`Invalid state for run "${run}"`);

  process.exit(1);
}

const base = `http://127.0.0.1:${stateExit.value.webPort}`;

const browser = await launchBrowser();

const context = await browser.newContext({
  colorScheme: "light",
  viewport: { height: 844, width: widths[0] },
});

const page = await context.newPage();

page.on("pageerror", (error) => {
  failures.push(`page error: ${error.message}`);
});

try {
  await enter(page, base);

  await page.locator("#new-task-btn").click();

  await page.getByLabel("Title", { exact: true }).fill("Sweep task 1");

  await page.locator("#task-composer #submit-task-btn").click();

  await page.getByText("Sweep task 1", { exact: true }).first().waitFor();

  await page.goto(`${base}/projects/new`);

  await page.getByLabel("Name", { exact: true }).fill("Sweep project");

  await page.getByText("Create", { exact: true }).click();

  await page.waitForURL(/\/projects\/[^/]+\/overview/u);

  const projectPath = new URL(page.url()).pathname.replace(/overview$/u, "");

  pages.push(
    ...projectPages.map((projectPage) => `${projectPath}${projectPage}`)
  );

  await runWidths(page, base, 0);
} finally {
  await browser.close();
}

const result = failures.length === 0 ? "PASS" : "FAIL";

const list =
  failures.length === 0
    ? "None."
    : failures.map((failure) => `- ${failure}`).join("\n");

const report = `# Web sweep\n\nResult: ${result} (${failures.length} failure(s))\n\n## Failures\n\n${list}\n`;

await Bun.write(path.join(outputDir, "report.md"), report);

console.log(report);

process.exit(failures.length === 0 ? 0 : 1);
