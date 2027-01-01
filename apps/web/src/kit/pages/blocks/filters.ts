import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import {
  activeCount,
  FilterBar,
  FilterChoices,
  Filters,
} from "@ns-effect-ui/shared/kit";
import type { FilterDefinition, FilterValue } from "@ns-effect-ui/shared/kit";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Layers } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const FiltersExampleMessage = UiSchema.TaggedEnum({
  Changed: {
    value: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  },
  Retried: { filterId: Schema.String },
  Searched: { filterId: Schema.String, text: Schema.String },
});

const FiltersExampleModel = Schema.Struct({
  note: Schema.String,
  sourceStatus: Schema.String,
  value: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});

const definitionsFor = (sourceStatus: string): readonly FilterDefinition[] => [
  {
    group: "Work",
    id: "status",
    kind: "one",
    label: "Status",
    options: [
      { label: "Waiting", value: "waiting" },
      { label: "In progress", value: "in-progress" },
      { label: "Approved", value: "approved" },
      { label: "Done", value: "done" },
      { label: "Rejected", value: "rejected" },
    ],
  },
  {
    group: "Work",
    id: "trade",
    kind: "many",
    label: "Trade",
    options: [
      {
        count: 4,
        description: "Roof and walls",
        label: "Masonry",
        value: "masonry",
      },
      { count: 3, label: "Electrician", value: "electrician" },
      { count: 2, label: "Plumber", value: "plumber" },
      { count: 6, label: "Painter", value: "painter" },
      { count: 1, label: "Carpenter", value: "carpenter" },
    ],
  },
  {
    group: "Place",
    id: "area",
    kind: "many",
    label: "Area",
    options: [
      {
        children: [
          {
            children: [
              { label: "Kenjeran", value: "kenjeran" },
              { label: "Wonokromo", value: "wonokromo" },
              { label: "Rungkut", value: "rungkut" },
            ],
            label: "Surabaya",
            value: "surabaya",
          },
          {
            children: [
              { label: "Klojen", value: "klojen" },
              { label: "Lowokwaru", value: "lowokwaru" },
            ],
            label: "Malang",
            value: "malang",
          },
        ],
        label: "East Java",
        value: "east-java",
      },
      {
        children: [
          {
            children: [
              { label: "Tembalang", value: "tembalang" },
              { label: "Ngendi", value: "ngendi" },
            ],
            label: "Semarang",
            value: "semarang",
          },
        ],
        label: "Central Java",
        value: "central-java",
      },
    ],
  },
  {
    group: "Place",
    id: "phase",
    kind: "one",
    label: "Phase",
    options: [
      { label: "Roof", value: "roof" },
      { label: "Kitchen", value: "kitchen" },
      { label: "Bathroom", value: "bathroom" },
    ],
  },
  {
    group: "People",
    id: "worker",
    kind: "many",
    label: "Worker",
    options: [
      { label: "Pak Asep", value: "pak-asep" },
      { label: "Dewi", value: "dewi" },
      { label: "Sari Agung", value: "sari" },
    ],
    parent: { id: "phase", values: ["roof"] },
  },
  {
    group: "People",
    id: "team",
    kind: "many",
    label: "Team",
    options: [
      { count: 3, label: "Large team", value: "large" },
      { count: 5, label: "Small team", value: "small" },
      {
        count: 1,
        description: "Needs a chair",
        label: "Assisted",
        value: "assisted",
      },
    ],
  },
  {
    group: "People",
    id: "deadline",
    kind: "one",
    label: "Deadline",
    options: [],
    status: "loading",
  },
  {
    group: "People",
    id: "source",
    kind: "many",
    label: "Source",
    options: [
      { label: "Agent", value: "agent" },
      { label: "Office", value: "office" },
      { label: "Online", value: "online" },
    ],
    status: sourceStatus === "ready" ? "ready" : "failed",
  },
];

