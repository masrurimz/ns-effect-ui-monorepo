import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  BackButton,
  Chart,
  ChartSpec,
  PageTitle,
} from "../../../shared/ui/blocks/index.ts";
import type { ChartConfig } from "../../../shared/ui/blocks/index.ts";

export const ChartsPagePropsSchema = Schema.Struct({});

export type ChartsPageProps = typeof ChartsPagePropsSchema.Type;

export const ChartsPageModelSchema = Schema.Struct({});

export type ChartsPageModel = typeof ChartsPageModelSchema.Type;

export const ChartsPageEventsSchema = UiSchema.TaggedEnum({
  RequestedClose: {},
});

export type ChartsPageEvent = typeof ChartsPageEventsSchema.Type;

export const ChartsPageMessageSchema = UiSchema.TaggedEnum({
  ClickedBack: {},
});

export type ChartsPageMessage = typeof ChartsPageMessageSchema.Type;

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

const skillConfig: ChartConfig = {
  benchmark: { label: "Benchmark", tone: "chart-2" },
  current: { label: "Current", tone: "chart-1" },
};

const skillData = [
  { benchmark: 150, current: 186, skill: "TypeScript" },
  { benchmark: 180, current: 165, skill: "Effect UI" },
  { benchmark: 120, current: 145, skill: "NativeScript" },
  { benchmark: 160, current: 190, skill: "CSS" },
  { benchmark: 140, current: 132, skill: "Testing" },
  { benchmark: 170, current: 158, skill: "Backend" },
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
  {
    categoryKey: "skill",
    config: skillConfig,
    data: skillData,
    description: "Current skill scores against the benchmark.",
    height: 240,
    id: "radar-chart",
    series: ["current", "benchmark"],
    spec: ChartSpec.Radar({ dots: true }),
    title: "Radar",
  },
];

export const ChartsPageNoDeps = Html.component({
  events: ChartsPageEventsSchema,
  message: ChartsPageMessageSchema,
  model: ChartsPageModelSchema,
  name: "ChartsPage",
  props: ChartsPagePropsSchema,
}).make({
  init: () => ({}),
  update: {
    ClickedBack: ($) => $.emit(ChartsPageEventsSchema.RequestedClose()),
  },
  view: (h) =>
    h.main
      .class(
        "flex flex-col gap-6 w-full max-w-6xl mx-auto p-4 pb-24 md:p-6 md:pb-24 lg:p-8 landscape:pb-6 bg-background text-foreground"
      )
      .children(
        h.header.class("flex flex-col items-start gap-3").children(
          BackButton(h, {
            id: "back-to-tasks-btn",
            label: "Back to tasks",
            onClick: ChartsPageMessageSchema.ClickedBack(),
          }),
          h.div
            .class("flex flex-col")
            .children(
              PageTitle(h, "Charts"),
              h.p
                .class("m-0 text-sm leading-5 text-muted-foreground")
                .children("Every chart in the kit, on sample data.")
            )
        ),
        h.section
          .class(
            "grid grid-cols-1 gap-4 landscape:max-lg:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 items-start"
          )
          .children(
            ...Arr.map(charts, (chart) =>
              Chart(h, { key: chart.id, props: chart })
            )
          )
      ),
});

export const ChartsPage = ChartsPageNoDeps;
