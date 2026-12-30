import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import * as Arr from "effect/Array";
import * as Rec from "effect/Record";

export const palettePath = fileURLToPath(
  new URL("../packages/shared-app/src/styles/palettes.css", import.meta.url)
);

export const chartDefaultsPath = fileURLToPath(
  new URL(
    "../packages/shared-app/src/shared/ui/blocks/chart/chart-defaults.ts",
    import.meta.url
  )
);

export const appHue = "violet";

const hues = {
  blue: [245, 0.13],
  honey: [75, 0.095],
  indigo: [275, 0.15],
  plum: [335, 0.14],
  slate: [255, 0.025],
  violet: [300, 0.15],
} as const;

export type HueName = keyof typeof hues;

export const hueNames = Rec.keys(hues);

export type Mode = "dark" | "light";

const neutrals = {
  accent: { dark: [0.32, 0.009], light: [0.93, 0.006] },
  background: { dark: [0.198, 0.005], light: [0.97, 0.003] },
  border: { dark: [0.31, 0.004], light: [0.905, 0.004] },
  card: { dark: [0.25, 0.005], light: [1, 0] },
  foreground: { dark: [0.95, 0.002], light: [0.21, 0.006] },
  frame: { dark: [0.15, 0.006], light: [0.935, 0.006] },
  input: { dark: [0.6, 0.006], light: [0.62, 0.006] },
  muted: { dark: [0.3, 0.007], light: [0.918, 0.006] },
  "muted-foreground": { dark: [0.78, 0.008], light: [0.45, 0.008] },
  popover: { dark: [0.27, 0.006], light: [1, 0] },
  secondary: { dark: [0.33, 0.008], light: [0.918, 0.006] },
} as const;

const navSteps = {
  "nav-1": { dark: [0.205, 0.012], light: [0.912, 0.011] },
  "nav-2": { dark: [0.26, 0.02], light: [0.888, 0.017] },
  "nav-3": { dark: [0.42, 0.62], light: [0.8, 0.62] },
} as const;

export const neutralRoles: readonly PaletteRole[] = [
  ...Rec.keys(neutrals),
  "nav-1",
  "nav-2",
];

const roles = {
  brand: { dark: [0.81, 0.85], light: [0.45, 1] },
  "brand-foreground": { dark: [0.23, 0.45], light: [1, 0] },
  "brand-soft": { dark: [0.335, 0.28], light: [0.915, 0.27] },
  "brand-soft-foreground": { dark: [0.86, 0.75], light: [0.39, 0.9] },
  "brand-wash": { dark: [0.25, 0.14], light: [0.955, 0.1] },
  lit: { dark: [0.62, 0.9], light: [0.64, 1] },
  "nav-foreground": { dark: [0.96, 0.12], light: [0.24, 0.6] },
  ring: { dark: [0.81, 0.85], light: [0.45, 1] },
} as const;

const series = {
  "chart-2": { dark: [0.65, 0.15, 60], light: [0.68, 0.12, 40] },
  "chart-3": { dark: [0.55, 0.15, 250], light: [0.68, 0.15, 290] },
  "chart-4": { dark: [0.55, 0.15, 350], light: [0.6, 0.12, 210] },
  "chart-5": { dark: [0.65, 0.08, 150], light: [0.55, 0.15, 120] },
} as const;

const aliases = {
  "accent-foreground": "foreground",
  "card-foreground": "foreground",
  "chart-1": "brand",
  "popover-foreground": "foreground",
  primary: "brand",
  "primary-foreground": "brand-foreground",
  "secondary-foreground": "foreground",
} as const;

const encode = (linear: number): string => {
  const clamped = Math.min(1, Math.max(0, linear));

  const gamma =
    clamped <= 0.0031308
      ? clamped * 12.92
      : 1.055 * clamped ** (1 / 2.4) - 0.055;

  return Math.round(gamma * 255)
    .toString(16)
    .padStart(2, "0");
};

export const oklchToHex = (
  lightness: number,
  chroma: number,
  hue: number
): string => {
  const radians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(radians);
  const b = chroma * Math.sin(radians);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map(encode)
    .join("")}`;
};

export type PaletteRole =
  | keyof typeof aliases
  | keyof typeof navSteps
  | keyof typeof roles
  | keyof typeof neutrals
  | keyof typeof series;

export const paletteFor = (name: HueName, mode: Mode) => {
  const [hue, chroma] = hues[name];

  const base = Rec.map(roles, (role) =>
    oklchToHex(role[mode][0], role[mode][1] * chroma, hue)
  );

  const plain = Rec.map(neutrals, (role) =>
    oklchToHex(role[mode][0], role[mode][1], hue)
  );

  const nav = {
    "nav-1": oklchToHex(
      navSteps["nav-1"][mode][0],
      navSteps["nav-1"][mode][1],
      hue
    ),
    "nav-2": oklchToHex(
      navSteps["nav-2"][mode][0],
      navSteps["nav-2"][mode][1],
      hue
    ),
    "nav-3": oklchToHex(
      navSteps["nav-3"][mode][0],
      navSteps["nav-3"][mode][1] * chroma,
      hue
    ),
  };

  const merged = { ...plain, ...base, ...nav };

  return {
    ...merged,
    ...Rec.map(series, (tone) =>
      oklchToHex(tone[mode][0], tone[mode][1], tone[mode][2])
    ),
    ...Rec.map(aliases, (source) => merged[source]),
  } satisfies Record<PaletteRole, string>;
};

const declarations = (name: HueName, mode: Mode, indent: string): string =>
  Arr.join(
    Arr.map(
      Rec.toEntries(paletteFor(name, mode)),
      ([role, value]) => `${indent}--${role}: ${value};`
    ),
    "\n"
  );

export const renderPalettes = (): string =>
  `${[
    "/* Generated by `bun scripts/palette.ts`. Edit the hues there. */",
    `[data-theme="app"],\n.ns-light {\n${declarations(appHue, "light", "  ")}\n}`,
    `[data-theme="app"].dark,\n.ns-dark {\n${declarations(appHue, "dark", "  ")}\n}`,
    ...Arr.map(
      hueNames,
      (name) =>
        `@utility hue-${name} {\n${declarations(name, "light", "  ")}\n\n  @variant dark {\n${declarations(name, "dark", "    ")}\n  }\n}`
    ),
  ].join("\n\n")}\n`;

const chartColors = (mode: Mode): string => {
  const palette = paletteFor(appHue, mode);

  const tones = Arr.map(
    ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const,
    (tone) => `      "${tone}": "${palette[tone]}",`
  );

  return [
    `  ${mode}: {`,
    `    axis: "${palette["muted-foreground"]}",`,
    `    grid: "${palette.border}",`,
    "    series: {",
    ...tones,
    "    },",
    "  },",
  ].join("\n");
};

export const renderChartDefaults = (): string =>
  [
    "export const chartDefaults = {",
    chartColors("dark"),
    chartColors("light"),
    "} as const;",
    "",
  ].join("\n");

if (import.meta.main) {
  writeFileSync(palettePath, renderPalettes());
  writeFileSync(chartDefaultsPath, renderChartDefaults());
}
