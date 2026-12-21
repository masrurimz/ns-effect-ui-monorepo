import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Exit, Schema } from "effect";
import { chromium } from "playwright-core";
import type { Browser, BrowserContext, Locator, Page } from "playwright-core";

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

  const tapTargetsUnder44 =
    config.width <= 430
      ? metrics.elements
          .filter(
            (element) =>
              element.interactive && (element.height < 44 || element.width < 44)
          )
          .map(toHit)
      : [];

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
  await waitText(page, "New Milestone");

  return (await page.locator("#task-composer").count()) > 0;
};

const composerSubmit = (page: Page): Locator =>
  page.locator(
    "#task-composer #submit-task-btn, #task-composer-dialog #submit-task-btn"
  );

const cancelComposer = async (page: Page): Promise<void> => {
  const back = page.locator("#back-composer-btn");
  const useBack = (await back.count()) > 0 && (await back.isVisible());
  await (useBack
    ? back.click()
    : page.getByRole("button", { exact: true, name: "Cancel" }).click());
  await page
    .getByText("New Milestone", { exact: true })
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
  await page.getByLabel("Milestone Title", { exact: true }).fill(task.title);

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
  await locator.scrollIntoViewIfNeeded();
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
  await page.getByText(/Rev #/u).first().waitFor({ timeout: 15_000 });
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
      "Dashboard with the default All filter, hero, stats, five seeded tasks plus any created earlier, priority badges, tags and due text on rows.",
      false
    );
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
      "The very long title task row scrolled into view, with its Low badge, AuditCore tag and delete action.",
      false
    );

    if (config.token === "1440") {
      await longLocator.hover();
      await page.waitForTimeout(300);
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
        ? "Composer as a full page on compact presentation, Back button, New Milestone heading, Create Task action, empty title, tag, priority and due date fields."
        : "Composer as a dialog on expansive presentation, Close button, New Milestone heading, empty title, tag, priority and due date fields, Cancel and Create Task footer.",
      false
    );

    if (isPageComposer) {
      await shot(
        page,
        config,
        "composer-empty-fullpage",
        "Full-page variant of the compact composer page.",
        true
      );
    }

    await page
      .getByLabel("Milestone Title", { exact: true })
      .fill(createdTitle);
    await shot(
      page,
      config,
      "composer-filled",
      "Composer with the Milestone Title filled, tag and priority still at their defaults.",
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
      "Priority Select open with High, Normal and Low options, as a bottom sheet on compact or inline in the dialog on expansive.",
      false
    );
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

    await page.getByLabel("Due date", { exact: true }).click();
    await page.getByLabel("Due date Done", { exact: true }).waitFor();
    await shot(
      page,
      config,
      "due-picker-open",
      "Due date picker open, calendar month grid with Previous month and Next month buttons, due date text and Due time fields, Clear date, Cancel and Done actions.",
      false
    );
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
  } catch (error) {
    const message = `${darkConfig.token}: ${String(error)}`;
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

if (existsSync(stateFile)) {
  spawnSync("bun", [stackScript, "down", run], {
    cwd: root,
    encoding: "utf-8",
  });
}

const up = spawnSync("bun", [stackScript, "up", run], {
  cwd: root,
  encoding: "utf-8",
});

if (!up.stdout.includes("READY")) {
  console.error(up.stdout);
  console.error(up.stderr);
  process.exit(1);
}

console.log(up.stdout.trim());

const stateExit = Schema.decodeUnknownExit(Schema.fromJsonString(StateSchema))(
  readFileSync(stateFile, "utf-8")
);

if (!Exit.isSuccess(stateExit)) {
  console.error(`Invalid state for run "${run}"`);
  spawnSync("bun", [stackScript, "down", run], {
    cwd: root,
    encoding: "utf-8",
  });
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
} finally {
  await browser.close();
  spawnSync("bun", [stackScript, "down", run], {
    cwd: root,
    encoding: "utf-8",
  });
}

const count = (pick: (entry: ShotFindings) => readonly unknown[]): number =>
  shotFindings.reduce((total, entry) => total + pick(entry).length, 0);

const summary = {
  clippedText: count((entry) => entry.clippedText),
  consoleErrors: count((entry) => entry.consoleErrors),
  failures,
  horizontalScrollShots: shotFindings.filter((entry) => entry.horizontalScroll)
    .length,
  overlaps: count((entry) => entry.overlaps),
  rightEdgeCrossers: count((entry) => entry.rightEdgeCrossers),
  shots: shotFindings.length,
  tapTargetsUnder44: count((entry) => entry.tapTargetsUnder44),
};

writeFileSync(
  path.join(outputDir, "findings.json"),
  JSON.stringify({ shots: shotFindings, summary, unreachable }, null, 2)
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
];

writeFileSync(path.join(outputDir, "index.md"), indexLines.join("\n"));

console.log(
  `audit done: ${shotRecords.length} shots, ${failures.length} failure(s), findings at ${path.join(outputDir, "findings.json")}`
);

process.exit(failures.length === 0 ? 0 : 1);
