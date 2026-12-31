import { expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { ListRow } from "./list-row.ts";

const ListRowMessage = UiSchema.TaggedEnum({
  Toggled: {},
});

const ListRowModel = Schema.Struct({
  open: Schema.Boolean,
  toggles: Schema.Finite,
});

const byId = (id: string) => Locator.attr("id", id);

const Fixture = Html.component({
  message: ListRowMessage,
  model: ListRowModel,
  name: "ListRowFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ open: false, toggles: 0 }),
  update: {
    Toggled: ($) =>
      $.evolve({
        open: (open) => !open,
        toggles: (toggles) => toggles + 1,
      }),
  },
  view: (h, model) =>
    h.div.children(
      ListRow(h, {
        detail: "Issued today",
        eyebrow: "Labour",
        expand: {
          id: "pak-review",
          label: "Review",
          onToggle: ListRowMessage.Toggled(),
          open: model.open,
          panel: h.p.id("decision-panel").children("Reject or approve"),
        },
        title: "Pak Asep",
        trailing: Button(h, {
          onPress: ListRowMessage.Toggled(),
          size: "decision-sm",
          variant: "brand",
        }).children("TrailingResend"),
        value: "4.500.000",
      }),
      h.div.id("plain-row").children(ListRow(h, { title: "Only title" })),
      h.p
        .id("harness-log")
        .children(`open:${model.open}|toggles:${model.toggles}`)
    ),
});

const services = TestHost.layer();

const textsOf = (node: Locator.Node): readonly string[] => [
  ...(node.text === undefined ? [] : [node.text]),
  ...Arr.flatMap(node.children ?? [], (child) => textsOf(child)),
];

it.effect("the toggle reports onToggle and exposes aria-expanded", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});
    const toggle = byId("pak-review");

    yield* play
      .expect(
        HtmlLocator.role("button", {
          name: /Pak Asep · 4\.500\.000 · Review/u,
        })
      )
      .toExist();
    yield* play.expect(toggle).toHaveAttribute("aria-expanded", "false");
    yield* play
      .expect(toggle)
      .toHaveAttribute("aria-controls", "pak-review-panel");

    yield* play.click(toggle);

    yield* play.expect(toggle).toHaveAttribute("aria-expanded", "true");
    yield* play.expect(byId("harness-log")).toHaveText("open:true|toggles:1");

    yield* play.click(toggle);

    yield* play.expect(toggle).toHaveAttribute("aria-expanded", "false");
    yield* play.expect(byId("harness-log")).toHaveText("open:false|toggles:2");
  }).pipe(Effect.provide(services))
);

it.effect("the panel exists only while the row is open", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.expect(byId("pak-review-panel")).toBeAbsent();
    yield* play.expect(byId("decision-panel")).toBeAbsent();

    yield* play.click(byId("pak-review"));

    yield* play.expect(byId("pak-review-panel")).toExist();
    yield* play.expect(byId("decision-panel")).toHaveText("Reject or approve");

    yield* play.click(byId("pak-review"));

    yield* play.expect(byId("pak-review-panel")).toBeAbsent();
    yield* play.expect(byId("decision-panel")).toBeAbsent();
  }).pipe(Effect.provide(services))
);

it.effect("a row without optional parts renders only its title", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    expect(textsOf(play.root.get(byId("plain-row")))).toEqual(["Only title"]);
  }).pipe(Effect.provide(services))
);

it.effect("no button is nested in the expand toggle", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.expect(byId("pak-review")).toExist();
    yield* play
      .expect(Locator.inside(byId("pak-review"), Locator.tag("button")))
      .toBeAbsent();
    yield* play
      .expect(HtmlLocator.role("button", { name: "TrailingResend" }))
      .toBeAbsent();
  }).pipe(Effect.provide(services))
);
