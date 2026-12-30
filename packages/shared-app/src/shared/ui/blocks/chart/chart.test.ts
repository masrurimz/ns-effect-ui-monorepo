import { describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { Canvas } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import type { ChartConfig } from "./chart-config.ts";
import { chartDefaults } from "./chart-defaults.ts";
import { layoutChart } from "./chart-layout.ts";
import { ChartSpec } from "./chart-spec.ts";
import { Chart, MeasureChartWidth, ReadChartColors } from "./chart.ts";

const config: ChartConfig = {
  done: { label: "Done", tone: "chart-2" },
  open: { label: "Open", tone: "chart-1" },
};

const spec = ChartSpec.Bar({ layout: "vertical", stacked: true });

const props = {
  categoryKey: "day",
  config,
  data: [
    { day: "Mon", done: 1, open: 2 },
    { day: "Tue", done: 3, open: 1 },
  ],
  height: 192,
  id: "day-chart",
  series: ["open", "done"],
  spec,
  title: "Tasks by Day",
};

const emptyProps: typeof props = { ...props, data: [] };

const zeroProps: typeof props = {
  ...props,
  data: [{ day: "Mon", done: 0, open: 0 }],
};

const paintArgs = (selectedIndex: number | null) =>
  Canvas.Paint({
    height: 192,
    listen: ["pointerdown"],
    pixelRatio: "auto",
    shapes: layoutChart({
      categoryKey: "day",
      config,
      data: props.data,
      height: 192,
      palette: chartDefaults.light,
      selectedIndex,
      series: ["open", "done"],
      spec,
      width: 320,
    }).shapes,
    width: 320,
  });

const pressed = {
  alt: false,
  button: 0,
  ctrl: false,
  meta: false,
  pointerId: 1,
  pointerType: "mouse" as const,
  shift: false,
};

describe("Chart", () => {
  it.effect("selects a bar on pointer press and shows its tooltip", () =>
    Effect.gen(function* run() {
      const scene = yield* HtmlScene.make(Chart, props);

      scene
        .expectMount(ReadChartColors({}))
        .expectMount(MeasureChartWidth({}))
        .mounted(MeasureChartWidth, 320)
        .expectMount(paintArgs(null))
        .mounted(Canvas.Paint, {
          ...pressed,
          event: "pointerdown",
          x: 60,
          y: 60,
        })
        .expectMount(paintArgs(0))
        .expect(Locator.attr("id", "day-chart-tooltip"))
        .toExist();
    })
  );

  it.effect("shows the empty state without data", () =>
    Effect.gen(function* run() {
      const scene = yield* HtmlScene.make(Chart, emptyProps);

      scene
        .expectMount(ReadChartColors({}))
        .expect(Locator.text("No data yet"))
        .toExist();
    })
  );

  it.effect("shows the empty state for an all zero dataset", () =>
    Effect.gen(function* run() {
      const scene = yield* HtmlScene.make(Chart, zeroProps);

      scene
        .expectMount(ReadChartColors({}))
        .expect(Locator.text("No data yet"))
        .toExist();
    })
  );
});
