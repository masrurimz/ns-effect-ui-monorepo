import { describe, expect, it } from "@effect/vitest";
import { Component } from "effect/ui";
import { Swipe } from "effect/ui/kit";

import {
  isCompact,
  pickerSurface,
  sheetDialogClass,
  sheetSwipeCloseMessage,
} from "./picker-surface.ts";

describe("pickerSurface", () => {
  it("uses a sheet on device hosts and coarse pointers", () => {
    expect(
      pickerSurface({
        host: "device",
        pointer: "fine",
        width: 1440,
      })
    ).toBe("sheet");
    expect(
      pickerSurface({
        host: "web",
        pointer: "coarse",
        width: 1440,
      })
    ).toBe("sheet");
  });

  it("uses a sheet below the small width and a popover above it on web", () => {
    expect(
      pickerSurface({
        host: "web",
        pointer: "fine",
        width: 767,
      })
    ).toBe("sheet");
    expect(
      pickerSurface({
        host: "web",
        pointer: "fine",
        width: 768,
      })
    ).toBe("popover");
  });

  it("is compact on device hosts, below 768, and coarse pointers at any width", () => {
    expect(isCompact({ host: "device", pointer: "fine", width: 1440 })).toBe(
      true
    );
    expect(isCompact({ host: "web", pointer: "fine", width: 767 })).toBe(true);
    expect(isCompact({ host: "web", pointer: "coarse", width: 1024 })).toBe(
      true
    );
    expect(isCompact({ host: "web", pointer: "fine", width: 768 })).toBe(false);
    expect(isCompact({ host: "web", pointer: "fine", width: 1440 })).toBe(
      false
    );
  });

  it("gives a coarse 1024 tablet the page composer surface", () => {
    expect(
      pickerSurface({
        host: "web",
        pointer: "coarse",
        width: 1024,
      })
    ).toBe("sheet");
  });
});

describe("sheetDialogClass", () => {
  it("keeps device sheets full-bleed for the padding compensation", () => {
    expect(sheetDialogClass(true)).not.toContain("w-full");

    expect(sheetDialogClass(true)).not.toContain("mx-auto");
  });

  it("caps web sheets at 640 and centres them", () => {
    expect(sheetDialogClass(false)).toContain("w-[min(640px,calc(100%-1rem))]");

    expect(sheetDialogClass(false)).toContain("max-w-[640px]");

    expect(sheetDialogClass(false)).toContain("mx-auto");

    expect(sheetDialogClass(false)).toContain("bg-popover");

    expect(sheetDialogClass(false)).not.toContain("bg-background");

    expect(sheetDialogClass(false)).toContain("rounded-sheet");

    expect(sheetDialogClass(false)).toContain("max-h-[calc(100dvh-1rem)]");

    expect(sheetDialogClass(false)).toContain("overflow-y-auto");
  });

  it("uses the raised colour on device sheets", () => {
    expect(sheetDialogClass(true)).toContain("bg-popover");

    expect(sheetDialogClass(true)).toContain("rounded-t-[28px]");
  });
});

describe("sheetSwipeCloseMessage", () => {
  const [started, cancelled, dismissed] = Swipe.Event.members;

  it("closes on a dismissed downward swipe with the cancel message", () => {
    expect(
      sheetSwipeCloseMessage(dismissed.make({ direction: "down" }), "cancelled")
    ).toBe("cancelled");
  });

  it("does not close on a short drag that the swipe cancels", () => {
    expect(sheetSwipeCloseMessage(cancelled.make({}), "cancelled")).toBe(
      Component.noop
    );
    expect(sheetSwipeCloseMessage(started.make({}), "cancelled")).toBe(
      Component.noop
    );
  });

  it("does not close on a dismissed swipe in another direction", () => {
    expect(
      sheetSwipeCloseMessage(dismissed.make({ direction: "up" }), "cancelled")
    ).toBe(Component.noop);
  });
});
