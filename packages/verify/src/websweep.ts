import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { $ } from "bun";
import { Exit, Schema } from "effect";
import type { Locator, Page } from "playwright-core";

import { launchBrowser, waitForSettledAnimations } from "./browser.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const run = process.argv[2] ?? "websweep";

const sweepSelector = (process.argv[3] ?? "").split(",").filter(Boolean);

const widthSelected = (width: number): boolean =>
  sweepSelector.length === 0 || sweepSelector.includes(String(width));

const cellSelected = (cell: FitCell): boolean =>
  sweepSelector.length === 0 ||
  sweepSelector.some(
    (token) => token === cell.name || token === `${cell.name}@${cell.width}`
  );

const coarseSelected =
  sweepSelector.length === 0 || sweepSelector.includes("coarse");

const stateFile = path.join(root, ".verify", run, "state.json");

const outputDir = path.join(root, "artifacts", "verify", "websweep");

const requiredWidths = [320, 360, 390, 430, 600, 768, 1024, 1280, 1440, 1920];

const probeWidths = [639, 640, 641, 767];

const tolerance = 1;

const StateSchema = Schema.Struct({ webPort: Schema.Int });

interface RectInfo {
  readonly bottom: number;
  readonly height: number;
  readonly inBar: boolean;
  readonly inDialog: boolean;
  readonly inDock: boolean;
  readonly inFloat: boolean;
  readonly inGrid: boolean;
  readonly inPopover: boolean;
  readonly inset: number;
  readonly label: string;
  readonly leaf: boolean;
  readonly left: number;
  readonly right: number;
  readonly role: string | null;
  readonly tag: string;
  readonly textLength: number;
  readonly top: number;
  readonly width: number;
}

interface StateMetrics {
  readonly elements: readonly RectInfo[];
  readonly offenders: readonly RectInfo[];
  readonly overflow: readonly RectInfo[];
  readonly scrollWidth: number;
  readonly smallTargets: readonly RectInfo[];
  readonly viewportWidth: number;
}

interface WidthResult {
  readonly failures: readonly string[];
  readonly height: number;
  readonly presentation: string;
  readonly states: Readonly<Record<string, StateMetrics>>;
  readonly width: number;
}

const failures: string[] = [];

const results: WidthResult[] = [];

const heightFor = (width: number): number => (width < 768 ? 844 : 900);

const check = (sink: string[], condition: boolean, message: string): void => {
  if (!condition) {
    sink.push(message);
  }
};

const requireSurface = async (
  locator: Locator,
  surface: string,
  sink: string[]
): Promise<void> => {
  try {
    await locator.waitFor({ timeout: 5000 });
  } catch (error) {
    sink.push(`missing surface: ${surface}`);
    throw new Error(`missing surface: ${surface}`, { cause: error });
  }
};

const describeRect = (rect: RectInfo): string =>
  `${rect.tag} "${rect.label}" [${Math.round(rect.left)},${Math.round(rect.right)}]x${Math.round(rect.width)}@${Math.round(rect.height)}h`;

const metricsFor = async (page: Page): Promise<StateMetrics> =>
  await page.evaluate(() => {
    const viewportWidth = innerWidth;

    const viewportHeight = innerHeight;

    const fullBleed = {
      body: true,
      dialog: true,
      html: true,
      main: true,
    } satisfies Record<string, true>;

    const interactive = {
      a: true,
      button: true,
      input: true,
      select: true,
      textarea: true,
    } satisfies Record<string, true>;

    const offenders: RectInfo[] = [];

    const overflow: RectInfo[] = [];

    const smallTargets: RectInfo[] = [];

    const elements: RectInfo[] = [];

    const clips = new Set(["auto", "clip", "hidden", "scroll"]);

    const visiblePart = (
      element: Element,
      box: { bottom: number; left: number; right: number; top: number }
    ) => {
      let { bottom, left, right, top } = box;

      for (
        let parent = element.parentElement;
        parent !== null;
        parent = parent.parentElement
      ) {
        const style = getComputedStyle(parent);

        if (clips.has(style.overflowY)) {
          const parentBox = parent.getBoundingClientRect();

          bottom = Math.min(bottom, parentBox.bottom);

          top = Math.max(top, parentBox.top);
        }

        if (
          parent.matches("[data-phonebar-tabs]") ||
          parent.classList.contains("snap-x")
        ) {
          const parentBox = parent.getBoundingClientRect();

          right = Math.min(right, parentBox.right);

          left = Math.max(left, parentBox.left);
        }

        if (parent.matches(":modal, :popover-open")) {
          break;
        }
      }

      return { bottom, left, right, top };
    };

    const pastViewport = (rect: { left: number; right: number }): boolean =>
      rect.left < -0.5 || rect.right > viewportWidth + 0.5;

    const panelBox = document
      .querySelector("#shell-panel")
      ?.getBoundingClientRect();

    const pastInset = (
      info: RectInfo,
      shown: { left: number; right: number },
      tag: string
    ): boolean =>
      !info.inPopover &&
      !Object.hasOwn(fullBleed, tag) &&
      !(shown.left <= 0.5 && shown.right >= viewportWidth - 0.5) &&
      shown.right > viewportWidth - info.inset + 0.5;

    const inBarOf = (element: Element): boolean => {
      for (
        let node: Element | null = element;
        node !== null && node !== document.body;
        node = node.parentElement
      ) {
        const box = node.getBoundingClientRect();

        if (
          Math.abs(box.bottom - viewportHeight) <= 2 &&
          box.height >= 40 &&
          box.height <= 160
        ) {
          return true;
        }
      }

      return false;
    };

    const record = (
      element: Element,
      info: RectInfo,
      wide: { left: number; right: number },
      tag: string
    ): void => {
      const liveRegion = element.getAttribute("aria-live") !== null;

      if (
        [!liveRegion, pastViewport(wide), overflow.length < 12].every(Boolean)
      ) {
        overflow.push(info);
      }

      if ([pastInset(info, wide, tag), offenders.length < 12].every(Boolean)) {
        offenders.push(info);
      }

      const rect = element.getBoundingClientRect();

      if (
        (Object.hasOwn(interactive, tag) ||
          element.getAttribute("role") === "button") &&
        rect.height < 44 &&
        smallTargets.length < 20
      ) {
        smallTargets.push(info);
      }
    };

    for (const element of document.querySelectorAll("*")) {
      const rect = element.getBoundingClientRect();

      const tag = element.tagName.toLowerCase();

      const style = getComputedStyle(element);

      if (
        [
          rect.width === 0,
          rect.height === 0,
          !element.checkVisibility(),
          style.opacity === "0",
          style.clipPath === "inset(50%)",
        ].some(Boolean)
      ) {
        continue;
      }

      const text = (element.textContent ?? "").trim();

      const role = element.getAttribute("role");

      const leafText = [
        element.children.length === 0,
        text.length > 0,
        !Object.hasOwn(interactive, tag),
        role !== "button",
        role !== "option",
      ].every(Boolean);

      let glyphs: {
        bottom: number;
        left: number;
        right: number;
        top: number;
      } | null = null;

      if (leafText) {
        const range = document.createRange();

        range.selectNodeContents(element);

        const rects = [...range.getClientRects()];

        if (rects.length > 0) {
          glyphs = {
            bottom: Math.max(...rects.map((glyphRect) => glyphRect.bottom)),
            left: Math.min(...rects.map((glyphRect) => glyphRect.left)),
            right: Math.max(...rects.map((glyphRect) => glyphRect.right)),
            top: Math.min(...rects.map((glyphRect) => glyphRect.top)),
          };

          if (style.overflowX === "hidden") {
            glyphs = {
              ...glyphs,
              left: Math.max(glyphs.left, rect.left),
              right: Math.min(glyphs.right, rect.right),
            };
          }
        }
      }

      const visible = visiblePart(element, glyphs ?? rect);

      const wide = visiblePart(element, rect);

      const offscreen = [
        visible.right <= visible.left,
        visible.bottom <= visible.top,
        wide.right <= 0,
        wide.left >= viewportWidth,
      ].some(Boolean);

      const inBar = inBarOf(element);

      const fillsPanel =
        panelBox !== undefined &&
        Math.abs(visible.left - panelBox.left) <= 0.5 &&
        Math.abs(visible.right - panelBox.right) <= 0.5;

      const info: RectInfo = {
        bottom: visible.bottom,
        height: rect.height,
        inBar,
        inDialog: element.closest("dialog") !== null,
        inDock: element.closest("[data-phonebar]") !== null,
        inFloat: element.closest("[data-shell-float]") !== null,
        inGrid: element.closest('[role="grid"]') !== null,
        inPopover: element.closest("[popover]") !== null,
        inset: [element.id === "shell-panel", inBar, fillsPanel].some(Boolean)
          ? 8
          : 16,
        label:
          element.getAttribute("aria-label") ??
          element.getAttribute("id") ??
          text.slice(0, 48),
        leaf: element.children.length === 0,
        left: visible.left,
        right: visible.right,
        role,
        tag,
        textLength: text.length,
        top: visible.top,
        width: rect.width,
      };

      if (offscreen) {
        if (
          element.getAttribute("aria-live") === null &&
          pastViewport(wide) &&
          overflow.length < 12
        ) {
          overflow.push(info);
        }

        continue;
      }

      elements.push(info);
      record(element, info, wide, tag);
    }

    return {
      elements,
      offenders,
      overflow,
      scrollWidth: document.documentElement.scrollWidth,
      smallTargets,
      viewportWidth,
    };
  });

