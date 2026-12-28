import * as Schema from "effect/Schema";

export const ChartToneSchema = Schema.Literals([
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
]);

export type ChartTone = typeof ChartToneSchema.Type;

export const ChartSeriesConfigSchema = Schema.Struct({
  label: Schema.String,
  tone: ChartToneSchema,
});

export type ChartSeriesConfig = typeof ChartSeriesConfigSchema.Type;

export const ChartConfigSchema = Schema.Record(
  Schema.String,
  ChartSeriesConfigSchema
);

export type ChartConfig = typeof ChartConfigSchema.Type;
