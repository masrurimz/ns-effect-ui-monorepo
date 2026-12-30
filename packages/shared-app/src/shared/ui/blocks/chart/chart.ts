import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import * as Queue from "effect/Queue";
import * as Rec from "effect/Record";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Mount, UiSchema } from "effect/ui";
import { Canvas, Html, HtmlSubscription } from "effect/ui/html";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#ui/card";

import { ChartConfigSchema } from "./chart-config.ts";
import { chartDefaults } from "./chart-defaults.ts";
import { layoutChart, seriesColor } from "./chart-layout.ts";
import { ChartPaletteSchema, readChartPalette } from "./chart-palette.ts";
import type { ChartPalette } from "./chart-palette.ts";
import { ChartRowSchema, ChartSpec } from "./chart-spec.ts";

export const ChartPropsSchema = Schema.Struct({
  categoryKey: Schema.String,
  config: ChartConfigSchema,
  data: Schema.Array(ChartRowSchema),
  description: Schema.optional(Schema.String),
  height: Schema.Finite,
  id: Schema.String,
  series: Schema.Array(Schema.String),
  spec: ChartSpec,
  title: Schema.String,
});

export const ChartModelSchema = Schema.Struct({
  colors: Schema.NullOr(ChartPaletteSchema),
  dark: Schema.Boolean,
  selectedIndex: Schema.NullOr(Schema.Finite),
  width: Schema.Finite,
});

export const ChartMessageSchema = UiSchema.TaggedEnum({
  ChangedScheme: { dark: Schema.Boolean },
  Cleared: {},
  Measured: { width: Schema.Finite },
  Recolored: { colors: ChartPaletteSchema },
  Selected: { index: Schema.Finite },
});

interface ViewStyle {
  readonly getCssVariable: (variable: string) => string | null;
}

const isViewStyle = (style: unknown): style is ViewStyle =>
  Predicate.hasProperty(style, "getCssVariable") &&
  Predicate.isFunction(style.getCssVariable);

const themeColors = (node: Element): ChartPalette | null => {
  const viewStyle: unknown = "style" in node ? node.style : undefined;

  if (isViewStyle(viewStyle)) {
    return readChartPalette((variable) =>
      Str.trim(viewStyle.getCssVariable(variable) ?? "")
    );
  }

  if (!("getComputedStyle" in globalThis)) {
    return null;
  }

  const style = getComputedStyle(node);

  return readChartPalette((variable) =>
    Str.trim(style.getPropertyValue(variable))
  );
};

export const ReadChartColors = Mount.makeStream(
  "ReadChartColors",
  { args: {} },
  (node: Element, _args, changes) =>
    Stream.callback<ChartPalette>((queue) =>
      Effect.gen(function* runRead() {
        let last = "";

        const send = () => {
          const colors = themeColors(node);

          if (colors === null) {
            return;
          }

          const next = Arr.join(
            [colors.axis, colors.grid, ...Rec.values(colors.series)],
            " "
          );

          if (next !== last) {
            last = next;
            Queue.offerUnsafe(queue, colors);
          }
        };

        yield* Effect.sync(send);
        yield* Effect.forkScoped(
          Stream.runForEach(Stream.tick("300 millis"), () => Effect.sync(send))
        );
        yield* Stream.runForEach(changes, () => Effect.void);
      })
    )
);

interface MeasurableNode {
  readonly addEventListener: (type: string, listener: () => void) => void;
  readonly clientWidth?: number | undefined;
  readonly getActualSize?: (() => { readonly width: number }) | undefined;
  readonly getBoundingClientRect?:
    | (() => { readonly width: number })
    | undefined;
  readonly removeEventListener: (type: string, listener: () => void) => void;
}

const measureNodeWidth = (node: MeasurableNode): number => {
  if (node.getBoundingClientRect !== undefined) {
    const { width } = node.getBoundingClientRect();

    if (width > 0) {
      return width;
    }
  }

  if (node.getActualSize !== undefined) {
    const { width } = node.getActualSize();

    if (width > 0) {
      return width;
    }
  }

  if (node.clientWidth !== undefined && node.clientWidth > 0) {
    return node.clientWidth;
  }

  return 0;
};

export const MeasureChartWidth = Mount.makeStream(
  "MeasureChartWidth",
  { args: {} },
  (node: MeasurableNode & Element, _args, changes) =>
    Stream.callback<number>((queue) =>
      Effect.gen(function* runMeasure() {
        let lastWidth = 0;

        let observer: ResizeObserver | undefined;

        const send = () => {
          const width = Math.round(measureNodeWidth(node));

          if (width > 0 && width !== lastWidth) {
            lastWidth = width;
            Queue.offerUnsafe(queue, width);
          }
        };

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            observer?.disconnect();
            node.removeEventListener("layoutChanged", send);
          })
        );
        yield* Effect.sync(() => {
          send();

          if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(send);
            observer.observe(node);
          }

          node.addEventListener("layoutChanged", send);
        });
        yield* Effect.forkScoped(
          Stream.runForEach(Stream.tick("300 millis"), () => Effect.sync(send))
        );
        yield* Stream.runForEach(changes, () => Effect.void);
      })
    )
);