const settleAnimations = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    const frames = Promise.withResolvers<null>();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        frames.resolve(null);
      });
    });
    await frames.promise;

    const settleOnce = async (attempt: number): Promise<void> => {
      const running = document
        .getAnimations()
        .filter(
          (animation) =>
            animation.timeline === document.timeline &&
            animation.effect?.getTiming().iterations !== Infinity &&
            animation.playState === "running"
        );

      if (running.length === 0 || attempt >= 50) {
        return;
      }

      await Promise.allSettled(running.map((animation) => animation.finished));
      await settleOnce(attempt + 1);
    };

    await settleOnce(0);

    return null;
  });
};

const unreachableControls = async (page: Page): Promise<readonly string[]> =>
  await page.evaluate(() => {
    const scrolls = new Set(["auto", "scroll"]);

    const reachable = (element: Element): boolean => {
      let { bottom, top } = element.getBoundingClientRect();

      let current = element;

      while (!current.matches(":modal, :popover-open")) {
        const parent = current.parentElement;

        if (parent === null) {
          break;
        }

        const { overflowY } = getComputedStyle(parent);

        const box = parent.getBoundingClientRect();

        if (scrolls.has(overflowY) && parent.clientHeight >= 44) {
          ({ bottom, top } = box);
        } else if (
          overflowY !== "visible" &&
          (top < box.top - 1 || bottom > box.bottom + 1)
        ) {
          return false;
        }

        current = parent;
      }

      return top >= -1 && bottom <= innerHeight + 1;
    };

    return [
      ...document.querySelectorAll("a, button, input, select, textarea"),
    ].flatMap((element) =>
      element.closest("[inert]") === null &&
      element.checkVisibility() &&
      !reachable(element)
        ? [
            element.getAttribute("aria-label") ??
              (element.id || (element.textContent ?? "")),
          ]
        : []
    );
  });

const cutText = async (page: Page): Promise<readonly string[]> =>
  await page.evaluate(() =>
    [...document.querySelectorAll("*")].flatMap((element) => {
      const text = (element.textContent ?? "").trim();
      const named = element.closest("a, button")?.getAttribute("aria-label");

      return element.checkVisibility() &&
        getComputedStyle(element).textOverflow === "ellipsis" &&
        element.scrollWidth > element.clientWidth &&
        !(named !== null && named !== undefined && named.includes(text))
        ? [text.slice(0, 48)]
        : [];
    })
  );

const splitWords = async (page: Page): Promise<readonly string[]> =>
  await page.evaluate(() => {
    const found: string[] = [];

    const texts = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );

    while (texts.nextNode() !== null) {
      const node = texts.currentNode;

      for (const match of (node.nodeValue ?? "").matchAll(/\S+/gu)) {
        const range = document.createRange();

        range.setStart(node, match.index);

        range.setEnd(node, match.index + match[0].length);

        const tops = new Set(
          [...range.getClientRects()].map((rect) => Math.round(rect.top))
        );

        if (match[0].length <= 12 && tops.size > 1) {
          found.push(match[0]);
        }
      }
    }

    return found;
  });

const controlTags = {
  a: true,
  button: true,
  input: true,
  select: true,
  textarea: true,
} satisfies Record<string, true>;

const isCandidate = (rect: RectInfo): boolean =>
  rect.tag !== "canvas" &&
  rect.tag !== "caption" &&
  rect.tag !== "td" &&
  rect.tag !== "th" &&
  (Object.hasOwn(controlTags, rect.tag) ||
    rect.role === "button" ||
    rect.role === "option" ||
    (rect.leaf && rect.textLength > 0));

const containsBox = (outer: RectInfo, inner: RectInfo): boolean =>
  outer.left <= inner.left + 0.5 &&
  outer.right >= inner.right - 0.5 &&
  outer.top <= inner.top + 0.5 &&
  outer.bottom >= inner.bottom - 0.5;

const isTooSmall = (rect: RectInfo): boolean =>
  rect.role !== "switch" || rect.height < 24;

const floatsOverList = (rect: RectInfo): boolean =>
  rect.label === "New task details";

const isApprovedNewButton = (rect: RectInfo): boolean =>
  floatsOverList(rect) &&
  Math.abs(rect.width - 60) <= tolerance &&
  Math.abs(rect.height - 58) <= tolerance;

const isNonSquareIconButton = (rect: RectInfo): boolean =>
  rect.tag === "button" &&
  rect.role !== "switch" &&
  !rect.inGrid &&
  rect.textLength <= 1 &&
  Math.abs(rect.width - rect.height) > tolerance &&
  !isApprovedNewButton(rect);

const skipPair = (a: RectInfo, b: RectInfo): boolean =>
  floatsOverList(a) ||
  floatsOverList(b) ||
  a.inDialog !== b.inDialog ||
  a.inDock !== b.inDock ||
  a.inFloat !== b.inFloat ||
  a.inPopover ||
  b.inPopover ||
  a.inBar !== b.inBar;