const FilterStateExample = Html.component({
  message: FiltersExampleMessage,
  model: FiltersExampleModel,
  name: "FilterStateExample",
  props: Schema.Struct({}),
  reads: { device: Device },
}).make({
  init: () => ({
    note: "",
    sourceStatus: "failed",
    value: { status: ["waiting"] },
  }),
  update: {
    Changed: ($, { value }) => $.evolve({ note: "", value }),
    Retried: ($, { filterId }) =>
      filterId === "source"
        ? $.evolve({ note: "Source choices loaded.", sourceStatus: "ready" })
        : $.evolve({ note: `Retrying ${filterId} choices.` }),
    Searched: ($, { filterId, text }) =>
      $.evolve({ note: `Searching ${filterId} choices for “${text}”.` }),
  },
  view: (h, model) => {
    const { device } = h.reads;

    const definitions = definitionsFor(model.sourceStatus);
    const count = activeCount(definitions, model.value);
    const resultText = `${Math.max(0, 26 - count * 3)} results`;
    const value: FilterValue = model.value;

    const surface =
      device.viewportNative || device.viewportWidth < 600 ? "phone" : "desktop";

    return h.div.class("flex w-full max-w-160 flex-col gap-4").children(
      FilterBar(h, {
        definitions,
        onChange: (next) => FiltersExampleMessage.Changed({ value: next }),
        value,
      }),
      model.note === ""
        ? null
        : h.p
            .attr("role", "status")
            .class("m-0 text-sm text-muted-foreground")
            .children(model.note),
      Filters(h, {
        key: "filters-surface",
        onEmit: {
          Changed: ({ value: next }) =>
            FiltersExampleMessage.Changed({ value: next }),
          Retried: ({ filterId }) =>
            FiltersExampleMessage.Retried({ filterId }),
          SearchedOptions: ({ filterId, text }) =>
            FiltersExampleMessage.Searched({ filterId, text }),
        },
        props: { definitions, resultText, surface, value },
      })
    );
  },
});

const FilterStateExampleProvided = Component.provide(FilterStateExample, [
  Device,
  Viewport.layerWeb,
  Insets.layerWeb,
  keyboardLayerWeb,
]);

const FilterChoicesExampleMessage = UiSchema.TaggedEnum({
  Drilled: { filterId: Schema.String, value: Schema.String },
  Queried: { filterId: Schema.String, text: Schema.String },
  Toggled: { filterId: Schema.String, value: Schema.String },
});

const FilterChoicesExampleModel = Schema.Struct({
  areas: Schema.Array(Schema.String),
  paths: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  queries: Schema.Record(Schema.String, Schema.String),
  trades: Schema.Array(Schema.String),
});

const choiceDefinitions = definitionsFor("failed");

const TradeChoices = Html.component({
  message: FilterChoicesExampleMessage,
  model: Schema.Struct({
    query: Schema.String,
    selected: Schema.Array(Schema.String),
  }),
  name: "TradeChoices",
}).make({
  init: () => ({ query: "", selected: ["masonry"] }),
  update: {
    Drilled: ($) => $.model,
    Queried: ($, { text }) => $.evolve({ query: text }),
    Toggled: ($, { value }) => {
      const next = Arr.contains($.model.selected, value)
        ? Arr.filter($.model.selected, (item) => item !== value)
        : [...$.model.selected, value];

      return $.evolve({ selected: next });
    },
  },
  view: (h, model) =>
    FilterChoices(h, {
      filter: tradeChoice,
      onQuery: (text) =>
        FilterChoicesExampleMessage.Queried({ filterId: "trade", text }),
      onToggle: (value) =>
        FilterChoicesExampleMessage.Toggled({ filterId: "trade", value }),
      path: [],
      query: model.query,
      selected: model.selected,
      searchTone: "field",
    }),
});

const statusChoice = Option.getOrThrow(
  Arr.findFirst(choiceDefinitions, (definition) => definition.id === "status")
);

const StatusChoices = Html.component({
  message: FilterChoicesExampleMessage,
  model: Schema.Struct({ selected: Schema.Array(Schema.String) }),
  name: "StatusChoices",
}).make({
  init: () => ({ selected: ["waiting"] }),
  update: {
    Drilled: ($) => $.model,
    Queried: ($) => $.model,
    Toggled: ($, { value }) =>
      $.evolve({
        selected: Arr.contains($.model.selected, value) ? [] : [value],
      }),
  },
  view: (h, model) =>
    FilterChoices(h, {
      filter: statusChoice,
      onToggle: (value) =>
        FilterChoicesExampleMessage.Toggled({ filterId: "status", value }),
      path: [],
      query: "",
      selected: model.selected,
    }),
});

const tradeChoice = Option.getOrThrow(
  Arr.findFirst(choiceDefinitions, (definition) => definition.id === "trade")
);

