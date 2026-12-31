import { TestPlatform } from "@effect/ui-nativescript/testing";
import { assert, it } from "@effect/vitest";
import { DateTime } from "effect";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { TimeOfDay } from "effect/ui/kit";
import { Locator, Story, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { Preferences, TriggerHaptic } from "../../../shared/device/index.ts";
import { AppRoute } from "../../../shared/routes/index.ts";
import {
  TaskComposer,
  TaskComposerEventsSchema,
  TaskComposerMessageSchema,
} from "./task-composer.ts";
import { dueChoiceFor } from "./task-form-rows.ts";

const FixtureMessageSchema = UiSchema.TaggedEnum({
  Failed: { reason: Schema.String },
  Submitted: { title: Schema.String },
  ToggledLayout: {},
});

const FixtureModelSchema = Schema.Struct({
  failed: Schema.String,
  failure: Schema.String,
  phone: Schema.Boolean,
  submitted: Schema.String,
});

const Fixture = Html.component({
  message: FixtureMessageSchema,
  model: FixtureModelSchema,
  name: "TaskComposerFixture",
  props: Schema.Struct({}),
}).make({
  init: () => ({ failed: "", failure: "", phone: false, submitted: "" }),
  update: {
    Failed: ($, { reason }) => $.evolve({ failed: reason }),
    Submitted: ($, { title }) =>
      $.evolve({ failure: "The task could not be created.", submitted: title }),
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
          failure: model.failure,
          insetBottom: 0,
          keyboardHeight: 0,
          locale: "en-US",
          phoneComposer: model.phone,
          placement: model.phone ? "phone" : "footer",
          sheetEdgeToEdge: false,
          submitting: false,
          surface: "popover",
          tagItems: [],
          timeZone: "UTC",
          workspaceName: "Studio Ruang",
        },
      }),
      h.p.children(
        model.submitted,
        model.failed === "" ? "" : `failed:${model.failed}`
      )
    ),
});

const services = TriggerHaptic.layer.pipe(
  Layer.provideMerge(Preferences.layerMemory),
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

const testLayer = services.pipe(
  Layer.provideMerge(TestHost.layer()),
  Layer.provideMerge(Router.memory({ routes: AppRoute, url: "/" }))
);

const createButton = HtmlLocator.role("button", { name: "Create" });

it.effect("shows the title error next to the field on a blank submit", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(createButton);

    yield* play.expect(Locator.text("Give the task a title")).toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect("shows the title error on a phone with a blank title", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(Locator.attr("id", "toggle-layout-btn"));
    yield* play.click(createButton);

    yield* play.expect(Locator.text("Give the task a title")).toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect("shows a failed create inside the phone composer", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(Locator.attr("id", "toggle-layout-btn"));
    yield* play.type(HtmlLocator.label("Title"), "Buy milk");
    yield* play.click(createButton);

    yield* play
      .expect(Locator.text("The task could not be created."))
      .toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect(
  "keeps the draft and picked priority across phone and dialog layouts",
  () =>
    Effect.gen(function* test() {
      const play = yield* HtmlPlay.make(Fixture, {});

      yield* play.type(HtmlLocator.label("Title"), "Keep me rotating");
      yield* play.click(HtmlLocator.role("radio", { name: "High" }));
      yield* play
        .expect(HtmlLocator.role("radio", { name: "High" }))
        .toBeChecked();
      yield* play.click(Locator.attr("id", "toggle-layout-btn"));
      yield* play
        .expect(HtmlLocator.role("radio", { name: "High" }))
        .toBeChecked();
      yield* play.click(createButton);
      yield* play.expect(Locator.text("Keep me rotating")).toExist();
    }).pipe(Effect.provide(testLayer))
);

it.effect("closing a clean composer asks nothing", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
    yield* play.expect(Locator.text("failed:closed")).toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect("closing a dirty composer asks, and keeping editing stays", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.type(HtmlLocator.label("Title"), "Unsaved draft");
    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toExist();

    yield* play.click(HtmlLocator.role("button", { name: "Keep editing" }));
    yield* play.expect(Locator.text("Discard changes?")).toBeAbsent();
    yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Unsaved draft");
    yield* play.expect(Locator.text("failed:closed")).toBeAbsent();
  }).pipe(Effect.provide(testLayer))
);

it.effect("discarding a dirty composer closes it", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.type(HtmlLocator.label("Title"), "Unsaved draft");
    yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
    yield* play.expect(Locator.text("Discard changes?")).toExist();

    yield* play.click(HtmlLocator.role("button", { name: "Discard" }));
    yield* play.expect(Locator.text("failed:closed")).toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect("does not emit a draft for a blank title in a story", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(TaskComposer, {
      failure: "",
      insetBottom: 0,
      keyboardHeight: 0,
      locale: "en-US",
      phoneComposer: false,
      placement: "footer",
      sheetEdgeToEdge: false,
      submitting: false,
      surface: "popover",
      tagItems: [],
      timeZone: "UTC",
      workspaceName: "Studio Ruang",
    });

    story.send(TaskComposerMessageSchema.SubmittedComposer());

    assert.strictEqual(story.model.form.submitted, true);
    assert.strictEqual(story.model.form.edited.length, 0);
    assert.throws(() => {
      story.emitted(
        TaskComposerEventsSchema.SubmittedDraft({
          dueAt: null,
          notes: "",
          priority: "normal",
          tag: "General",
          title: "",
        })
      );
    });
  }).pipe(Effect.provide(testLayer))
);

it.effect("a phone composer shows the workspace under the title", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.click(Locator.attr("id", "toggle-layout-btn"));
    yield* play.expect(Locator.text("Studio Ruang")).toExist();
  }).pipe(Effect.provide(testLayer))
);

