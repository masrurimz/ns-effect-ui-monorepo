import * as Arr from "effect/Array";
import * as Rec from "effect/Record";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

export const ChartPaletteSchema = Schema.Struct({
  axis: Schema.String,
  grid: Schema.String,
  series: Schema.Struct({
    "chart-1": Schema.String,
    "chart-2": Schema.String,
    "chart-3": Schema.String,
    "chart-4": Schema.String,
    "chart-5": Schema.String,
  }),
});

export type ChartPalette = typeof ChartPaletteSchema.Type;

export const readChartPalette = (
  read: (variable: string) => string
): ChartPalette | null => {
  const palette = {
    axis: read("--muted-foreground"),
    grid: read("--border"),
    series: {
      "chart-1": read("--chart-1"),
      "chart-2": read("--chart-2"),
      "chart-3": read("--chart-3"),
      "chart-4": read("--chart-4"),
      "chart-5": read("--chart-5"),
    },
  };

  return Arr.every(
    [palette.axis, palette.grid, ...Rec.values(palette.series)],
    (colour) => colour !== ""
  )
    ? palette
    : null;
};

export const withAlpha = (hex: string, alpha: number): string => {
  const digits = Str.slice(hex, 1);

  const value = Number.parseInt(
    digits.length === 3 ? Str.replaceAll(/./gu, "$&$&")(digits) : digits,
    16
  );

  const red = Math.floor(value / 65_536) % 256;

  const green = Math.floor(value / 256) % 256;

  const blue = value % 256;

  return `rgba(${red},${green},${blue},${alpha})`;
};
