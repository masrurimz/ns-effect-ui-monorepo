import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";

import { hueClasses } from "../packages/shared-app/src/shared/lib/hue.ts";
import {
  appHue,
  chartDefaultsPath,
  hueNames,
  neutralRoles,
  renderChartDefaults,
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

const oklab = ([r, g, b]: readonly [number, number, number]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ] as const;
};

const linear = (hex: string): readonly [number, number, number] => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;

    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return [r, g, b];
};

const sights = {
  deuteranopia: ([r, g, b]: readonly [number, number, number]) =>
    [
      0.29275 * r + 0.70725 * g,
      0.29275 * r + 0.70725 * g,
      -0.02234 * r + 0.02234 * g + b,
    ] as const,
  protanopia: ([r, g, b]: readonly [number, number, number]) =>
    [
      0.11238 * r + 0.88761 * g,
      0.11238 * r + 0.88761 * g,
      0.004 * r - 0.004 * g + b,
    ] as const,
  typical: (colour: readonly [number, number, number]) => colour,
};

const distance = (a: string, b: string, sight: keyof typeof sights) => {
  const [from, to] = [a, b].map((hex) => oklab(sights[sight](linear(hex))));

  return Math.hypot(
    ...(from ?? []).map((value, index) => value - (to?.[index] ?? 0))
  );
};

const chromaOf = (hex: string): number => {
  const [, a, b] = oklab(linear(hex));

  return Math.hypot(a ?? 0, b ?? 0);
};

const tones = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const;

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

it("matches the generated chart defaults", () => {
  expect(readFileSync(chartDefaultsPath, "utf-8")).toBe(renderChartDefaults());
});

it("keeps every two chart series apart and visible on a card", () => {
  const floors = {
    deuteranopia: 0.08,
    protanopia: 0.08,
    typical: 0.13,
  } as const;

  const failures = Arr.flatMap(hueNames, (hue) =>
    Arr.flatMap(["light", "dark"] as const, (mode) => {
      const palette = paletteFor(hue, mode);

      return Arr.flatMap(tones, (tone, index) => [
        ...(contrast(palette[tone], palette.card) >= 3
          ? []
          : [`${hue} ${mode} ${tone} on card`]),
        ...Arr.flatMap(tones.slice(index + 1), (other) =>
          Arr.flatMap(
            ["typical", "protanopia", "deuteranopia"] as const,
            (sight) => {
              const apart = distance(palette[tone], palette[other], sight);

              return apart >= floors[sight]
                ? []
                : [
                    `${hue} ${mode} ${tone}/${other} ${sight}: ${apart.toFixed(3)}`,
                  ];
            }
          )
        ),
      ]);
    })
  );

  expect(failures).toEqual([]);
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

    const dark = paletteFor(hue, "dark");

    const darkSteps = Arr.map(
      ["frame", "nav-1", "nav-2", "nav-3"] as const,
      (role) => luminance(dark[role])
    );

    expect(darkSteps).toEqual(darkSteps.toSorted((a, b) => a - b));
  }
});

it("steps the menu levels evenly, colour rising with depth", () => {
  const failures = Arr.flatMap(hueNames, (hue) =>
    Arr.flatMap(["light", "dark"] as const, (mode) => {
      const palette = paletteFor(hue, mode);

      const steps = Arr.map(
        ["nav-1", "nav-2", "nav-3"] as const,
        (role) => palette[role]
      );

      const lights = Arr.map(steps, (hex) => oklab(linear(hex))[0] ?? 0);

      const firstGap = Math.abs((lights[0] ?? 0) - (lights[1] ?? 0));

      const secondGap = Math.abs((lights[1] ?? 0) - (lights[2] ?? 0));

      const chromas = Arr.map(steps, chromaOf);

      return [
        ...(Math.abs(firstGap - secondGap) <= 0.005
          ? []
          : [`${hue} ${mode} gaps ${firstGap} vs ${secondGap}`]),
        ...((chromas[0] ?? 0) < (chromas[1] ?? 0) &&
        (chromas[1] ?? 0) < (chromas[2] ?? 0)
          ? []
          : [`${hue} ${mode} chroma ${chromas.join(",")}`]),
      ];
    })
  );

  expect(failures).toEqual([]);
});

it("keeps neutrals a trace of the hue", () => {
  expect(appHue).toBe("violet");
  expect(hueNames).toEqual([
    "blue",
    "honey",
    "indigo",
    "plum",
    "slate",
    "violet",
  ]);

  const slateBrand = chromaOf(paletteFor("slate", "light").brand);

  const failures = Arr.flatMap(hueNames, (hue) =>
    Arr.flatMap(["light", "dark"] as const, (mode) => {
      const palette = paletteFor(hue, mode);

      return [
        ...Arr.flatMap(neutralRoles, (role) => {
          const chroma = chromaOf(palette[role]);

          return chroma <= 0.021 ? [] : [`${hue} ${mode} ${role}: ${chroma}`];
        }),
        ...(mode === "dark"
          ? []
          : Arr.flatMap(neutralRoles, (role) => {
              const chroma = chromaOf(palette[role]);

              return chroma <= slateBrand + 0.001
                ? []
                : [`slate light ${role}: ${chroma} over brand ${slateBrand}`];
            })),
      ];
    })
  );

  expect(failures).toEqual([]);
});
