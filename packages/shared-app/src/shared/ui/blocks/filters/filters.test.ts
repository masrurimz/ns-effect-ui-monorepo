import { it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Record from "effect/Record";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { FilterBar } from "./filter-bar.ts";
import { Filters } from "./filter-menu.ts";
import type { FilterDefinition } from "./filter-model.ts";

const FixtureMessage = UiSchema.TaggedEnum({
  BarPressed: {},
  Changed: {
    value: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  },
  Retried: { filterId: Schema.String },
  Searched: { filterId: Schema.String, text: Schema.String },
  ToggledSurface: {},
});

const FixtureModel = Schema.Struct({
  changes: Schema.Finite,
  phone: Schema.Boolean,
  retried: Schema.String,
  searched: Schema.String,
  value: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});

const definitions: readonly FilterDefinition[] = [
  {
    group: "Registration",
    id: "status",
    kind: "one",
    label: "Status",
    options: [
      { label: "Registered", value: "registered" },
      { label: "Pending", value: "pending" },
      { label: "Completed", value: "completed" },
    ],
  },
  {
    group: "Registration",
    id: "service",
    kind: "many",
    label: "Service",
    options: [
      { label: "Airport desk", value: "airport" },
      { label: "Bus departure", value: "bus" },
      { label: "Charter service", value: "charter" },
      { label: "City pickup", value: "city" },
      { label: "Hotel transfer", value: "hotel" },
      { label: "Medical assistance", value: "medical" },
      { label: "Night departure", value: "night" },
      { label: "Regular service", value: "regular" },
      { label: "VIP service", value: "vip" },
    ],
    searchLabel: "services",
  },
  {
    group: "Origin",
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
            ],
            label: "Surabaya",
            value: "surabaya",
          },
        ],
        label: "East Java",
        value: "east-java",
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
    ],
    status: "failed",
  },
];

const formatValue = (value: Record<string, readonly string[]>): string => {
  const parts = Arr.map(
    Record.toEntries(value),
    ([id, selected]) => `${id}=${Arr.join(selected, "+")}`
  );

  return parts.length === 0 ? "empty" : Arr.join(parts, " ");
};

const Fixture = Html.component({
  message: FixtureMessage,
  model: FixtureModel,
  name: "FiltersFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    changes: 0,
    phone: false,
    retried: "",
    searched: "",
    value: { status: ["registered"] },
  }),
  update: {
    BarPressed: ($) => $.evolve({}),
    Changed: ($, { value }) =>
      $.evolve({ changes: (changes) => changes + 1, value }),
    Retried: ($, { filterId }) => $.evolve({ retried: filterId }),
    Searched: ($, { filterId, text }) =>
      $.evolve({ searched: `${filterId}:${text}` }),
    ToggledSurface: ($) => $.evolve({ phone: (phone) => !phone }),
  },
  view: (h, model) =>
    h.div.children(
      Button(h, {
        onPress: FixtureMessage.ToggledSurface(),
        size: "touch",
      }).children("Toggle surface"),
      FilterBar(h, {
        definitions,
        onChange: (value) => FixtureMessage.Changed({ value }),
        onOpen: FixtureMessage.BarPressed(),
        value: model.value,
      }),
      h.div
        .attr("role", "status")
        .children(`changes ${model.changes} value ${formatValue(model.value)}`),
      h.p.children(`searched:${model.searched}`),
      h.p.children(`retried:${model.retried}`),
      Filters(h, {
        key: "fixture-filters",
        onEmit: {
          Changed: ({ value }) => FixtureMessage.Changed({ value }),
          Retried: ({ filterId }) => FixtureMessage.Retried({ filterId }),
          SearchedOptions: ({ filterId, text }) =>
            FixtureMessage.Searched({ filterId, text }),
        },
        props: {
          definitions,
          resultText: "3 results",
          surface: model.phone ? "phone" : "desktop",
          value: model.value,
        },
      })
    ),
});

const services = TestHost.layer();

const filtersTrigger = Locator.and(
  HtmlLocator.role("button", { name: "Filters, 1 active" }),
  Locator.attr("aria-haspopup", "dialog")
);