const assertState = (
  sink: string[],
  width: number,
  state: string,
  metrics: StateMetrics
): void => {
  check(
    sink,
    metrics.scrollWidth <= metrics.viewportWidth,
    `${width} ${state}: scrollWidth ${metrics.scrollWidth} exceeds ${metrics.viewportWidth}`
  );

  for (const rect of metrics.overflow) {
    sink.push(`${width} ${state}: past viewport ${describeRect(rect)}`);
  }

  for (const rect of metrics.offenders) {
    sink.push(
      `${width} ${state}: past viewport-${rect.inset} ${describeRect(rect)}`
    );
  }

  if (width < 768 || state.startsWith("coarse")) {
    for (const rect of metrics.smallTargets.filter(isTooSmall)) {
      sink.push(`${width} ${state}: target under 44px ${describeRect(rect)}`);
    }

    for (const rect of metrics.elements) {
      if (isNonSquareIconButton(rect)) {
        sink.push(
          `${width} ${state}: icon-only button not square ${describeRect(rect)}`
        );
      }
    }
  }

  const boxes = metrics.elements.filter(isCandidate);

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];

      const b = boxes[j];

      if (a === undefined || b === undefined || skipPair(a, b)) {
        continue;
      }

      if (containsBox(a, b) || containsBox(b, a)) {
        continue;
      }

      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);

      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);

      if (overlapX > tolerance && overlapY > tolerance) {
        sink.push(
          `${width} ${state}: overlap ${describeRect(a)} x ${describeRect(b)}`
        );
      }
    }
  }
};

const shot = async (page: Page, width: number, name: string): Promise<void> => {
  await waitForSettledAnimations(page);

  await page.screenshot({
    fullPage: false,
    path: path.join(outputDir, `${width}-${name}.png`),
  });
};

const openComposer = async (
  page: Page,
  sink: string[] = failures
): Promise<void> => {
  await requireSurface(page.locator("#new-task-btn"), "new task button", sink);
  await page.locator("#new-task-btn").click();

  await requireSurface(
    page.getByRole("heading", { exact: true, name: "New task" }),
    "composer (New task heading)",
    sink
  );
};

const dialogFlashesOnLoad = async (page: Page): Promise<boolean> => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector("#task-composer-dialog") !== null) {
        document.documentElement.dataset.dialogSeen = "true";
      }
    }).observe(document, { childList: true, subtree: true });
  });

  await page.reload();

  await page.locator("#task-composer").waitFor();

  return await page.evaluate(
    () => document.documentElement.dataset.dialogSeen === "true"
  );
};

const composerPresentation = async (page: Page): Promise<string> => {
  const dialogOpen = await page.locator("#task-composer-dialog[open]").count();

  const section = await page.locator("#task-composer").count();

  if (dialogOpen > 0) {
    return "dialog";
  }

  return section > 0 ? "page" : "none";
};

const assertPageComposerWidth = async (
  page: Page,
  sink: string[],
  label: string
): Promise<void> => {
  const box = await page.locator("#task-composer form").boundingBox();

  check(sink, box !== null, `${label}: composer form has no bounds`);

  if (box !== null) {
    check(
      sink,
      box.width <= 672 + tolerance,
      `${label}: composer form width ${box.width}, want at most 672`
    );
  }
};

const sheetLocator = (page: Page): Locator =>
  page.locator('dialog[data-presentation="sheet"][open]');

const assertSheetBounds = async (
  page: Page,
  sink: string[],
  width: number,
  label: string
): Promise<void> => {
  await settleAnimations(page);

  const box = await sheetLocator(page).boundingBox();

  const viewport = page.viewportSize();

  const expected = Math.min(width - 16, 640);

  check(sink, box !== null, `${width} ${label}: sheet has no bounds`);

  check(sink, viewport !== null, `${width} ${label}: no viewport`);

  if (box !== null && viewport !== null) {
    check(
      sink,
      Math.abs(box.width - expected) <= tolerance,
      `${width} ${label}: sheet width ${box.width}, want ${expected}`
    );

    check(
      sink,
      Math.abs(box.x - (width - expected) / 2) <= tolerance,
      `${width} ${label}: sheet left ${box.x}, want ${(width - expected) / 2}`
    );

    check(
      sink,
      Math.abs(box.y + box.height - (viewport.height - 8)) <= tolerance,
      `${width} ${label}: sheet not floating 8px above the bottom`
    );
  }
};

const assertInsideDialog = async (
  page: Page,
  sink: string[],
  width: number,
  selector: string,
  target: Locator
): Promise<void> => {
  await target.scrollIntoViewIfNeeded();

  const inside = await page.evaluate((selected) => {
    const dialog = document.querySelector("#task-composer-dialog");

    const element = document.querySelector(selected);

    if (dialog === null || element === null) {
      return false;
    }

    const d = dialog.getBoundingClientRect();

    const r = element.getBoundingClientRect();

    return (
      r.left >= d.left - 1 &&
      r.right <= d.right + 1 &&
      r.top >= d.top - 1 &&
      r.bottom <= d.bottom + 1
    );
  }, selector);

  check(sink, inside, `${width} ${selector}: outside composer dialog`);
};

const assertPopup = async (
  page: Page,
  sink: string[],
  width: number,
  selector: string,
  target: Locator
): Promise<void> => {
  await target.scrollIntoViewIfNeeded();

  const ok = await page.evaluate((selected) => {
    const popup = [...document.querySelectorAll<HTMLElement>("[popover]")].find(
      (el) => el.matches(":popover-open")
    );

    const element = document.querySelector(selected);

    if (popup === undefined || element === null) {
      return false;
    }

    const p = popup.getBoundingClientRect();

    const contained =
      p.left >= -1 &&
      p.top >= -1 &&
      p.right <= innerWidth + 1 &&
      p.bottom <= innerHeight + 1;

    const r = element.getBoundingClientRect();

    const hit = document.elementFromPoint(
      r.left + r.width / 2,
      r.top + r.height / 2
    );

    const hitTestable =
      hit !== null && (hit === element || element.contains(hit));

    return contained && hitTestable;
  }, selector);

  check(
    sink,
    ok,
    `${width} ${selector}: popup not viewport-contained or not hit-testable`
  );
};

const assertDuePopup = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  const verdict = await page.evaluate(() => {
    const popup = [...document.querySelectorAll<HTMLElement>("[popover]")].find(
      (el) => el.matches(":popover-open")
    );

    const dialog = document.querySelector("#task-composer-dialog");

    const title = document.querySelector("#draft-title-input");

    if (popup === undefined || dialog === null || title === null) {
      return { beside: false, coversTitle: true, scrolls: true };
    }

    const p = popup.getBoundingClientRect();

    const d = dialog.getBoundingClientRect();

    const t = title.getBoundingClientRect();

    const beside = p.left >= d.right - 24 || p.right <= d.left + 24;

    const coversTitle =
      p.left < t.right &&
      t.left < p.right &&
      p.top < t.bottom &&
      t.top < p.bottom;

    return {
      beside,
      coversTitle,
      scrolls: popup.scrollHeight > popup.clientHeight + 1,
    };
  });

  check(
    sink,
    !verdict.scrolls,
    `${width}: due date popup content needs scrolling`
  );

  check(
    sink,
    !(verdict.beside && verdict.coversTitle),
    `${width}: due date popup beside the dialog covers Title`
  );
};

const assertSavedTagRows = async (
  page: Page,
  sink: string[],
  where: string
): Promise<void> => {
  const tagResults = await Promise.all(
    ["General", "SweepTag"].map(async (tag) => {
      const visible = await page
        .getByLabel(`Tag ${tag}`, { exact: true })
        .waitFor({ state: "visible", timeout: 3000 })
        .then(() => true)
        .catch(() => false);

      return { tag, visible };
    })
  );

  for (const { tag, visible } of tagResults) {
    check(
      sink,
      visible,
      `${where}: saved tag ${tag} row not visible when the tag picker opens`
    );
  }
};

