import { describe, expect, it } from "@effect/vitest";
import { Component } from "effect/ui";
import { Swipe } from "effect/ui/kit";

import {
  isCompact,
  pickerSurface,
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
});