const appliedStatus = HtmlLocator.role("status");
const appliedStatusInert = HtmlLocator.role("status", { hidden: true });

const sheetDialog = (label: string) =>
  Locator.and(Locator.tag("dialog"), Locator.attr("aria-label", label));

const checkbox = (name: string) => HtmlLocator.role("checkbox", { name });

it.effect(
  "typing in the left box never searches options, the right box does",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {});

      yield* play.click(filtersTrigger);

      const leftSearch = HtmlLocator.role("textbox", {
        name: "Search filters",
      });

      yield* play.type(leftSearch, "sta");
      yield* play.expect(Locator.text("searched:status")).toBeAbsent();
      yield* play
        .expect(HtmlLocator.role("button", { name: /^Status\s*1$/u }))
        .toExist();
      yield* play.expect(Locator.tag("mark")).toHaveText("Sta");
      yield* play
        .expect(HtmlLocator.role("button", { name: "Service" }))
        .toBeAbsent();

      yield* play.type(leftSearch, "");
      yield* play.click(HtmlLocator.role("button", { name: "Service" }));

      const rightSearch = HtmlLocator.role("textbox", {
        name: "Search services",
      });

      yield* play.type(rightSearch, "air");
      yield* play.expect(Locator.text("searched:service:air")).toExist();
      yield* play.expect(checkbox("Airport desk")).toExist();
      yield* play.expect(checkbox("Bus departure")).toBeAbsent();

      yield* play.click(checkbox("Airport desk"));
      yield* play
        .expect(appliedStatus)
        .toHaveText("changes 1 value status=registered service=airport");
    }).pipe(Effect.provide(services))
);

it.effect("the phone sheet applies choices together on Show only", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Toggle surface" }));
    yield* play.click(filtersTrigger);
    yield* play.click(
      HtmlLocator.role("button", { name: /^Status\s*Registered$/u })
    );
    yield* play.click(checkbox("Pending"));
    yield* play
      .expect(appliedStatusInert)
      .toHaveText("changes 0 value status=registered");

    yield* play.click(HtmlLocator.role("button", { name: "Show 3 results" }));
    yield* play
      .expect(appliedStatus)
      .toHaveText("changes 1 value status=pending");
    yield* play
      .expect(HtmlLocator.role("button", { name: "Show 3 results" }))
      .toBeAbsent();

    yield* play.click(filtersTrigger);
    yield* play.click(
      HtmlLocator.role("button", { name: /^Status\s*Pending$/u })
    );
    yield* play.click(checkbox("Completed"));
    yield* play.fire(sheetDialog("Filter"), "cancel", {});
    yield* play
      .expect(appliedStatus)
      .toHaveText("changes 1 value status=pending");
  }).pipe(Effect.provide(services))
);

it.effect("removing an applied token emits the cleared value", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(
      HtmlLocator.role("button", { name: "Remove Status Registered" })
    );
    yield* play.expect(appliedStatus).toHaveText("changes 1 value empty");
  }).pipe(Effect.provide(services))
);

it.effect("a failed list shows retry and a loading list shows loading", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(filtersTrigger);
    yield* play.click(HtmlLocator.role("button", { name: "Source" }));
    yield* play
      .expect(Locator.text("Choices for Source failed to load."))
      .toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Retry" }));
    yield* play.expect(Locator.text("retried:source")).toExist();

    yield* play.click(HtmlLocator.role("button", { name: "Deadline" }));
    yield* play.expect(Locator.text("Loading Deadline choices")).toExist();
  }).pipe(Effect.provide(services))
);

it.effect("drilling down shows deeper choices with a breadcrumb", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(filtersTrigger);
    yield* play.click(HtmlLocator.role("button", { name: "Origin" }));
    yield* play.click(HtmlLocator.role("button", { name: "Open East Java" }));
    yield* play.expect(checkbox("Surabaya")).toExist();
    yield* play.click(HtmlLocator.role("button", { name: "Open Surabaya" }));
    yield* play.expect(Locator.text("East Java")).toExist();
    yield* play.click(checkbox("Kenjeran"));
    yield* play
      .expect(appliedStatus)
      .toHaveText("changes 1 value status=registered origin=kenjeran");
  }).pipe(Effect.provide(services))
);
