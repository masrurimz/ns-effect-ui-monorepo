import { Chart, ChartSpec } from "@ns-effect-ui/shared/kit";
import type { ChartConfig } from "@ns-effect-ui/shared/kit";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ChartColumn } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const ChartExampleMessage = UiSchema.TaggedEnum({ Ignored: {} });

const ChartExample = Html.component({
  message: ChartExampleMessage,
  model: Schema.Struct({}),
  name: "ChartExample",
  props: Schema.Struct({
    part: Schema.Literals(["bars", "lines", "shares"]),
  }),
}).make({
  init: () => ({}),
  update: { Ignored: ($) => $.model },
  view: (h) => {
    const monthConfig: ChartConfig = {
      desktop: { label: "Desktop", tone: "chart-1" },
      mobile: { label: "Mobile", tone: "chart-2" },
    };

    const monthData = [
      { desktop: 186, mobile: 80, month: "January" },
      { desktop: 305, mobile: 200, month: "February" },
      { desktop: 237, mobile: 120, month: "March" },
      { desktop: 73, mobile: 190, month: "April" },
      { desktop: 209, mobile: 130, month: "May" },
      { desktop: 214, mobile: 140, month: "June" },
    ];

    const browserConfig: ChartConfig = {
      Chrome: { label: "Chrome", tone: "chart-1" },
      Edge: { label: "Edge", tone: "chart-4" },
      Firefox: { label: "Firefox", tone: "chart-3" },
      Other: { label: "Other", tone: "chart-5" },
      Safari: { label: "Safari", tone: "chart-2" },
    };

    const browserData = [
      { browser: "Chrome", visitors: 275 },
      { browser: "Firefox", visitors: 187 },
      { browser: "Safari", visitors: 200 },
      { browser: "Edge", visitors: 173 },
      { browser: "Other", visitors: 90 },
    ];

    const charts = [
      {
        categoryKey: "month",
        config: monthConfig,
        data: monthData,
        description: "Desktop and mobile visitors by month, stacked.",
        height: 240,
        id: "stacked-bar-chart",
        series: ["desktop", "mobile"],
        spec: ChartSpec.Bar({ layout: "vertical", stacked: true }),
        title: "Stacked Bar",
      },
      {
        categoryKey: "month",
        config: monthConfig,
        data: monthData,
        description: "Desktop and mobile visitors by month, grouped.",
        height: 240,
        id: "grouped-bar-chart",
        series: ["desktop", "mobile"],
        spec: ChartSpec.Bar({ layout: "vertical", stacked: false }),
        title: "Grouped Bar",
      },
      {
        categoryKey: "month",
        config: monthConfig,
        data: monthData,
        description: "Desktop and mobile visitors by month, horizontal.",
        height: 240,
        id: "horizontal-bar-chart",
        series: ["desktop", "mobile"],
        spec: ChartSpec.Bar({ layout: "horizontal", stacked: false }),
        title: "Horizontal Bar",
      },
      {
        categoryKey: "month",
        config: monthConfig,
        data: monthData,
        description: "Desktop and mobile visitors by month, with markers.",
        height: 240,
        id: "line-chart",
        series: ["desktop", "mobile"],
        spec: ChartSpec.Line({ curve: "monotone", dots: true }),
        title: "Line with Dots",
      },
      {
        categoryKey: "month",
        config: monthConfig,
        data: monthData,
        description: "Desktop and mobile visitors by month, stacked.",
        height: 240,
        id: "stacked-area-chart",
        series: ["desktop", "mobile"],
        spec: ChartSpec.Area({ curve: "monotone", stacked: true }),
        title: "Stacked Area",
      },
      {
        categoryKey: "browser",
        config: browserConfig,
        data: browserData,
        description: "Browser share of visitors this month.",
        height: 240,
        id: "pie-chart",
        series: ["visitors"],
        spec: ChartSpec.Pie({ innerRadius: 0 }),
        title: "Pie",
      },
      {
        categoryKey: "browser",
        config: browserConfig,
        data: browserData,
        description: "Browser share of visitors this month.",
        height: 240,
        id: "donut-chart",
        series: ["visitors"],
        spec: ChartSpec.Pie({ innerRadius: 0.6 }),
        title: "Donut",
      },
      {
        categoryKey: "browser",
        config: browserConfig,
        data: browserData,
        description: "Browser share of visitors this month.",
        height: 240,
        id: "radial-chart",
        series: ["visitors"],
        spec: ChartSpec.Radial(),
        title: "Radial",
      },
    ];

    let selected: (typeof charts)[number][];

    if (h.props.part === "bars") {
      selected = Arr.filter(charts, (chart) => Str.includes(chart.id, "bar"));
    } else if (h.props.part === "lines") {
      selected = Arr.filter(
        charts,
        (chart) =>
          chart.id === "line-chart" || chart.id === "stacked-area-chart"
      );
    } else {
      selected = Arr.filter(
        charts,
        (chart) =>
          chart.id === "pie-chart" ||
          chart.id === "donut-chart" ||
          chart.id === "radial-chart"
      );
    }

    return h.section
      .class("grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2")
      .children(
        ...Arr.map(selected, (chart) =>
          Chart(h, { key: chart.id, props: chart })
        )
      );
  },
});

const chartCover: KitView = (h) =>
  Chart(h, {
    key: "chart-cover",
    props: {
      categoryKey: "month",
      config: {
        desktop: { label: "Desktop", tone: "chart-1" },
        mobile: { label: "Mobile", tone: "chart-2" },
      },
      data: [
        { desktop: 186, mobile: 80, month: "January" },
        { desktop: 305, mobile: 200, month: "February" },
        { desktop: 237, mobile: 120, month: "March" },
        { desktop: 73, mobile: 190, month: "April" },
        { desktop: 209, mobile: 130, month: "May" },
        { desktop: 214, mobile: 140, month: "June" },
      ],
      description: "Desktop and mobile visitors by month, stacked.",
      height: 96,
      id: "chart-cover",
      series: ["desktop", "mobile"],
      spec: ChartSpec.Bar({ layout: "vertical", stacked: true }),
      title: "Stacked Bar",
    },
  });

const bars: KitView = (h) =>
  ChartExample(h, { key: "bars", props: { part: "bars" } });

const lines: KitView = (h) =>
  ChartExample(h, { key: "lines", props: { part: "lines" } });

const shares: KitView = (h) =>
  ChartExample(h, { key: "shares", props: { part: "shares" } });

export const chartPage: BlockPage = {
  cover: chartCover,
  exports: ["Chart"],
  group: "Charts",
  icon: ChartColumn,
  id: "chart",
  level: "blocks",
  specimens: [
    {
      name: "bars",
      note: "Stacked, grouped and horizontal, from the charts page data.",
      title: "Bars",
      view: bars,
    },
    {
      name: "lines",
      note: "A line with markers and a stacked area.",
      title: "Lines",
      view: lines,
    },
    {
      name: "shares",
      note: "Pie, donut and radial all draw the same browser share.",
      title: "Shares",
      view: shares,
    },
  ],
  summary: "One chart shape for bars, lines and shares.",
  title: "Chart",
};