const assertRadarLabels = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  const canvas = page.locator("#radar-chart canvas");

  const count = await canvas.count();

  check(sink, count === 1, `${width}: radar canvas not found`);

  if (count !== 1) {
    return;
  }

  await canvas.scrollIntoViewIfNeeded();

  const sampleEdgeInk = async (attempt: number): Promise<number> => {
    const { edgeInk: sampledEdgeInk, ink } = await canvas.evaluate((node) => {
      if (!(node instanceof HTMLCanvasElement)) {
        return { edgeInk: -1, ink: 0 };
      }

      const context = node.getContext("2d");

      if (context === null || node.width === 0) {
        return { edgeInk: -1, ink: 0 };
      }

      const { data } = context.getImageData(0, 0, node.width, node.height);

      const band = Math.max(
        1,
        Math.round(node.width / Math.max(1, node.clientWidth))
      );

      let edgeCount = 0;

      let inkCount = 0;

      for (let y = 0; y < node.height; y += 1) {
        for (let x = 0; x < node.width; x += 1) {
          if (data[(y * node.width + x) * 4 + 3] === 0) {
            continue;
          }

          inkCount += 1;

          if (
            x < band ||
            y < band ||
            x >= node.width - band ||
            y >= node.height - band
          ) {
            edgeCount += 1;
          }
        }
      }

      return { edgeInk: edgeCount, ink: inkCount };
    });

    if (ink > 100) {
      return sampledEdgeInk;
    }

    if (attempt >= 49) {
      return -1;
    }

    const drewRadarInk = await page
      .waitForFunction(
        () => {
          const node = document.querySelector("#radar-chart canvas");

          if (!(node instanceof HTMLCanvasElement)) {
            return false;
          }

          const context = node.getContext("2d");

          if (context === null || node.width === 0) {
            return false;
          }

          const { data } = context.getImageData(0, 0, node.width, node.height);

          let inkCount = 0;

          for (let index = 3; index < data.length; index += 4) {
            if (data[index] !== 0) {
              inkCount += 1;

              if (inkCount > 100) {
                return true;
              }
            }
          }

          return false;
        },
        undefined,
        { polling: "raf", timeout: 5000 }
      )
      .then(() => true)
      .catch(() => false);

    if (!drewRadarInk) {
      return -1;
    }

    return await sampleEdgeInk(attempt + 1);
  };

  const edgeInk = await sampleEdgeInk(0);

  check(
    sink,
    edgeInk === 0,
    `${width}: radar label ink touches the canvas edge (edgeInk=${edgeInk})`
  );
};

const cancelComposer = async (page: Page): Promise<void> => {
  await clickFirstVisible([
    page.locator("#back-composer-btn").filter({ visible: true }),
    page.locator("#close-composer-btn").filter({ visible: true }),
    page
      .getByRole("button", { exact: true, name: "Cancel" })
      .filter({ visible: true }),
    page.getByRole("link", { name: /^Up to /u }).filter({ visible: true }),
    page
      .locator("#task-composer-dialog")
      .getByRole("button", { name: "Close" })
      .filter({ visible: true }),
    page
      .getByRole("button", { exact: true, name: "Close" })
      .filter({ visible: true }),
    menuLink(page, "Home"),
  ]);

  await page.getByRole("heading", { exact: true, name: "New task" }).waitFor({
    state: "hidden",
    timeout: 10_000,
  });
};

const seedTasks = async (page: Page, n: number): Promise<void> => {
  if (n > 12) {
    return;
  }

  await openComposer(page);

  await page.getByLabel("Title", { exact: true }).fill(`Sweep task ${n}`);

  if (n === 2) {
    await page
      .getByLabel("Tag", { exact: true })
      .filter({ visible: true })
      .click();

    await page.getByLabel("Search tags", { exact: true }).fill("SweepTag");

    const useRow = page.getByLabel("Add “SweepTag” as a new tag", {
      exact: true,
    });

    await useRow.waitFor();

    await useRow.scrollIntoViewIfNeeded();

    await useRow.click();
  }

  await page.locator("#task-composer #submit-task-btn").click();

  await page.getByText(`Sweep task ${n}`, { exact: true }).waitFor();

  await seedTasks(page, n + 1);
};

const menuLink = (page: Page, name: string): Locator =>
  page.getByRole("link", { exact: true, name }).filter({ visible: true });

const placeMenuButton = (page: Page): Locator =>
  page.getByRole("button", { name: / menu$/u }).filter({ visible: true });

const clickFirstVisible = async (
  candidates: readonly Locator[]
): Promise<boolean> => {
  const [first, ...rest] = candidates;

  if (first === undefined) {
    return false;
  }

  if ((await first.count()) > 0) {
    await first.first().click();

    return true;
  }

  return await clickFirstVisible(rest);
};

const clickFirstVisibleHref = async (
  candidates: readonly Locator[]
): Promise<string | null | undefined> => {
  const [first, ...rest] = candidates;

  if (first === undefined) {
    return undefined;
  }

  if ((await first.count()) > 0) {
    const href = await first.first().getAttribute("href");

    await first.first().click();

    return href;
  }

  return await clickFirstVisibleHref(rest);
};

const waitArrived = async (page: Page, href: string | null): Promise<void> => {
  if (href !== null) {
    await page
      .waitForFunction((target) => location.pathname === target, href, {
        timeout: 8000,
      })
      .catch(() => null);
  }

  await page
    .waitForFunction(
      () =>
        document.querySelector(":popover-open") === null &&
        document.querySelector("[data-shell-float]") === null,
      undefined,
      { timeout: 8000 }
    )
    .catch(() => null);

  await settleAnimations(page);
};

const openMenuSheet = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  const place = placeMenuButton(page);

  if ((await place.count()) > 0) {
    await place.first().click();
    await requireSurface(
      page.getByRole("dialog", { exact: true, name: "Menu" }),
      `${width} menu sheet`,
      sink
    );
  }
};

const clickMenuItem = async (
  page: Page,
  sink: string[],
  width: number,
  name: string,
  parent?: string
): Promise<void> => {
  const link = menuLink(page, name);

  if ((await link.count()) > 0) {
    const href = await link.first().getAttribute("href");

    await link.first().click();
    await waitArrived(page, href);

    return;
  }

  if (parent !== undefined) {
    const pagesButton = page
      .getByRole("button", { exact: true, name: `${parent} pages` })
      .filter({ visible: true });

    const expandButton = page
      .getByRole("button", { exact: true, name: `Expand ${parent}` })
      .filter({ visible: true });

    if ((await pagesButton.count()) > 0) {
      await pagesButton.first().hover();
    } else if ((await expandButton.count()) > 0) {
      await expandButton.first().click();
    } else {
      await clickFirstVisible([
        menuLink(page, parent),
        page
          .getByRole("button", { exact: true, name: parent })
          .filter({ visible: true }),
      ]);
      await settleAnimations(page);
      await pagesButton
        .first()
        .waitFor({ state: "visible", timeout: 5000 })
        .catch(() => null);

      if ((await pagesButton.count()) > 0 && (await link.count()) === 0) {
        await pagesButton.first().hover();
      }
    }

    await settleAnimations(page);

    await requireSurface(link.first(), `${width} menu ${name}`, sink);
    const href = await link.first().getAttribute("href");

    await link.first().click();
    await waitArrived(page, href);

    return;
  }

  const backCandidates = () => [
    page.getByRole("link", { name: /^Back to /u }).filter({ visible: true }),
    page.getByRole("button", { name: /^Back to /u }).filter({ visible: true }),
    page.getByRole("link", { name: /^Up to /u }).filter({ visible: true }),
    page.getByRole("button", { name: /^Up to /u }).filter({ visible: true }),
  ];

  let backHref = await clickFirstVisibleHref(backCandidates());

  if (backHref === undefined) {
    const toggle = page
      .getByRole("button", { exact: true, name: "Open sidebar" })
      .filter({ visible: true });

    if ((await toggle.count()) > 0) {
      await toggle.first().click();
      await settleAnimations(page);
      backHref = await clickFirstVisibleHref(backCandidates());
    }
  }

  if (backHref !== undefined) {
    await waitArrived(page, backHref);
  }

  const href = await link
    .first()
    .getAttribute("href")
    .catch(() => null);

  await requireSurface(link.first(), `${width} menu ${name}`, sink);
  await link.first().click();
  await waitArrived(page, href);
};