const areaChoice = Option.getOrThrow(
  Arr.findFirst(choiceDefinitions, (definition) => definition.id === "area")
);

const FilterChoicesExample = Html.component({
  message: FilterChoicesExampleMessage,
  model: FilterChoicesExampleModel,
  name: "FilterChoicesExample",
  props: Schema.Struct({
    part: Schema.Literals(["area", "trade"]),
  }),
}).make({
  init: () => ({
    areas: ["east-java"],
    paths: {},
    queries: {},
    trades: ["masonry"],
  }),
  update: {
    Drilled: ($, { filterId, value }) =>
      $.evolve({
        paths: {
          ...$.model.paths,
          [filterId]: [...($.model.paths[filterId] ?? []), value],
        },
      }),
    Queried: ($, { filterId, text }) =>
      $.evolve({ queries: { ...$.model.queries, [filterId]: text } }),
    Toggled: ($, { filterId, value }) => {
      if (filterId === "trade") {
        const next = Arr.contains($.model.trades, value)
          ? Arr.filter($.model.trades, (item) => item !== value)
          : [...$.model.trades, value];

        return $.evolve({ trades: next });
      }

      const next = Arr.contains($.model.areas, value)
        ? Arr.filter($.model.areas, (item) => item !== value)
        : [...$.model.areas, value];

      return $.evolve({ areas: next });
    },
  },
  view: (h, model) => {
    if (h.props.part === "trade") {
      return h.div
        .class("flex w-full max-w-120 flex-col gap-4")
        .children(
          TradeChoices(h, { key: "trade" }),
          StatusChoices(h, { key: "status" })
        );
    }

    return h.div.class("flex w-full max-w-120 flex-col gap-4").children(
      FilterChoices(h, {
        filter: areaChoice,
        onDrill: (option) =>
          FilterChoicesExampleMessage.Drilled({
            filterId: "area",
            value: option.value,
          }),
        onQuery: (text) =>
          FilterChoicesExampleMessage.Queried({ filterId: "area", text }),
        onToggle: (value) =>
          FilterChoicesExampleMessage.Toggled({ filterId: "area", value }),
        path: model.paths.area ?? [],
        query: model.queries.area ?? "",
        selected: model.areas,
        searchTone: "field",
      })
    );
  },
});

const allFilters: KitView = (h) =>
  FilterStateExampleProvided(h, { key: "all-filters" });

const singleAndMany: KitView = (h) =>
  FilterChoicesExample(h, { key: "single-and-many", props: { part: "trade" } });

const nestedAreas: KitView = (h) =>
  FilterChoicesExample(h, { key: "nested-areas", props: { part: "area" } });

const FiltersCover = Html.component({
  message: FilterChoicesExampleMessage,
  model: Schema.Struct({ selected: Schema.Array(Schema.String) }),
  name: "FiltersCover",
}).make({
  init: () => ({ selected: ["masonry"] }),
  update: {
    Drilled: ($) => $.model,
    Queried: ($) => $.model,
    Toggled: ($, { value }) => {
      const next = Arr.contains($.model.selected, value)
        ? Arr.filter($.model.selected, (item) => item !== value)
        : [...$.model.selected, value];

      return $.evolve({ selected: next });
    },
  },
  view: (h, model) =>
    FilterChoices(h, {
      filter: tradeChoice,
      onToggle: (value) =>
        FilterChoicesExampleMessage.Toggled({ filterId: "trade", value }),
      path: [],
      query: "",
      selected: model.selected,
      searchTone: "field",
    }),
});

const filtersCover: KitView = (h) => FiltersCover(h, { key: "filters-cover" });

export const filtersPage: BlockPage = {
  cover: filtersCover,
  exports: ["FilterBar", "Filters", "FilterChoices"],
  group: "Lists",
  icon: Layers,
  id: "filters",
  level: "blocks",
  specimens: [
    {
      name: "allFilters",
      note: "Applied tokens on top. The phone and desktop controls share one value.",
      title: "All filters",
      view: allFilters,
    },
    {
      name: "singleAndMany",
      note: "One choice per filter, or many. Counts and descriptions sit beside the name.",
      title: "Single and many",
      view: singleAndMany,
    },
    {
      name: "nestedAreas",
      note: "Drill into a place, then search. The trail shows where you are.",
      title: "Nested areas",
      view: nestedAreas,
    },
  ],
  summary: "Narrow a long list without leaving it.",
  title: "Filters",
};
