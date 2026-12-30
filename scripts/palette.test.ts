import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";

import { hueClasses } from "../packages/shared-app/src/shared/lib/hue.ts";
import {
  hueNames,
  oklchToHex,
  paletteFor,
  palettePath,
  renderPalettes,
} from "./palette.ts";
import type { PaletteRole } from "./palette.ts";

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;

    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string): number => {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].toSorted(
    (x, y) => x - y
  );

  return (high + 0.05) / (low + 0.05);
};

const textOn: readonly (readonly [PaletteRole, readonly PaletteRole[]])[] = [
  [
    "foreground",
    ["background", "frame", "card", "popover", "nav-1", "nav-2", "accent"],
  ],
  ["muted-foreground", ["background", "frame", "card", "popover", "nav-1"]],
  ["nav-foreground", ["nav-1", "nav-2", "nav-3"]],
  ["brand-foreground", ["brand"]],
  ["brand-soft-foreground", ["brand-soft"]],
  ["brand", ["background", "card"]],
  ["secondary-foreground", ["secondary"]],
];

it("matches the generated stylesheet", () => {
  expect(readFileSync(palettePath, "utf-8")).toBe(renderPalettes());
});

it("offers a workspace exactly the hues the stylesheet defines", () => {
  expect(hueClasses.toSorted()).toEqual(
    hueNames.map((name) => `hue-${name}`).toSorted()
  );
});

it("converts known OKLCH colours", () => {
  expect(oklchToHex(1, 0, 0)).toBe("#ffffff");
  expect(oklchToHex(0.62796, 0.25768, 29.2339)).toBe("#ff0000");
  expect(oklchToHex(0.45, 0.11, 155)).toBe("#036639");
});

it("keeps text readable in every hue and both modes", () => {
  const failures = Arr.flatMap(hueNames, (hue) =>
    Arr.flatMap(["light", "dark"] as const, (mode) => {
      const palette = paletteFor(hue, mode);

      return Arr.flatMap(textOn, ([text, surfaces]) =>
        Arr.flatMap(surfaces, (surface) => {
          const ratio = contrast(palette[text], palette[surface]);

          return ratio >= 4.5
            ? []
            : [`${hue} ${mode} ${text} on ${surface}: ${ratio.toFixed(2)}`];
        })
      );
    })
  );

  expect(failures).toEqual([]);
});

it("darkens each menu level towards the current page", () => {
  for (const hue of hueNames) {
    const light = paletteFor(hue, "light");

    const steps = Arr.map(
      ["frame", "nav-1", "nav-2", "nav-3"] as const,
      (role) => luminance(light[role])
    );

    expect(steps).toEqual(steps.toSorted((a, b) => b - a));
  }
});