const waitNoDialogOpen = async (page: Page): Promise<void> => {
  await page
    .waitForFunction(
      () =>
        ![...document.querySelectorAll("dialog")].some(
          (dialog) => dialog.hasAttribute("open") && dialog.checkVisibility()
        ),
      undefined,
      { timeout: 2000 }
    )
    .catch(() => null);
};

const closeOverlay = async (page: Page): Promise<void> => {
  await page.keyboard.press("Escape");
  await waitNoDialogOpen(page);

  const close = page
    .getByRole("button", { exact: true, name: "Close" })
    .filter({ visible: true });

  if ((await close.count()) > 0) {
    await close
      .first()
      .click()
      .catch(() => null);
    await waitNoDialogOpen(page);
  }

  await page.keyboard.press("Escape");
  await waitNoDialogOpen(page);
};

const openWorkspaceSwitcher = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  const dialog = page.getByRole("dialog", { exact: true, name: "Workspaces" });

  const row = page
    .locator("button")
    .filter({ hasText: "Workspace", visible: true });

  if ((await row.count()) === 0) {
    await openMenuSheet(page, sink, width);
  }

  const opened = await clickFirstVisible([
    page.locator("button").filter({ hasText: "Workspace", visible: true }),
  ]);

  if (!opened) {
    const popups = page
      .locator('[aria-haspopup="dialog"]')
      .filter({ visible: true });

    const total = Math.min(await popups.count(), 8);

    const tryAt = async (index: number): Promise<boolean> => {
      if (index >= total) {
        return false;
      }

      const label = (await popups.nth(index).getAttribute("aria-label")) ?? "";

      if (/sidebar|search|pages/iu.test(label)) {
        return await tryAt(index + 1);
      }

      await popups.nth(index).click();

      const shown = await dialog
        .waitFor({ state: "visible", timeout: 1500 })
        .then(() => true)
        .catch(() => false);

      if (!shown) {
        await closeOverlay(page);
      }

      return shown || (await tryAt(index + 1));
    };

    await tryAt(0);
  }

  await requireSurface(dialog, `${width} workspace switcher`, sink);
};

const openSearch = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>(
      '[aria-label="Search"], #shell-search-trigger, #phone-search-trigger'
    )) {
      el.dataset.sweepSearch = "1";
    }
  });
  await page.keyboard.press("Control+K");
  await requireSurface(
    page.getByLabel("Search or jump to", { exact: true }),
    `${width} search input`,
    sink
  );
};

const assertSearchEscapeFocus = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  await page.keyboard.press("Escape");
  await page
    .waitForFunction(
      () => {
        const active = document.activeElement;

        return (
          active instanceof HTMLElement && active.dataset.sweepSearch === "1"
        );
      },
      undefined,
      { timeout: 3000 }
    )
    .catch(() => null);

  const back = await page.evaluate(() => {
    const active = document.activeElement;

    return active instanceof HTMLElement && active.dataset.sweepSearch === "1";
  });

  check(
    sink,
    back,
    `${width}: Escape from search did not return focus to the search trigger`
  );
};

const assertAriaCurrent = async (
  page: Page,
  sink: string[],
  width: number,
  expected: string
): Promise<void> => {
  const currents = page
    .locator('[aria-current="page"]')
    .filter({ visible: true });

  const count = await currents.count();
  check(
    sink,
    count === 1,
    `${width}: aria-current="page" count ${count}, want 1 (${expected})`
  );

  if (count === 1) {
    let name = await currents.first().getAttribute("aria-label");

    if (name === null) {
      const text = await currents.first().textContent();

      name = (text ?? "").trim().split("\n")[0] ?? "";
    }

    const stackText = name.endsWith(" pages")
      ? ((await currents.first().textContent()) ?? "")
      : "";

    check(
      sink,
      name === expected ||
        name.startsWith(`${expected} `) ||
        stackText.includes(expected),
      `${width}: aria-current="page" is "${name}", want "${expected}"`
    );
  }
};

const assertShellChrome = async (
  page: Page,
  sink: string[],
  width: number,
  state: string
): Promise<void> => {
  const chrome = await page.evaluate(() => {
    const homes = [...document.querySelectorAll("a")].flatMap((el) => {
      if (el.closest("dialog") !== null || !el.checkVisibility()) {
        return [];
      }

      const named = el.getAttribute("aria-label") ?? el.textContent ?? "";

      return named.trim() === "Home" ? [el.getBoundingClientRect()] : [];
    });

    return {
      bar: homes.some((rect) => rect.bottom > innerHeight - 160),
      side: homes.some((rect) => rect.bottom <= innerHeight - 160),
    };
  });

  check(
    sink,
    !(chrome.side && chrome.bar),
    `${width} ${state}: sidebar and phone bar both visible`
  );
};

const barTopOf = async (page: Page): Promise<number | null> =>
  await page.evaluate(() => {
    let top: number | null = null;

    for (const el of document.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();

      if (
        !el.checkVisibility() ||
        rect.width < innerWidth * 0.5 ||
        rect.height < 40 ||
        rect.height > 160 ||
        Math.abs(rect.bottom - innerHeight) > 2
      ) {
        continue;
      }

      top = Math.max(top ?? 0, rect.top);
    }

    return top;
  });

const assertLastRowClearOfBar = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  await page
    .getByText("Sweep task 12", { exact: true })
    .scrollIntoViewIfNeeded();
  await waitForSettledAnimations(page);
  const top = await barTopOf(page);

  const info = await page.evaluate(() => {
    const el = [...document.querySelectorAll("*")].find(
      (node) =>
        node.children.length === 0 &&
        (node.textContent ?? "").trim() === "Sweep task 12" &&
        node.checkVisibility()
    );

    if (el === undefined) {
      return null;
    }

    const rect = el.getBoundingClientRect();

    const hit = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2
    );

    const row = el.closest("a, button") ?? el;

    return {
      bottom: rect.bottom,
      clear: hit !== null && (hit === el || row.contains(hit)),
    };
  });

  check(sink, top !== null, `${width}: phone bar not found`);
  check(
    sink,
    info !== null && (info.clear || (top !== null && info.bottom <= top + 1)),
    `${width}: last row cannot scroll clear of the phone bar`
  );
};

const assertUndoClearOfBar = async (
  page: Page,
  sink: string[],
  width: number
): Promise<void> => {
  await requireSurface(
    page.getByText("Undo", { exact: true }).filter({ visible: true }).first(),
    `${width} Undo toast`,
    sink
  );

  const info = await page.evaluate(() => {
    const toast = document.querySelector("#undo-toast");

    if (toast === null || !toast.checkVisibility()) {
      return null;
    }

    const toastRect = toast.getBoundingClientRect();

    if (toastRect.height === 0) {
      return null;
    }

    let top: number | null = null;

    for (const el of document.querySelectorAll("*")) {
      if (el === toast || toast.contains(el)) {
        continue;
      }

      const rect = el.getBoundingClientRect();

      if (
        !el.checkVisibility() ||
        rect.width < innerWidth * 0.5 ||
        rect.height < 40 ||
        rect.height > 160 ||
        Math.abs(rect.bottom - innerHeight) > 2
      ) {
        continue;
      }

      top = Math.max(top ?? 0, rect.top);
    }

    return { barTop: top, toastBottom: toastRect.bottom };
  });

  check(
    sink,
    info !== null &&
      info.barTop !== null &&
      info.toastBottom <= info.barTop + 1,
    `${width}: Undo toast covers the phone bar`
  );
};

