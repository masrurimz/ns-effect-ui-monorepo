import { MasonHost, NativeScriptList } from "@effect/ui-nativescript";
import type { View as NSView } from "@nativescript/core";
import { Option } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { runDashboardBench } from "./bench-dashboard.ts";
import { afterFrame, runVirtualListBench } from "./bench-virtual-list.ts";
import { withVirtualListMounts } from "./virtual-list/virtual-list-mounts.ts";

const BenchModeSchema = Schema.Literals([
  "rows",
  "list",
  "update",
  "vlist",
  "vdash",
]);

export type BenchMode = typeof BenchModeSchema.Type;

export type BenchMetric = "M2" | "M2k" | "M2v" | "M3" | "M4" | "M6" | "M7";

export type BenchModeInput = string | null | undefined;

const BenchResultSchema = Schema.Struct({
  metric: Schema.Literals(["M2", "M2k", "M2v", "M3", "M4", "M6", "M7"]),
  run: Schema.Finite,
  unit: Schema.Literals(["count", "ms"]),
  value: Schema.Finite,
});

const BenchCheckSchema = Schema.Struct({
  name: Schema.String,
  ok: Schema.Boolean,
});

export const parseBenchMode = (value: BenchModeInput): BenchMode | null =>
  Option.getOrNull(Schema.decodeUnknownOption(BenchModeSchema)(value));

export const benchResultLine = (
  metric: BenchMetric,
  value: number,
  run: number,
  unit: "count" | "ms"
): string =>
  `BENCH_RESULT ${Option.getOrElse(
    Schema.encodeOption(Schema.fromJsonString(BenchResultSchema))({
      metric,
      run,
      unit,
      value,
    }),
    () => ""
  )}`;

const emitBenchResult = (
  metric: BenchMetric,
  value: number,
  run: number
): Effect.Effect<void> => Effect.log(benchResultLine(metric, value, run, "ms"));

const BenchMessageSchema = UiSchema.TaggedEnum({ BumpRow: {} });

type BenchMessageType = typeof BenchMessageSchema.Type;

interface BenchRoot {
  send: (message: BenchMessageType) => void;
}

interface BenchRow {
  readonly id: number;
  readonly label: string;
}

const benchRows: readonly BenchRow[] = Array.from(
  { length: 500 },
  (_, index) => ({
    id: index + 1,
    label: `Row ${index + 1}`,
  })
);

const BenchModelSchema = Schema.Struct({
  list: NativeScriptList.VirtualListModel,
  version: Schema.Finite,
});

const makeBenchComponent = (mode: BenchMode) =>
  Html.component({
    message: BenchMessageSchema,
    model: BenchModelSchema,
    name: `Bench${Str.toUpperCase(
      Option.getOrElse(Str.charAt(mode, 0), () => "")
    )}${Str.slice(mode, 1)}`,
  }).make({
    init: () => ({
      list: NativeScriptList.init({
        estimatedItemHeight: 56,
        totalCount: benchRows.length,
        viewportHeight: 720,
      }),
      version: 0,
    }),
    update: {
      BumpRow: ($) => $.evolve({ version: (version) => version + 1 }),
    },
    view: (h, model) => {
      const rowText = (row: BenchRow) =>
        row.id === 1 ? `${row.label} · v${model.version}` : row.label;

      if (mode === "list") {
        const window = NativeScriptList.computeWindow(model.list, benchRows);

        return h.main
          .class("flex flex-col bg-background text-foreground w-full")
          .children(
            h.div.attr("style", `height: ${window.topSpacerPx}px`).children(""),
            ...Arr.map(window.visibleItems, ({ item }) =>
              h.div
                .key(String(item.id))
                .class(
                  "flex flex-row items-center gap-3 px-4 py-3 border-b border-border"
                )
                .children(
                  h.span.class("text-sm font-medium").children(rowText(item)),
                  h.span
                    .class("text-xs text-muted-foreground")
                    .children(`Badge ${item.id}`),
                  h.button
                    .attr("type", "button")
                    .class("text-xs")
                    .children("Action")
                )
            ),
            h.div
              .attr("style", `height: ${window.bottomSpacerPx}px`)
              .children("")
          );
      }

      return h.main
        .class("flex flex-col bg-background text-foreground w-full")
        .children(
          ...Arr.map(benchRows, (row) =>
            h.div
              .key(String(row.id))
              .class(
                "flex flex-row items-center gap-3 px-4 py-3 border-b border-border"
              )
              .children(
                h.span.class("text-sm font-medium").children(rowText(row)),
                h.span
                  .class("text-xs text-muted-foreground")
                  .children(`Badge ${row.id}`),
                h.button
                  .attr("type", "button")
                  .class("text-xs")
                  .children("Action")
              )
          )
        );
    },
  });

const startUpdateSamples = (root: BenchRoot): Effect.Effect<void> => {
  const step = (sample: number): Effect.Effect<void> => {
    if (sample > 20) {
      return Effect.void;
    }

    const dispatchAt = performance.now();

    return Effect.sync(() => {
      root.send(BenchMessageSchema.BumpRow());
    }).pipe(
      Effect.andThen(afterFrame),
      Effect.flatMap(() =>
        emitBenchResult("M3", performance.now() - dispatchAt, sample)
      ),
      Effect.andThen(step(sample + 1))
    );
  };

  return step(1);
};

const logCheck = (name: string, ok: boolean): Effect.Effect<void> =>
  Effect.log(
    `BENCH_CHECK ${Option.getOrElse(
      Schema.encodeOption(Schema.fromJsonString(BenchCheckSchema))({
        name,
        ok,
      }),
      () => ""
    )}`
  );

const logCount = (metric: "M6" | "M7", value: number): Effect.Effect<void> =>
  Effect.log(benchResultLine(metric, value, 1, "count"));

const runKitListBench = (mode: "vdash" | "vlist", container: NSView): void => {
  const runsMounts = withVirtualListMounts(() => Effect.void);

  const program = Effect.scoped(
    Effect.gen(function* program() {
      yield* mode === "vlist"
        ? runVirtualListBench(container, runsMounts, {
            check: logCheck,
            count: logCount,
            time: emitBenchResult,
          })
        : runDashboardBench(container, runsMounts, {
            check: logCheck,
            count: logCount,
          });

      return yield* Effect.never;
    })
  );

  Effect.runFork(program);
};

export const runBenchMount = (mode: BenchMode, container: NSView): void => {
  if (mode === "vlist" || mode === "vdash") {
    runKitListBench(mode, container);

    return;
  }

  const component = makeBenchComponent(mode);
  const start = performance.now();
  const metric: BenchMetric = mode === "list" ? "M2v" : "M2";

  const program = Effect.scoped(
    Effect.gen(function* program() {
      const root = yield* MasonHost.mountEffect(component, {}, container);

      if (mode === "update") {
        yield* startUpdateSamples(root);

        return;
      }

      yield* afterFrame;
      yield* emitBenchResult(metric, performance.now() - start, 1);
    })
  );

  Effect.runFork(program);
};
