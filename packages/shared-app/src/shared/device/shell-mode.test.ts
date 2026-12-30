import { assert, describe, it } from "@effect/vitest";

import { isCompactRail, shellModeFor } from "./shell-mode.ts";
import type { ShellModeInput } from "./shell-mode.ts";

const input = (patch: Partial<ShellModeInput>): ShellModeInput => ({
  height: 900,
  isNative: false,
  sidebarClosed: false,
  sidebarOverOpen: false,
  width: 1440,
  ...patch,
});

describe("shellModeFor", () => {
  it("uses the bar under 600px wide", () => {
    assert.strictEqual(shellModeFor(input({ width: 390 })), "bar");
    assert.strictEqual(shellModeFor(input({ width: 599 })), "bar");
    assert.strictEqual(shellModeFor(input({ width: 320 })), "bar");
  });

  it("uses the bar on native hosts at any size", () => {
    assert.strictEqual(
      shellModeFor(input({ isNative: true, width: 1440 })),
      "bar"
    );
    assert.strictEqual(
      shellModeFor(input({ isNative: true, width: 0 })),
      "bar"
    );
  });

  it("opens at 600px and over when not wide and tall", () => {
    assert.strictEqual(shellModeFor(input({ width: 600 })), "rail");
    assert.strictEqual(shellModeFor(input({ width: 820 })), "rail");
    assert.strictEqual(shellModeFor(input({ width: 1023 })), "rail");
  });

  it("opens the full sidebar as an overlay on tablet widths", () => {
    assert.strictEqual(
      shellModeFor(input({ sidebarOverOpen: true, width: 820 })),
      "over"
    );
    assert.strictEqual(
      shellModeFor(input({ sidebarOverOpen: true, width: 1024, height: 479 })),
      "over"
    );
  });

  it("is open or rail at desktop size by the closed choice", () => {
    assert.strictEqual(
      shellModeFor(input({ height: 480, width: 1024 })),
      "open"
    );
    assert.strictEqual(
      shellModeFor(input({ height: 480, sidebarClosed: true, width: 1024 })),
      "rail"
    );
    assert.strictEqual(shellModeFor(input({ sidebarClosed: true })), "rail");
    assert.strictEqual(
      shellModeFor(input({ sidebarOverOpen: true, sidebarClosed: true })),
      "rail"
    );
  });

  it("is rail at desktop width when the window is short", () => {
    assert.strictEqual(
      shellModeFor(input({ height: 479, width: 1024 })),
      "rail"
    );
    assert.strictEqual(
      shellModeFor(input({ height: 390, width: 844 })),
      "rail"
    );
  });

  it("marks only short rail windows compact", () => {
    assert.isTrue(isCompactRail(input({ height: 390, width: 844 })));
    assert.isFalse(isCompactRail(input({ height: 480, width: 844 })));
    assert.isFalse(isCompactRail(input({ height: 390, width: 390 })));
    assert.isFalse(
      isCompactRail(input({ height: 390, sidebarOverOpen: true, width: 844 }))
    );
  });
});