const runShellNavigation = async (
  page: Page,
  sink: string[],
  states: Record<string, StateMetrics>,
  width: number,
  screenshot: boolean
): Promise<void> => {
  await clickMenuItem(page, sink, width, "All", "Tasks");
  await captureState(page, sink, states, width, "tasks-all", screenshot);
  await assertAriaCurrent(page, sink, width, "All");

  if (width < 600) {
    await assertLastRowClearOfBar(page, sink, width);

    const del = page
      .getByLabel("Delete Sweep task 1", { exact: true })
      .filter({ visible: true });

    await requireSurface(del.first(), `${width} delete task`, sink);
    await del.first().click();
    await assertUndoClearOfBar(page, sink, width);
    await page
      .getByText("Undo", { exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await requireSurface(
      page.getByText("Sweep task 1", { exact: true }),
      `${width} task restored by Undo`,
      sink
    );
  }

  await clickMenuItem(page, sink, width, "Charts");
  await captureState(page, sink, states, width, "charts", screenshot);
  await assertRadarLabels(page, sink, width);
  await assertAriaCurrent(page, sink, width, "Charts");
  await clickMenuItem(page, sink, width, "Members");
  await captureState(page, sink, states, width, "members", screenshot);
  await assertAriaCurrent(page, sink, width, "Members");
  await clickMenuItem(page, sink, width, "Account");
  await clickMenuItem(page, sink, width, "Settings");
  await captureState(page, sink, states, width, "account-settings", screenshot);
  await assertAriaCurrent(page, sink, width, "Settings");
  await clickMenuItem(page, sink, width, "Home");
  await captureState(page, sink, states, width, "home", screenshot);
  await assertAriaCurrent(page, sink, width, "Home");

  if (width >= 600 && width < 1024) {
    const openSidebar = page
      .getByRole("button", { exact: true, name: "Open sidebar" })
      .filter({ visible: true });

    await requireSurface(openSidebar.first(), `${width} Open sidebar`, sink);
    await openSidebar.first().click();
    await requireSurface(
      page
        .getByRole("button", { exact: true, name: "Close sidebar" })
        .filter({ visible: true })
        .first(),
      `${width} Close sidebar`,
      sink
    );
    await captureState(page, sink, states, width, "floating", screenshot);
    await assertAriaCurrent(page, sink, width, "Home");
    await page
      .getByRole("button", { exact: true, name: "Close sidebar" })
      .filter({ visible: true })
      .first()
      .click();
    await requireSurface(openSidebar.first(), `${width} Open sidebar`, sink);
  }

  if (width < 600) {
    await openMenuSheet(page, sink, width);
    await captureState(page, sink, states, width, "menu-sheet", screenshot);
    await closeOverlay(page);
  }

  await openWorkspaceSwitcher(page, sink, width);
  await captureState(
    page,
    sink,
    states,
    width,
    "workspace-switcher",
    screenshot
  );
  await closeOverlay(page);
  await openSearch(page, sink, width);
  await captureState(page, sink, states, width, "search", screenshot);
  await assertSearchEscapeFocus(page, sink, width);
};

const captureState = async (
  page: Page,
  sink: string[],
  states: Record<string, StateMetrics>,
  width: number,
  name: string,
  screenshot: boolean
): Promise<StateMetrics> => {
  await settleAnimations(page);

  const metrics = await metricsFor(page);

  states[name] = metrics;

  assertState(sink, width, name, metrics);

  await assertShellChrome(page, sink, width, name);

  for (const label of await unreachableControls(page)) {
    sink.push(`${width} ${name}: cannot scroll to "${label}"`);
  }

  if (screenshot) {
    await shot(page, width, name);
  }

  return metrics;
};

const runWidth = async (
  page: Page,
  base: string,
  width: number,
  screenshot: boolean
): Promise<WidthResult> => {
  const sink: string[] = [];

  const states: Record<string, StateMetrics> = {};

  let presentation = "none";

  try {
    await page.setViewportSize({ height: heightFor(width), width });

    await page.goto(base);

    await requireSurface(
      page.locator("#new-task-btn"),
      "dashboard (new task button)",
      sink
    );

    await captureState(page, sink, states, width, "dashboard", screenshot);

    await runShellNavigation(page, sink, states, width, screenshot);

    await openComposer(page, sink);

    presentation = await composerPresentation(page);

    const wantPresentation = width < 768 ? "page" : "dialog";

    check(
      sink,
      presentation === wantPresentation,
      `${width}: composer presentation ${presentation}, want ${wantPresentation}`
    );

    if (presentation === "page") {
      await assertPageComposerWidth(page, sink, String(width));
    }

    await captureState(page, sink, states, width, "composer", screenshot);

    await requireSurface(
      page.getByLabel("Priority", { exact: true }).filter({ visible: true }),
      "priority picker",
      sink
    );
    await page
      .getByLabel("Priority", { exact: true })
      .filter({ visible: true })
      .click();

    await requireSurface(
      page.getByLabel("Priority High", { exact: true }),
      "priority picker (Priority High option)",
      sink
    );

    if (width < 768) {
      check(
        sink,
        (await sheetLocator(page).count()) === 1,
        `${width}: priority sheet not open`
      );

      await assertSheetBounds(page, sink, width, "priority");
    } else {
      check(
        sink,
        (await sheetLocator(page).count()) === 0,
        `${width}: priority unexpectedly uses a sheet`
      );

      await assertPopup(
        page,
        sink,
        width,
        "#task-composer-dialog [aria-label='Priority High']",
        page.getByLabel("Priority High", { exact: true })
      );

      await assertInsideDialog(
        page,
        sink,
        width,
        "#task-composer-dialog #submit-task-btn",
        page.locator("#task-composer-dialog #submit-task-btn")
      );
    }

    await captureState(page, sink, states, width, "priority", screenshot);

    await page.getByLabel("Priority High", { exact: true }).click();

    await page
      .getByLabel("Priority High", { exact: true })
      .waitFor({ state: "hidden" });

    const tagTrigger = page
      .getByLabel("Tag", { exact: true })
      .filter({ visible: true });

    await tagTrigger.click();

    await assertSavedTagRows(page, sink, `${width}`);

    await page.getByLabel("Search tags", { exact: true }).fill("NewSweepTag");

    await page
      .getByLabel("Add “NewSweepTag” as a new tag", { exact: true })
      .waitFor();

    if (width < 768) {
      check(
        sink,
        (await sheetLocator(page).count()) === 1,
        `${width}: tag sheet not open`
      );

      await assertSheetBounds(page, sink, width, "tag");
    } else {
      check(
        sink,
        (await sheetLocator(page).count()) === 0,
        `${width}: tag unexpectedly uses a sheet`
      );

      await assertPopup(
        page,
        sink,
        width,
        "#task-composer-dialog [aria-label='Add “NewSweepTag” as a new tag']",
        page.getByLabel("Add “NewSweepTag” as a new tag", { exact: true })
      );

      await assertInsideDialog(
        page,
        sink,
        width,
        "#task-composer-dialog #submit-task-btn",
        page.locator("#task-composer-dialog #submit-task-btn")
      );
    }

    await captureState(page, sink, states, width, "tag", screenshot);

    const useRow = page.getByLabel("Add “NewSweepTag” as a new tag", {
      exact: true,
    });

    await useRow.scrollIntoViewIfNeeded();

    await useRow.click();

    const chooseDate = page.getByLabel("Choose date", { exact: true });

    await ((await chooseDate.count()) > 0
      ? chooseDate.click()
      : page
          .getByLabel("Due date", { exact: true })
          .filter({ visible: true })
          .click());

    await page.getByLabel("Due date Done", { exact: true }).waitFor();

    if (width < 768) {
      check(
        sink,
        (await sheetLocator(page).count()) === 1,
        `${width}: due date sheet not open`
      );

      await assertSheetBounds(page, sink, width, "due date");
    } else {
      check(
        sink,
        (await sheetLocator(page).count()) === 0,
        `${width}: due date unexpectedly uses a sheet`
      );

      await assertPopup(
        page,
        sink,
        width,
        "#task-composer-dialog [aria-label='Due date Done']",
        page.getByLabel("Due date Done", { exact: true })
      );

      await assertDuePopup(page, sink, width);

      await assertInsideDialog(
        page,
        sink,
        width,
        "#task-composer-dialog #submit-task-btn",
        page.locator("#task-composer-dialog #submit-task-btn")
      );
    }

    await captureState(page, sink, states, width, "due-date", screenshot);

    await page.getByLabel("Due date Done", { exact: true }).click();

    await page
      .getByLabel("Due date Done", { exact: true })
      .waitFor({ state: "hidden" });

    await cancelComposer(page);
  } catch (error) {
    sink.push(`${width}: ${String(error)}`);

    try {
      await page.screenshot({
        path: path.join(outputDir, `${width}-failed.png`),
      });
    } catch {
      sink.push(`${width}: failure screenshot failed`);
    }
  }

  return {
    failures: sink,
    height: heightFor(width),
    presentation,
    states,
    width,
  };
};

interface FitCell {
  readonly height: number;
  readonly name: string;
  readonly textScale: number;
  readonly width: number;
}

const fitCells: readonly FitCell[] = [
  { height: 420, name: "short", textScale: 1, width: 1024 },
  { height: 390, name: "landscape", textScale: 1, width: 844 },
  { height: 256, name: "zoom400", textScale: 1, width: 320 },
  { height: 844, name: "text200", textScale: 2, width: 390 },
  { height: 900, name: "text200", textScale: 2, width: 1280 },
];

const runFitCell = async (
  page: Page,
  base: string,
  cell: FitCell
): Promise<WidthResult> => {
  const sink: string[] = [];

  const states: Record<string, StateMetrics> = {};

  let presentation = "none";

  const capture = async (name: string): Promise<void> => {
    const state = `${cell.name}-${name}`;

    await captureState(page, sink, states, cell.width, state, true);

    for (const word of await splitWords(page)) {
      sink.push(`${cell.width} ${state}: word split across lines "${word}"`);
    }

    for (const text of await cutText(page)) {
      sink.push(`${cell.width} ${state}: text cut "${text}"`);
    }
  };

  const openPicker = async (label: string, ready: string): Promise<void> => {
    await page
      .getByLabel(label, { exact: true })
      .filter({ visible: true })
      .first()
      .click();

    await requireSurface(
      page.getByLabel(ready, { exact: true }),
      `${cell.name} ${label} picker`,
      sink
    );
  };

  try {
    await page.setViewportSize({ height: cell.height, width: cell.width });

    await page.goto(base);

    await page.addStyleTag({
      content: `html { font-size: ${cell.textScale * 100}%; }`,
    });

    await requireSurface(
      page.locator("#new-task-btn"),
      `${cell.name} dashboard`,
      sink
    );

    await capture("dashboard");

    await clickMenuItem(page, sink, cell.width, "Account");

    await requireSurface(
      page.locator("#sign-out-btn"),
      `${cell.name} account`,
      sink
    );

    await capture("account");

    await clickMenuItem(page, sink, cell.width, "Home");

    await openComposer(page, sink);

    presentation = await composerPresentation(page);

    await capture("composer");

    await openPicker("Priority", "Priority High");

    await capture("priority");

    await page.getByLabel("Priority High", { exact: true }).click();

    await openPicker("Due date", "Due date Done");

    await capture("due-date");

    await page.getByLabel("Due date Done", { exact: true }).click();

    await cancelComposer(page);
  } catch (error) {
    sink.push(`${cell.width} ${cell.name}: ${String(error)}`);

    await page.screenshot({
      path: path.join(outputDir, `${cell.width}-${cell.name}-failed.png`),
    });
  }

  return {
    failures: sink,
    height: cell.height,
    presentation,
    states,
    width: cell.width,
  };
};

const runFitCells = async (
  page: Page,
  base: string,
  cells: readonly FitCell[]
): Promise<void> => {
  const [cell, ...rest] = cells;

  if (cell === undefined) {
    return;
  }

  const result = await runFitCell(page, base, cell);

  results.push(result);

  failures.push(...result.failures);

  console.log(
    `${cell.name} ${cell.width}x${cell.height}: ${result.presentation} ${result.failures.length} failure(s)`
  );

  await runFitCells(page, base, rest);
};

const runCoarseCell = async (
  page: Page,
  base: string
): Promise<WidthResult> => {
  const sink: string[] = [];

  const states: Record<string, StateMetrics> = {};

  try {
    await page.goto(base);

    await page.getByLabel("Email").fill("websweep@example.com");

    await page.getByText("Use a password", { exact: true }).click();

    await page
      .getByLabel("Password", { exact: true })
      .fill("verify-password-123");

    await page.getByLabel("Sign in", { exact: true }).click({ force: true });

    await requireSurface(
      page.locator("#new-task-btn"),
      "dashboard (new task button)",
      sink
    );

    const coarse = await page.evaluate(
      () => matchMedia("(pointer: coarse)").matches
    );

    check(sink, coarse, "1024 coarse cell: pointer is not coarse");

    await openComposer(page, sink);

    const presentation = await composerPresentation(page);

    check(
      sink,
      presentation === "page",
      `1024 coarse: composer presentation ${presentation}, want page`
    );

    if (presentation === "page") {
      await assertPageComposerWidth(page, sink, "1024 coarse");
    }

    check(
      sink,
      !(await dialogFlashesOnLoad(page)),
      "1024 coarse: reload flashes the desktop dialog before the page composer"
    );

    await captureState(page, sink, states, 1024, "coarse-composer", false);

    await waitForSettledAnimations(page);

    await page.screenshot({
      fullPage: false,
      path: path.join(outputDir, "1024-coarse-composer.png"),
    });

    await requireSurface(
      page.getByLabel("Priority", { exact: true }).filter({ visible: true }),
      "priority picker",
      sink
    );
    await page
      .getByLabel("Priority", { exact: true })
      .filter({ visible: true })
      .click();

    await requireSurface(
      page.getByLabel("Priority High", { exact: true }),
      "priority picker (Priority High option)",
      sink
    );

    check(
      sink,
      (await sheetLocator(page).count()) === 1,
      "1024 coarse: priority sheet not open"
    );

    await assertSheetBounds(page, sink, 1024, "coarse priority");

    await captureState(page, sink, states, 1024, "coarse-priority", false);

    await waitForSettledAnimations(page);

    await page.screenshot({
      fullPage: false,
      path: path.join(outputDir, "1024-coarse-priority.png"),
    });

    await page.getByLabel("Priority High", { exact: true }).click();

    await page
      .getByLabel("Priority High", { exact: true })
      .waitFor({ state: "hidden" });

    await page
      .getByLabel("Tag", { exact: true })
      .filter({ visible: true })
      .click();

    await assertSavedTagRows(page, sink, "1024 coarse");

    await page.getByLabel("Search tags", { exact: true }).fill("NewSweepTag");

    await page
      .getByLabel("Add “NewSweepTag” as a new tag", { exact: true })
      .waitFor();

    check(
      sink,
      (await sheetLocator(page).count()) === 1,
      "1024 coarse: tag sheet not open"
    );

    await assertSheetBounds(page, sink, 1024, "coarse tag");

    await captureState(page, sink, states, 1024, "coarse-tag", false);

    await waitForSettledAnimations(page);

    await page.screenshot({
      fullPage: false,
      path: path.join(outputDir, "1024-coarse-tag.png"),
    });

    const useRow = page.getByLabel("Add “NewSweepTag” as a new tag", {
      exact: true,
    });

    await useRow.scrollIntoViewIfNeeded();

    await useRow.click();

    await page
      .getByLabel("Due date", { exact: true })
      .filter({ visible: true })
      .click();

    await page.getByLabel("Due date Done", { exact: true }).waitFor();

    check(
      sink,
      (await sheetLocator(page).count()) === 1,
      "1024 coarse: due date sheet not open"
    );

    await assertSheetBounds(page, sink, 1024, "coarse due date");

    await captureState(page, sink, states, 1024, "coarse-date", false);

    await waitForSettledAnimations(page);

    await page.screenshot({
      fullPage: false,
      path: path.join(outputDir, "1024-coarse-date.png"),
    });

    await page.getByLabel("Due date Done", { exact: true }).click();

    await page
      .getByLabel("Due date Done", { exact: true })
      .waitFor({ state: "hidden" });

    await cancelComposer(page);

    return {
      failures: sink,
      height: 768,
      presentation,
      states,
      width: 1024,
    };
  } catch (error) {
    sink.push(`1024 coarse: ${String(error)}`);

    return {
      failures: sink,
      height: 768,
      presentation: "error",
      states,
      width: 1024,
    };
  }
};

const runWidths = async (
  page: Page,
  base: string,
  widths: readonly number[],
  index: number,
  screenshot: boolean,
  label: string
): Promise<void> => {
  if (index >= widths.length) {
    return;
  }

  const width = widths[index] ?? 0;

  const result = await runWidth(page, base, width, screenshot);

  results.push(result);

  failures.push(...result.failures);

  console.log(
    `${label} ${width}: ${result.presentation} ${result.failures.length} failure(s)`
  );

  await runWidths(page, base, widths, index + 1, screenshot, label);
};

const knownTokens = new Set([
  ...requiredWidths.map(String),
  ...probeWidths.map(String),
  "coarse",
  ...fitCells.flatMap((cell) => [cell.name, `${cell.name}@${cell.width}`]),
]);

const unknownTokens = sweepSelector.filter((token) => !knownTokens.has(token));

if (unknownTokens.length > 0) {
  console.error(
    `Unknown sweep selector "${unknownTokens.join(",")}". Known selectors: ${[...knownTokens].join(", ")}`
  );

  process.exit(1);
}

rmSync(outputDir, { force: true, recursive: true });

mkdirSync(outputDir, { recursive: true });

const startedStack = !existsSync(stateFile);

if (startedStack) {
  const up =
    await $`bun ${path.join(root, "packages/verify/src/stack.ts")} up ${run}`
      .cwd(root)
      .nothrow()
      .quiet();

  if (!up.stdout.toString().includes("READY")) {
    console.error(up.stdout.toString());

    console.error(up.stderr.toString());

    process.exit(1);
  }
}

const stateExit = Schema.decodeExit(Schema.fromJsonString(StateSchema))(
  await Bun.file(stateFile).text()
);

if (!Exit.isSuccess(stateExit)) {
  console.error(`Invalid state for run "${run}"`);

  process.exit(1);
}

const state = stateExit.value;

const base = `http://127.0.0.1:${state.webPort}`;

const browser = await launchBrowser();

const page = await browser.newPage({
  viewport: { height: 844, width: 390 },
});

page.on("pageerror", (error) => {
  failures.push(`page error: ${error.message}`);
});

try {
  await page.goto(base);

  await page.getByText("Use a password", { exact: true }).click();

  await page
    .getByText("Create an account", { exact: true })
    .click({ force: true });

  await page.getByLabel("Name").fill("Websweep User");

  await page.getByLabel("Email").fill("websweep@example.com");

  await page
    .getByLabel("Password", { exact: true })
    .fill("verify-password-123");

  await page
    .getByText("Create account", { exact: true })
    .click({ force: true });

  await requireSurface(
    page.locator("#new-task-btn"),
    "dashboard (new task button)",
    failures
  );

  await seedTasks(page, 1);

  await runWidths(
    page,
    base,
    requiredWidths.filter(widthSelected),
    0,
    true,
    "width"
  );

  await runWidths(
    page,
    base,
    probeWidths.filter(widthSelected),
    0,
    false,
    "probe"
  );

  await runFitCells(page, base, fitCells.filter(cellSelected));

  if (coarseSelected) {
    const coarseContext = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { height: 768, width: 1024 },
    });

    const coarsePage = await coarseContext.newPage();

    coarsePage.on("pageerror", (error) => {
      failures.push(`page error: ${error.message}`);
    });

    const coarseResult = await runCoarseCell(coarsePage, base);

    results.push(coarseResult);

    failures.push(...coarseResult.failures);

    console.log(
      `coarse 1024: ${coarseResult.presentation} ${coarseResult.failures.length} failure(s)`
    );

    await coarseContext.close();
  }
} finally {
  await browser.close();

  if (startedStack) {
    await $`bun ${path.join(root, "packages/verify/src/stack.ts")} down ${run}`
      .cwd(root)
      .nothrow()
      .quiet();
  }
}