export const Chart = Html.component({
  message: ChartMessageSchema,
  model: ChartModelSchema,
  name: "Chart",
  props: ChartPropsSchema,
}).make({
  init: () => ({ colors: null, dark: false, selectedIndex: null, width: 0 }),
  subscriptions: () => [
    HtmlSubscription.onMediaQuery("(prefers-color-scheme: dark)", (dark) =>
      ChartMessageSchema.ChangedScheme({ dark })
    ),
  ],
  update: {
    ChangedScheme: ($, { dark }) => $.evolve({ dark }),
    Cleared: ($) => $.evolve({ selectedIndex: null }),
    Measured: ($, { width }) => $.evolve({ width }),
    Recolored: ($, { colors }) => $.evolve({ colors }),
    Selected: ($, { index }) =>
      $.evolve({
        selectedIndex: $.model.selectedIndex === index ? null : index,
      }),
  },
  view: (h, model) => {
    const { width } = model;

    const palette =
      model.colors ?? chartDefaults[model.dark ? "dark" : "light"];

    const selectedIndex =
      model.selectedIndex !== null &&
      model.selectedIndex >= 0 &&
      model.selectedIndex < h.props.data.length
        ? model.selectedIndex
        : null;

    const categorical =
      Predicate.isTagged("Pie")(h.props.spec) ||
      Predicate.isTagged("Radial")(h.props.spec);

    const layout = layoutChart({
      categoryKey: h.props.categoryKey,
      config: h.props.config,
      data: h.props.data,
      height: h.props.height,
      palette,
      selectedIndex,
      series: h.props.series,
      spec: h.props.spec,
      width,
    });

    const selectedRow =
      selectedIndex === null ? undefined : h.props.data.at(selectedIndex);

    const firstSeries = h.props.series[0] ?? "";

    const legendKeys = categorical
      ? Arr.map(h.props.data, (row) => String(row[h.props.categoryKey] ?? ""))
      : h.props.series;

    const columnKeys = categorical ? [firstSeries] : h.props.series;

    const legendLabel = (key: string): string =>
      categorical ? key : (h.props.config[key]?.label ?? key);

    const columnLabel = (key: string): string =>
      h.props.config[key]?.label ?? key;

    const legend = h.div
      .class("flex flex-row flex-wrap gap-3")
      .style({ marginLeft: `${layout.plotLeft}px` })
      .children(
        Arr.map(legendKeys, (key) => {
          const color = seriesColor(h.props.config, palette, key);

          return h.div
            .class("flex flex-row items-center gap-1.5")
            .children(
              h.span
                .class("h-2.5 w-2.5 rounded-sm")
                .style({ backgroundColor: color }),
              h.span
                .class("text-xs text-muted-foreground")
                .children(legendLabel(key))
            );
        })
      );

    return Card(h, { class: "w-full min-w-0" }).children(
      CardHeader(h).children(
        CardTitle(h).children(h.props.title),
        h.props.description === undefined
          ? undefined
          : CardDescription(h).children(h.props.description)
      ),
      CardContent(h).children(
        h.figure
          .id(h.props.id)
          .class("flex flex-col gap-3 w-full min-w-0")
          .onMount(
            ReadChartColors({}).pipe(
              Mount.map((colors) => ChartMessageSchema.Recolored({ colors }))
            )
          )
          .children(
            layout.hasData
              ? h.div.class("flex flex-col gap-3 w-full min-w-0").children(
                  h.div
                    .class("w-full min-w-0")
                    .onMount(
                      MeasureChartWidth({}).pipe(
                        Mount.map((measuredWidth) =>
                          ChartMessageSchema.Measured({ width: measuredWidth })
                        )
                      )
                    )
                    .children(
                      Canvas.view(h, {
                        height: h.props.height,
                        onPointerDown: ({ x, y }) => {
                          const index = layout.hit(x, y);

                          return index === null
                            ? ChartMessageSchema.Cleared()
                            : ChartMessageSchema.Selected({ index });
                        },
                        pixelRatio: "auto",
                        shapes: layout.shapes,
                        width,
                      })
                        .attr("role", "img")
                        .attr("aria-label", h.props.title)
                        .children(h.props.title)
                    ),
                  selectedRow === undefined
                    ? undefined
                    : h.div
                        .id(`${h.props.id}-tooltip`)
                        .attr("role", "status")
                        .class(
                          "rounded-xl border border-border bg-popover px-2.5 py-1.5 text-xs shadow-float ring-1 ring-border/60"
                        )
                        .children(
                          h.p
                            .class("font-semibold text-foreground")
                            .children(
                              String(selectedRow[h.props.categoryKey] ?? "")
                            ),
                          Arr.map(columnKeys, (key) => {
                            const color = categorical
                              ? seriesColor(
                                  h.props.config,
                                  palette,
                                  String(selectedRow[h.props.categoryKey] ?? "")
                                )
                              : seriesColor(h.props.config, palette, key);

                            return h.div
                              .class(
                                "flex flex-row items-center justify-between gap-3"
                              )
                              .children(
                                h.div
                                  .class("flex flex-row items-center gap-1.5")
                                  .children(
                                    h.span
                                      .class("h-2.5 w-2.5 rounded-sm")
                                      .style({ backgroundColor: color }),
                                    h.span.children(columnLabel(key))
                                  ),
                                h.span.children(String(selectedRow[key] ?? 0))
                              );
                          })
                        ),
                  h.table
                    .class("sr-only")
                    .children(
                      h.caption.children(h.props.title),
                      h.thead.children(
                        h.tr.children(
                          h.th.children(""),
                          ...Arr.map(columnKeys, (key) =>
                            h.th.children(columnLabel(key))
                          )
                        )
                      ),
                      h.tbody.children(
                        Arr.map(h.props.data, (row) =>
                          h.tr.children(
                            h.th.children(
                              String(row[h.props.categoryKey] ?? "")
                            ),
                            ...Arr.map(columnKeys, (key) =>
                              h.td.children(String(row[key] ?? 0))
                            )
                          )
                        )
                      )
                    )
                )
              : h.p
                  .class("text-sm text-muted-foreground")
                  .children("No data yet")
          )
      ),
      layout.hasData ? CardFooter(h).children(legend) : undefined
    );
  },
});
