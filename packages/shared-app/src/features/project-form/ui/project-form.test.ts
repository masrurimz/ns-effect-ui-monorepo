import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { Component, RouterStack, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import { ProjectDraftSchema, ProjectForm } from "./project-form.ts";

const HarnessMessageSchema = UiSchema.TaggedEnum({
  FormCancelled: {},
  FormSubmitted: { draft: ProjectDraftSchema },
});

const HarnessNoDeps = Html.component({
  message: HarnessMessageSchema,
  model: Schema.Struct({
    cancelled: Schema.Finite,
    lastBudget: Schema.NullOr(Schema.Finite),
    submitted: Schema.Finite,
  }),
  name: "ProjectFormHarness",
  props: Schema.Struct({ draft: ProjectDraftSchema }),
}).make({
  init: () => ({ cancelled: 0, lastBudget: null, submitted: 0 }),
  update: {
    FormCancelled: ($) => $.evolve({ cancelled: (count: number) => count + 1 }),
    FormSubmitted: ($, { draft }) =>
      $.evolve({
        lastBudget: draft.budget,
        submitted: (count: number) => count + 1,
      }),
  },
  view: (h, model) =>
    h.div.children(
      h.p.id("harness-cancelled").children(`cancelled ${model.cancelled}`),
      h.p.id("harness-submitted").children(`submitted ${model.submitted}`),
      h.p.id("harness-budget").children(`budget ${String(model.lastBudget)}`),
      ProjectForm(h, {
        key: "harness-project",
        onEmit: {
          Cancelled: () => HarnessMessageSchema.FormCancelled(),
          Submitted: ({ draft }) =>
            HarnessMessageSchema.FormSubmitted({ draft }),
        },
        props: {
          draft: h.props.draft,
          failure: "",
          saving: false,
          showBudget: true,
          submitLabel: "Save changes",
        },
      })
    ),
});

const Harness = Component.provide(HarnessNoDeps, [Device]);

const services = Layer.mergeAll(
  testKeyboard().layer,
  testViewport({
    height: 800,
    isNative: false,
    pointerCoarse: false,
    tracksScroll: false,
    width: 1280,
  }).layer,
  Insets.layerTest,
  RouterStack.layer({ routes: AppRoute })
).pipe(Layer.provideMerge(TestHost.layer()));

const byId = (id: string) => Locator.attr("id", id);
const byRole = (name: string) => HtmlLocator.role("button", { name });

const blank = {
  budget: null,
  endsOn: null,
  hue: null,
  name: "Rumah Lestari",
  note: "",
  startsOn: null,
} as const;

it.effect("an end date before the start is refused until it is fixed", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, {
      draft: { ...blank, endsOn: "2026-12-31", startsOn: "2026-12-15" },
    });

    yield* play.click(HtmlLocator.role("button", { name: /31 Dec/u }));
    yield* play.click(HtmlLocator.role("button", { name: /10, 2026/u }));
    yield* play.click(byRole("Save changes"));
    yield* play
      .expect(Locator.text("End on or after the start date"))
      .toExist();
    yield* play.expect(byId("harness-submitted")).toHaveText("submitted 0");

    yield* play.click(HtmlLocator.role("button", { name: /10 Dec/u }));
    yield* play.click(HtmlLocator.role("button", { name: /20, 2026/u }));
    yield* play
      .expect(Locator.text("End on or after the start date"))
      .toBeAbsent();

    yield* play.click(byRole("Save changes"));
    yield* play.expect(byId("harness-submitted")).toHaveText("submitted 1");
  }).pipe(Effect.provide(services))
);

it.effect("the End quick picks count months from the Start", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, {
      draft: { ...blank, startsOn: "2026-12-15" },
    });

    yield* play.click(HtmlLocator.role("button", { name: /Pick a date/u }));
    yield* play.click(HtmlLocator.role("button", { name: "3 months" }));
    yield* play
      .expect(HtmlLocator.role("button", { name: /15 Mar 2027/u }))
      .toExist();
    yield* play.click(byRole("Save changes"));
    yield* play.expect(byId("harness-submitted")).toHaveText("submitted 1");
  }).pipe(Effect.provide(services))
);

it.effect("the budget is saved as the typed whole rupiah number", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, {
      draft: { ...blank, budget: 240_000_000 },
    });

    yield* play.type(byId("project-budget"), "1500000");
    yield* play.expect(byId("project-budget")).toHaveValue("1.500.000");
    yield* play.click(byRole("Save changes"));
    yield* play.expect(byId("harness-submitted")).toHaveText("submitted 1");
    yield* play.expect(byId("harness-budget")).toHaveText("budget 1500000");
  }).pipe(Effect.provide(services))
);

it.effect("leaving a clean form asks for nothing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, { draft: blank });

    yield* play.expect(byRole("Discard")).toBeAbsent();
    yield* play.click(byRole("Cancel"));
    yield* play.expect(byId("harness-cancelled")).toHaveText("cancelled 1");
    yield* play.expect(byRole("Discard")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("leaving a changed form asks, and only Discard leaves", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, { draft: blank });

    yield* play.type(HtmlLocator.label("Name"), "Rumah Baru");
    yield* play.click(byRole("Cancel"));
    yield* play.expect(Locator.text("Discard changes?")).toExist();

    yield* play.click(byRole("Keep editing"));
    yield* play.expect(byId("harness-cancelled")).toHaveText("cancelled 0");
    yield* play.expect(byRole("Discard")).toBeAbsent();

    yield* play.click(byRole("Cancel"));
    yield* play.click(byRole("Discard"));
    yield* play.expect(byId("harness-cancelled")).toHaveText("cancelled 1");
  }).pipe(Effect.provide(services))
);

it.effect("leaving after a successful save asks for nothing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, { draft: blank });

    yield* play.type(HtmlLocator.label("Name"), "Rumah Baru");
    yield* play.click(byRole("Save changes"));
    yield* play.expect(byId("harness-submitted")).toHaveText("submitted 1");

    yield* play.click(byRole("Cancel"));
    yield* play.expect(byId("harness-cancelled")).toHaveText("cancelled 1");
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("the time and money section groups dates and budget", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, { draft: blank });

    yield* play.expect(Locator.text("Time and money")).toExist();
    yield* play.expect(HtmlLocator.label("Start")).toExist();
    yield* play.expect(HtmlLocator.label("End (optional)")).toExist();
    yield* play.expect(byId("project-budget")).toExist();
  }).pipe(Effect.provide(services))
);

it.effect("a note starts behind Add a note and reveals a working field", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, { draft: blank });

    yield* play.expect(byId("project-note")).toBeAbsent();
    yield* play.click(byRole("Add a note"));
    yield* play.type(byId("project-note"), "Roof first");
    yield* play.expect(byId("project-note")).toHaveValue("Roof first");
  }).pipe(Effect.provide(services))
);

it.effect("an existing note shows directly", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, {
      draft: { ...blank, note: "House renovation" },
    });

    yield* play.expect(byId("project-note")).toHaveValue("House renovation");
    yield* play.expect(byRole("Add a note")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("a compact hue pick checks the radio", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Harness, { draft: blank });

    yield* play.click(HtmlLocator.role("radio", { name: "Colour Violet" }));
    yield* play
      .expect(HtmlLocator.role("radio", { name: "Colour Violet" }))
      .toBeChecked();
  }).pipe(Effect.provide(services))
);
