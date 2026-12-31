import { activeCount, FilterBar, Filters } from "@ns-effect-ui/shared/kit";
import type { FilterDefinition, FilterValue } from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

const FiltersSectionMessage = UiSchema.TaggedEnum({
  BarPressed: {},
  Changed: {
    value: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  },
  Retried: { filterId: Schema.String },
  Searched: { filterId: Schema.String, text: Schema.String },
});

const FiltersSectionModel = Schema.Struct({
  note: Schema.String,
  sourceStatus: Schema.String,
  value: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});

const definitionsFor = (sourceStatus: string): readonly FilterDefinition[] => [
  {
    group: "Registration",
    id: "status",
    kind: "one",
    label: "Status",
    options: [
      { label: "Registered", value: "registered" },
      { label: "Pending", value: "pending" },
      { label: "Allocated", value: "allocated" },
      { label: "Completed", value: "completed" },
      { label: "Cancelled", value: "cancelled" },
    ],
  },
  {
    group: "Registration",
    id: "service",
    kind: "many",
    label: "Service",
    options: [
      {
        count: 12,
        description: "Departure lounge",
        label: "Airport desk",
        value: "airport-desk",
      },
      { count: 86, label: "Bus departure", value: "bus" },
      { count: 41, label: "Charter service", value: "charter" },
      { count: 7, label: "City pickup", value: "city-pickup" },
      { count: 63, label: "Hotel transfer", value: "hotel-transfer" },
      { count: 9, label: "Medical assistance", value: "medical" },
      { count: 28, label: "Night departure", value: "night" },
      { count: 54, label: "Regular service", value: "regular" },
      { count: 3, label: "VIP service", value: "vip" },
      { count: 19, label: "Wheelchair support", value: "wheelchair" },
    ],
  },
  {
    group: "Origin and destination",
    id: "origin",
    kind: "many",
    label: "Origin",
    options: [
      {
        children: [
          {
            children: [
              { label: "Kenjeran", value: "kenjeran" },
              { label: "Wonokromo", value: "wonokromo" },
              { label: "Rungkut", value: "rungkut" },
              { label: "Sukolilo", value: "sukolilo" },
              { label: "Tambaksari", value: "tambaksari" },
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
      {
        children: [
          {
            children: [
              { label: "Denpasar Selatan", value: "denpasar-selatan" },
            ],
            label: "Denpasar",
            value: "denpasar",
          },
        ],
        label: "Bali",
        value: "bali",
      },
    ],
  },
  {
    group: "Origin and destination",
    id: "vehicle",
    kind: "one",
    label: "Vehicle",
    options: [
      { label: "Road", value: "road" },
      { label: "Plane", value: "plane" },
      { label: "Train", value: "train" },
    ],
  },
  {
    group: "Travel",
    id: "airline",
    kind: "many",
    label: "Airline",
    options: [
      { label: "Batik Air", value: "batik" },
      { label: "Citilink", value: "citilink" },
      { label: "Garuda Indonesia", value: "garuda" },
      { label: "Lion Air", value: "lion" },
    ],
    parent: { id: "vehicle", values: ["plane"] },
  },
  {
    group: "Travel",
    id: "travelers",
    kind: "many",
    label: "Travelers",
    options: [
      { count: 26, label: "Large group", value: "large" },
      { count: 18, label: "Small group", value: "small" },
      {
        count: 4,
        description: "Needs assistance",
        label: "Assisted",
        value: "assisted",
      },
    ],
  },
  {
    group: "Travel",
    id: "deadline",
    kind: "one",
    label: "Deadline",
    options: [],
    status: "loading",
  },
  {
    group: "Travel",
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

export const FiltersSection = Html.component({
  message: FiltersSectionMessage,
  model: FiltersSectionModel,
  name: "FiltersSection",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    note: "",
    sourceStatus: "failed",
    value: { status: ["registered"] },
  }),
  update: {
    BarPressed: ($) =>
      $.evolve({ note: "Open Filters below to change choices." }),
    Changed: ($, { value }) => $.evolve({ note: "", value }),
    Retried: ($, { filterId }) =>
      filterId === "source"
        ? $.evolve({ note: "Source choices loaded.", sourceStatus: "ready" })
        : $.evolve({ note: `Retrying ${filterId} choices.` }),
    Searched: ($, { filterId, text }) =>
      $.evolve({ note: `Searching ${filterId} choices for “${text}”.` }),
  },
  view: (h, model) => {
    const definitions = definitionsFor(model.sourceStatus);
    const count = activeCount(definitions, model.value);
    const resultText = `${Math.max(0, 26 - count * 3)} results`;
    const value: FilterValue = model.value;

    return h.div.class("flex flex-col gap-4").children(
      FilterBar(h, {
        definitions,
        onChange: (next) => FiltersSectionMessage.Changed({ value: next }),
        onOpen: FiltersSectionMessage.BarPressed(),
        value,
      }),
      model.note === ""
        ? null
        : h.p
            .attr("role", "status")
            .class("m-0 text-sm text-muted-foreground")
            .children(model.note),
      Filters(h, {
        key: "filters-desktop",
        onEmit: {
          Changed: ({ value: next }) =>
            FiltersSectionMessage.Changed({ value: next }),
          Retried: ({ filterId }) =>
            FiltersSectionMessage.Retried({ filterId }),
          SearchedOptions: ({ filterId, text }) =>
            FiltersSectionMessage.Searched({ filterId, text }),
        },
        props: { definitions, resultText, surface: "desktop", value },
      }),
      Filters(h, {
        key: "filters-phone",
        onEmit: {
          Changed: ({ value: next }) =>
            FiltersSectionMessage.Changed({ value: next }),
          Retried: ({ filterId }) =>
            FiltersSectionMessage.Retried({ filterId }),
          SearchedOptions: ({ filterId, text }) =>
            FiltersSectionMessage.Searched({ filterId, text }),
        },
        props: { definitions, resultText, surface: "phone", value },
      })
    );
  },
});
