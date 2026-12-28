import * as Str from "effect/String";

import type { ChartTone } from "./chart-config.ts";

export type ChartColorScheme = "light" | "dark";

export interface ChartPalette {
  readonly axis: string;
  readonly grid: string;
  readonly series: Readonly<Record<ChartTone, string>>;
}

const lightPalette: ChartPalette = {
  axis: "#646464",
  grid: "#e0e0e0",
  series: {
    "chart-1": "#4f46e5",
    "chart-2": "#d97706",
    "chart-3": "#0d9488",
    "chart-4": "#be123c",
    "chart-5": "#0284c7",
  },
};

const darkPalette: ChartPalette = {
  axis: "#b4b4b4",
  grid: "#313131",
  series: {
    "chart-1": "#6366f1",
    "chart-2": "#fcd34d",
    "chart-3": "#5eead4",
    "chart-4": "#f43f5e",
    "chart-5": "#38bdf8",
  },
};

export const chartPalette = (scheme: ChartColorScheme): ChartPalette =>
  scheme === "dark" ? darkPalette : lightPalette;

export const withAlpha = (hex: string, alpha: number): string => {
  const value = Number.parseInt(Str.slice(hex, 1), 16);

  const red = Math.floor(value / 65_536) % 256;

  const green = Math.floor(value / 256) % 256;

  const blue = value % 256;

  return `rgba(${red},${green},${blue},${alpha})`;
};
