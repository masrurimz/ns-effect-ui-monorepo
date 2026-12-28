// oxlint-disable eslint/no-redeclare -- the schema value and its derived type intentionally share the ChartSpec name
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

export const ChartSpec = UiSchema.TaggedEnum({
  Area: {
    curve: Schema.Literals(["linear", "monotone"]),
    stacked: Schema.Boolean,
  },
  Bar: {
    layout: Schema.Literals(["vertical", "horizontal"]),
    stacked: Schema.Boolean,
  },
  Line: {
    curve: Schema.Literals(["linear", "monotone"]),
    dots: Schema.Boolean,
  },
  Pie: { innerRadius: Schema.Finite },
  Radar: { dots: Schema.Boolean },
  Radial: {},
});

export type ChartSpec = typeof ChartSpec.Type;

export const ChartRowSchema = Schema.Record(
  Schema.String,
  Schema.Union([Schema.String, Schema.Finite])
);

export type ChartRow = typeof ChartRowSchema.Type;