it.effect("notes start behind Add notes and reveal a working field", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {});

    yield* play.expect(Locator.attr("id", "draft-notes-input")).toBeAbsent();
    yield* play.click(HtmlLocator.role("button", { name: "Add notes" }));
    yield* play.type(Locator.attr("id", "draft-notes-input"), "Call first");
    yield* play
      .expect(Locator.attr("id", "draft-notes-input"))
      .toHaveValue("Call first");
  }).pipe(Effect.provide(testLayer))
);

it.effect("the Tomorrow shortcut sets tomorrow at the default time", () =>
  Effect.gen(function* test() {
    const now = DateTime.makeUnsafe("2026-12-31T10:00:00Z");

    const story = yield* Story.make(TaskComposer, {
      failure: "",
      insetBottom: 0,
      keyboardHeight: 0,
      locale: "en-US",
      phoneComposer: false,
      placement: "footer",
      sheetEdgeToEdge: false,
      submitting: false,
      surface: "popover",
      tagItems: [],
      timeZone: "UTC",
      workspaceName: "Studio Ruang",
    });

    story.send(
      TaskComposerMessageSchema.PickedDraftDueShortcut({
        now,
        timeZone: "UTC",
        value: DateTime.makeUnsafe("2027-01-01T09:00:00Z"),
      })
    );

    assert.strictEqual(
      story.model.draftDueAt?.epochMilliseconds,
      DateTime.makeUnsafe("2027-01-01T09:00:00Z").epochMilliseconds
    );
    assert.strictEqual(
      dueChoiceFor(story.model.draftDueAt, "UTC", now),
      "tomorrow"
    );
  }).pipe(Effect.provide(testLayer))
);

const composerStory = () =>
  Story.make(TaskComposer, {
    failure: "",
    insetBottom: 0,
    keyboardHeight: 0,
    locale: "en-US",
    phoneComposer: false,
    placement: "footer",
    sheetEdgeToEdge: false,
    submitting: false,
    surface: "popover",
    tagItems: [],
    timeZone: "Asia/Jakarta",
    workspaceName: "Studio Ruang",
  });

it.effect(
  "opening the due picker seeds tomorrow 09:00 in Jakarta after nine",
  () =>
    Effect.gen(function* test() {
      const story = yield* composerStory();
      const now = DateTime.makeUnsafe("2026-12-25T10:00:00Z");

      story.send(
        TaskComposerMessageSchema.RequestedOpenDueDate({
          now,
          timeZone: "Asia/Jakarta",
        })
      );

      assert.strictEqual(story.model.draftDueAt, null);
      assert.strictEqual(
        story.model.dueDraft.date?.epochMilliseconds,
        DateTime.makeUnsafe("2026-12-26T00:00:00Z").epochMilliseconds
      );
      assert.strictEqual(story.model.dueDraft.time, "09:00");

      story
        .send(
          TaskComposerMessageSchema.UpdatedDueDraft({
            draft: {
              date: DateTime.makeUnsafe("2026-12-26T00:00:00Z"),
              time: TimeOfDay.make("14:00"),
            },
          })
        )
        .send(
          TaskComposerMessageSchema.CommittedDraftDueDate({
            now,
            timeZone: "Asia/Jakarta",
            value: DateTime.makeUnsafe("2026-12-26T07:00:00Z"),
          })
        );

      assert.strictEqual(
        story.model.draftDueAt?.epochMilliseconds,
        DateTime.makeUnsafe("2026-12-26T07:00:00Z").epochMilliseconds
      );
    }).pipe(Effect.provide(testLayer))
);

it.effect("closing the due picker without Done keeps the due date empty", () =>
  Effect.gen(function* test() {
    const story = yield* composerStory();
    const now = DateTime.makeUnsafe("2026-12-25T10:00:00Z");

    story
      .send(
        TaskComposerMessageSchema.RequestedOpenDueDate({
          now,
          timeZone: "Asia/Jakarta",
        })
      )
      .send(
        TaskComposerMessageSchema.RequestedCloseDueDate({
          now,
          timeZone: "Asia/Jakarta",
        })
      );

    assert.strictEqual(story.model.draftDueAt, null);
    assert.strictEqual(story.model.dueOpen, false);
  }).pipe(Effect.provide(testLayer))
);