if (results.length === 0) {
  failures.push(
    `no cells ran${sweepSelector.length === 0 ? "" : ` for selector "${sweepSelector.join(",")}"`}`
  );
}

const dialogFlip =
  results.find((r) => r.presentation === "dialog")?.width ?? -1;

const report = [
  "# Web adaptive sweep",
  "",
  `Result: ${failures.length === 0 ? "PASS" : "FAIL"} (${failures.length} failure(s))`,
  "",
  "## Flips",
  "",
  `- Composer page to dialog: ${dialogFlip}px`,
  "- Picker sheet to inline inside the dialog: 768px (same flip)",
  "- Sheet full width to capped: 640px (at 640px the cap equals the viewport)",
  "",
  "## Widths",
  "",
  "| Width | Height | Composer | Failures |",
  "| --- | --- | --- | --- |",
  ...results.map(
    (r) =>
      `| ${r.width} | ${r.height} | ${r.presentation} | ${r.failures.length} |`
  ),
  "",
  "## Failures",
  "",
  ...(failures.length === 0 ? ["None."] : failures.map((f) => `- ${f}`)),
  "",
].join("\n");

await Bun.write(path.join(outputDir, "report.md"), report);

await Bun.write(
  path.join(outputDir, "results.json"),
  JSON.stringify({ failures, results }, null, 2)
);

console.log(report);

process.exit(failures.length === 0 ? 0 : 1);
