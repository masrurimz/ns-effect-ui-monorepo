import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";
import {
  ListChecks,
  MapPin,
  Paperclip,
  Plane,
  SlidersHorizontal,
  UserPlus,
  Users,
} from "lucide";

import { StepPanel } from "./step-panel.ts";
import { StepListSheet, StepStrip } from "./step-strip.ts";
import { doneCount, nextStep, previousStep, stepAt } from "./steps-model.ts";
import type { Step } from "./steps-model.ts";

const StepsFixtureMessage = UiSchema.TaggedEnum({
  BackRequested: {},
  ListRequested: {},
  SheetClosed: {},
  StepPressed: { stepId: Schema.String },
});

const StepsFixtureModel = Schema.Struct({
  backRequested: Schema.Boolean,
  currentId: Schema.String,
  listOpen: Schema.Boolean,
});

const steps: readonly Step[] = [
  {
    id: "group",
    icon: Users,
    label: "Group",
    state: "done",
    summary: "PC Wonokromo",
  },
  {
    icon: UserPlus,
    id: "pilgrims",
    label: "Pilgrims",
    progress: { current: 16, total: 45 },
    state: "done",
    summary: "45 people",
  },
  {
    icon: MapPin,
    id: "origin",
    label: "Origin",
    state: "done",
    summary: "Surabaya",
  },
  {
    icon: Plane,
    id: "journey",
    label: "Journey",
    state: "todo",
    summary: "Being filled",
  },
  {
    icon: SlidersHorizontal,
    id: "preferences",
    label: "Preferences",
    state: "done",
    summary: "Standard",
  },
  {
    icon: Paperclip,
    id: "attachments",
    label: "Attachments",
    problem: "1 missing",
    state: "problem",
    summary: "Mandate letter",
  },
  {
    icon: ListChecks,
    id: "review",
    label: "Review",
    state: "todo",
    summary: "Check, then send",
  },
];

const onStepPress = (stepId: string) =>
  StepsFixtureMessage.StepPressed({ stepId });

const Fixture = Html.component({
  message: StepsFixtureMessage,
  model: StepsFixtureModel,
  name: "StepsFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ backRequested: false, currentId: "journey", listOpen: false }),
  update: {
    BackRequested: ($) => $.evolve({ backRequested: true }),
    ListRequested: ($) => $.evolve({ listOpen: true }),
    SheetClosed: ($) => $.evolve({ listOpen: false }),
    StepPressed: ($, { stepId }) =>
      $.evolve({ currentId: stepId, listOpen: false }),
  },
  view: (h, model) =>
    h.div.children(
      StepStrip(h, {
        currentId: model.currentId,
        onOpenList: StepsFixtureMessage.ListRequested(),
        onStepPress,
        steps,
      }),
      ...(model.listOpen
        ? [
            StepListSheet(h, {
              currentId: model.currentId,
              label: "Steps",
              onCancel: StepsFixtureMessage.SheetClosed(),
              onStepPress,
              onSwipeClose: StepsFixtureMessage.SheetClosed(),
              open: true,
              steps,
            }),
          ]
        : [])
    ),
});

const PanelFixture = Html.component({
  message: StepsFixtureMessage,
  model: StepsFixtureModel,
  name: "StepsPanelFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ backRequested: false, currentId: "journey", listOpen: false }),
  update: {
    BackRequested: ($) => $.evolve({ backRequested: true }),
    ListRequested: ($) => $.evolve({ listOpen: true }),
    SheetClosed: ($) => $.evolve({ listOpen: false }),
    StepPressed: ($, { stepId }) =>
      $.evolve({ currentId: stepId, listOpen: false }),
  },
  view: (h, model) =>
    StepPanel(h, {
      backLabel: "Registration",
      currentId: model.currentId,
      onBack: StepsFixtureMessage.BackRequested(),
      onStepPress,
      steps,
      subtitle: "Grand pilgrimage · 9 Jan 2027",
      title: "PC Wonokromo",
    }),
});

const services = TestHost.layer();

const button = (name: string) => HtmlLocator.role("button", { name });

const sheetDialog = (label: string) =>
  Locator.and(Locator.tag("dialog"), Locator.attr("aria-label", label));

const inSheet = (name: string) =>
  Locator.inside(sheetDialog("Steps"), button(name));

it.effect("exposes the current step as current in the strip", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play
      .expect(button("Journey"))
      .toHaveAttribute("aria-current", "step");
    yield* play
      .expect(button("Pilgrims, done"))
      .toHaveAttribute("aria-current", false);
  }).pipe(Effect.provide(services))
);

it.effect("pressing another step in the strip makes it the current one", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(button("Pilgrims, done"));
    yield* play
      .expect(button("Pilgrims, done"))
      .toHaveAttribute("aria-current", "step");
    yield* play
      .expect(button("Journey"))
      .toHaveAttribute("aria-current", false);
  }).pipe(Effect.provide(services))
);

it.effect("pressing the open step in the strip asks for the full list", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(button("Journey"));
    yield* play.expect(sheetDialog("Steps")).toExist();
    yield* play.expect(inSheet("Attachments, 1 missing")).toExist();
    yield* play.click(inSheet("Attachments, 1 missing"));
    yield* play.expect(sheetDialog("Steps")).toBeAbsent();
    yield* play
      .expect(button("Attachments, 1 missing"))
      .toHaveAttribute("aria-current", "step");
  }).pipe(Effect.provide(services))
);

it.effect("pressing another step in the panel makes it the current one", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(PanelFixture, {});

    yield* play
      .expect(button("Journey"))
      .toHaveAttribute("aria-current", "step");
    yield* play.click(button("Origin, done"));
    yield* play
      .expect(button("Origin, done"))
      .toHaveAttribute("aria-current", "step");
  }).pipe(Effect.provide(services))
);

it("nextStep on the last step returns none", () => {
  expect(nextStep(steps, "review")).toEqual(Option.none());
  expect(Option.map(nextStep(steps, "journey"), (step) => step.id)).toEqual(
    Option.some("preferences")
  );
  expect(previousStep(steps, "group")).toEqual(Option.none());
  expect(stepAt(steps, "missing")).toEqual(Option.none());
  expect(doneCount(steps)).toEqual(4);
});
