import { Option } from "effect";
import * as Schema from "effect/Schema";

export const MetricSchema = Schema.Literals([
  "M1",
  "M2",
  "M2k",
  "M2v",
  "M3",
  "M4",
  "M5",
  "M6",
  "M7",
]);

export type Metric = typeof MetricSchema.Type;

const UnitSchema = Schema.Literals(["ms", "MB", "count"]);

type Unit = typeof UnitSchema.Type;

export const BenchResultSchema = Schema.Struct({
  metric: MetricSchema,
  run: Schema.Finite,
  unit: UnitSchema,
  value: Schema.Finite,
});

export type BenchResult = typeof BenchResultSchema.Type;

export const BenchCheckSchema = Schema.Struct({
  name: Schema.String,
  ok: Schema.Boolean,
});

export type BenchCheck = typeof BenchCheckSchema.Type;

const units: Record<Metric, Unit> = {
  M1: "ms",
  M2: "ms",
  M2k: "ms",
  M2v: "ms",
  M3: "ms",
  M4: "ms",
  M5: "MB",
  M6: "count",
  M7: "count",
};

const metricList = MetricSchema.literals;

const isValidBenchResult = (result: BenchResult): boolean =>
  result.unit === units[result.metric] &&
  Number.isFinite(result.value) &&
  result.value >= 0 &&
  Number.isInteger(result.run) &&
  result.run >= 1;

const decodeMarked = <A>(
  line: string,
  marker: string,
  schema: Schema.Codec<A>
): Option.Option<A> => {
  const at = line.indexOf(`${marker} `);

  if (at === -1) {
    return Option.none();
  }

  const jsonStart = line.indexOf("{", at);
  const jsonEnd = line.lastIndexOf("}");

  if (jsonStart === -1 || jsonEnd < jsonStart) {
    return Option.none();
  }

  return Schema.decodeUnknownOption(Schema.fromJsonString(schema))(
    line.slice(jsonStart, jsonEnd + 1)
  );
};

export const parseLogcat = (text: string): BenchResult[] =>
  text
    .split(/\r?\n/u)
    .flatMap((line) =>
      Option.toArray(
        Option.filter(
          decodeMarked(line, "BENCH_RESULT", BenchResultSchema),
          isValidBenchResult
        )
      )
    );

export const parseChecks = (text: string): BenchCheck[] =>
  text
    .split(/\r?\n/u)
    .flatMap((line) =>
      Option.toArray(decodeMarked(line, "BENCH_CHECK", BenchCheckSchema))
    );

export const median = (values: readonly number[]): number => {
  if (values.length === 0) {
    throw new Error("Cannot calculate a median without samples");
  }

  const sorted = [...values].toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    const middleValue = sorted[middle];

    if (middleValue === undefined) {
      throw new Error("Cannot calculate a median without samples");
    }

    return middleValue;
  }

  const lower = sorted[middle - 1];
  const upper = sorted[middle];

  if (lower === undefined || upper === undefined) {
    throw new Error("Cannot calculate a median without samples");
  }

  return (lower + upper) / 2;
};

export const parseStartTime = (text: string): number => {
  const match = /^TotalTime:\s*(?<time>\d+)\s*$/mu.exec(text);

  if (match?.groups?.["time"] === undefined) {
    throw new Error("am start did not report TotalTime");
  }

  return Number(match.groups["time"]);
};

export const parsePssMb = (text: string): number => {
  const match =
    /^\s*TOTAL PSS:\s*(?<pss>\d+)\b/mu.exec(text) ??
    /^\s*TOTAL\s+(?<pss>\d+)\s+/mu.exec(text);

  if (match?.groups?.["pss"] === undefined) {
    throw new Error("dumpsys meminfo did not report total PSS");
  }

  return Number(match.groups["pss"]) / 1024;
};

export interface ModeResult extends BenchResult {
  readonly mode: string;
}

interface ModeSummary {
  median: number;
  samples: ModeResult[];
}

interface MetricSummary {
  modes: Record<string, ModeSummary>;
  unit: Unit;
}

export const summarize = (
  results: readonly ModeResult[]
): Partial<Record<Metric, MetricSummary>> => {
  const summary: Partial<Record<Metric, MetricSummary>> = {};

  for (const metric of metricList) {
    const byMode = Object.groupBy(
      results.filter((result) => result.metric === metric),
      (result) => result.mode
    );

    const modes: Record<string, ModeSummary> = {};

    for (const [mode, samples = []] of Object.entries(byMode)) {
      modes[mode] = {
        median: median(samples.map((sample) => sample.value)),
        samples,
      };
    }

    if (Object.keys(modes).length > 0) {
      summary[metric] = { modes, unit: units[metric] };
    }
  }

  return summary;
};
