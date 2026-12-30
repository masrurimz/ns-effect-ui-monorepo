import { TestPlatform } from "@effect/ui-nativescript/testing";
import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Locator, Play, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import {
  TriggerHaptic,
  makeTestKeyboard,
} from "../../../shared/device/index.ts";
import { TaskComposer } from "./task-composer.ts";

const FixtureMessageSchema = UiSchema.TaggedEnum({
  Failed: { reason: Schema.String },
  Submitted: { title: Schema.String },
  ToggledLayout: {},
});

const FixtureModelSchema = Schema.Struct({
  failed: Schema.String,
  phone: Schema.Boolean,
  submitted: Schema.String,
});

const Fixture = Html.component({
  message: FixtureMessageSchema,
  model: FixtureModelSchema,
  name: "TaskComposerFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ failed: "", phone: false, submitted: "" }),
  update: {
    Failed: ($, { reason }) => $.evolve({ failed: reason }),
    Submitted: ($, { title }) => $.evolve({ submitted: title }),
    ToggledLayout: ($) => $.evolve({ phone: (phone) => !phone }),
  },
  view: (h, model) =>
    h.div.children(
      Button(h, {
        onPress: FixtureMessageSchema.ToggledLayout(),
        size: "touch",
      })
        .id("toggle-layout-btn")
        .children("Toggle layout"),
      TaskComposer(h, {
        key: "composer",
        onEmit: {
          FailedTask: ({ reason }) => FixtureMessageSchema.Failed({ reason }),
          RequestedCloseComposer: () =>
            FixtureMessageSchema.Failed({ reason: "closed" }),
          SubmittedDraft: ({ title }) =>
            FixtureMessageSchema.Submitted({ title }),
        },
        props: {
          hapticsEnabled: false,
          insetBottom: 0,
          locale: "en-US",
          phoneComposer: model.phone,
          sheetEdgeToEdge: false,
          surface: "popover",
          tagItems: [],
          timeZone: "UTC",
        },
      }),
      h.p.children(
        model.submitted,
        model.failed === "" ? "" : `failed:${model.failed}`
      )
    ),
});

const keyboard = makeTestKeyboard();

const services = Layer.mergeAll(TriggerHaptic.layer, keyboard.layer).pipe(
  Layer.provideMerge(
    TestPlatform.layer({
      device: {
        isNative: true,
        model: "iPhone Duo",
        osVersion: "iOS 27",
        platform: "ios",
      },
      haptics: [],
    })
  )
);

const testLayer = Layer.mergeAll(TestHost.layer(), services);

const byId = (id: string) => Locator.attr("id", id);

it.effect(
  "keeps the draft and open picker across phone and dialog layouts",
  () =>
    Effect.gen(function* test() {
      const play = yield* Play.make(Fixture, {});

      yield* play.fire(byId("draft-title-input"), "input", {
        checked: false,
        composing: false,
        files: [],
        inputType: "insertText",
        value: "Keep me rotating",
      });
      yield* play.click(byId("draft-priority-select"));
      yield* play.expect(Locator.text("High")).toExist();
      yield* play.expectIgnored();
      yield* play.click(byId("toggle-layout-btn"));
      yield* play.expect(Locator.text("High")).toExist();
      yield* play.fire(Locator.tag("form"), "submit", {
        entries: [["title", "Keep me rotating"]],
        fields: { title: "Keep me rotating" },
      });
      yield* play.expect(Locator.text("Keep me rotating")).toExist();
    }).pipe(Effect.provide(testLayer))
);
