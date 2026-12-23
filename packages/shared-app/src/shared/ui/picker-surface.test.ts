import { describe, expect, it } from "@effect/vitest";

import {
  isCompact,
  pickerSurface,
  sheetDialogClass,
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
    expect(sheetDialogClass(false)).toContain("w-full");

    expect(sheetDialogClass(false)).toContain("max-w-[640px]");

    expect(sheetDialogClass(false)).toContain("mx-auto");

    expect(sheetDialogClass(false)).toContain("bg-background");

    expect(sheetDialogClass(false)).not.toContain("bg-popover");

    expect(sheetDialogClass(false)).toContain("max-h-[calc(100vh-2rem)]");

    expect(sheetDialogClass(false)).toContain("overflow-y-auto");
  });
});
