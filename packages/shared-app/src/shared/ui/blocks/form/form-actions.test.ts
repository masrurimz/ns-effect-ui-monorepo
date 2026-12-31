import { expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Form } from "effect/ui/kit";
import { Locator, TestHost } from "effect/ui/testing";

import { Button } from "#ui/button";

import { DiscardDialog } from "./discard-dialog.ts";
import { FormActions } from "./form-actions.ts";

const FixtureMessage = UiSchema.TaggedEnum({
  BackPressed: {},
  CancelPressed: {},
  DiscardPressed: {},
  KeepEditingPressed: {},
  NextPressed: {},
  OpenDiscard: {},
  SubmittedForm: {},
  SuggestionPressed: {},
});

const Fixture = Html.component({
  message: FixtureMessage,
  model: Schema.Struct({
    back: Schema.Finite,
    busy: Schema.Boolean,
    cancel: Schema.Finite,
    discardOpen: Schema.Boolean,
    discarded: Schema.Finite,
    kept: Schema.Finite,
    next: Schema.Finite,
    submitted: Schema.Finite,
    suggested: Schema.Finite,
  }),
  name: "FormActionsFixture",
  props: Schema.Struct({
    keyboardHeight: Schema.Finite,
    placement: Schema.Literals(["phone", "footer"]),
    withBack: Schema.Boolean,
  }),
}).make({
  init: () => ({
    back: 0,
    busy: false,
    cancel: 0,
    discardOpen: false,
    discarded: 0,
    kept: 0,
    next: 0,
    submitted: 0,
    suggested: 0,
  }),
  update: {
    BackPressed: ($) => $.evolve({ back: (count) => count + 1 }),
    CancelPressed: ($) => $.evolve({ cancel: (count) => count + 1 }),
    DiscardPressed: ($) =>
      $.evolve({
        discardOpen: false,
        discarded: (count) => count + 1,
      }),
    KeepEditingPressed: ($) =>
      $.evolve({
        discardOpen: false,
        kept: (count) => count + 1,
      }),
    NextPressed: ($) => $.evolve({ next: (count) => count + 1 }),
    OpenDiscard: ($) => $.evolve({ discardOpen: true }),
    SubmittedForm: ($) =>
      $.evolve({ busy: true, submitted: (count) => count + 1 }),
    SuggestionPressed: ($) => $.evolve({ suggested: (count) => count + 1 }),
  },
  view: (h, model) => {
    const keyboardOpen = h.props.keyboardHeight > 0;

    return h.div.children(
      h.div.children(
        h.p.id("status-submitted").children(`submitted ${model.submitted}`),
        h.p.id("status-back").children(`back ${model.back}`),
        h.p.id("status-cancel").children(`cancel ${model.cancel}`),
        h.p.id("status-next").children(`next ${model.next}`),
        h.p.id("status-suggested").children(`suggested ${model.suggested}`),
        h.p.id("status-discarded").children(`discarded ${model.discarded}`),
        h.p.id("status-kept").children(`kept ${model.kept}`)
      ),
      Form(h, {
        onEmit: {
          Submitted: () => FixtureMessage.SubmittedForm(),
        },
        view: (form) =>
          form.root(h.form).children(
            FormActions(h, {
              back: h.props.withBack
                ? {
                    label: "Back",
                    onPress: FixtureMessage.BackPressed(),
                  }
                : undefined,
              cancel: {
                label: "Cancel",
                onPress: FixtureMessage.CancelPressed(),
              },
              keyboardHeight: h.props.keyboardHeight,
              next: keyboardOpen
                ? { onPress: FixtureMessage.NextPressed() }
                : undefined,
              placement: h.props.placement,
              submit: {
                busy: model.busy,
                busyLabel: "Saving…",
                id: "fixture-submit-btn",
                label: "Save",
              },
              suggestions: keyboardOpen
                ? [
                    {
                      label: "Alpha",
                      onPress: FixtureMessage.SuggestionPressed(),
                    },
                  ]
                : undefined,
            })
          ),
      }),
      DiscardDialog(h, {
        id: "fixture-discard",
        onDiscard: FixtureMessage.DiscardPressed(),
        onKeepEditing: FixtureMessage.KeepEditingPressed(),
        open: model.discardOpen,
      }),
      Button(h, {
        onPress: FixtureMessage.OpenDiscard(),
        size: "touch",
        variant: "secondary",
      })
        .id("discard-trigger")
        .children("Discard draft")
    );
  },
});

const services = TestHost.layer();

const byId = (id: string) => Locator.attr("id", id);

const byRole = (name: string) => HtmlLocator.role("button", { name });

const saveButton = byRole("Save");

it.effect("submits the form once on the phone, then stays busy", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      keyboardHeight: 0,
      placement: "phone",
      withBack: false,
    });

    yield* play.expect(byRole("Back")).toBeAbsent();
    yield* play.click(saveButton);
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 1");
    yield* play.expect(byRole("Saving…")).toExist();

    yield* play.click(byRole("Saving…")).pipe(Effect.ignore);
    yield* play.expectIgnored();
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 1");
  }).pipe(Effect.provide(services))
);

it.effect("goes back without submitting", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      keyboardHeight: 0,
      placement: "phone",
      withBack: true,
    });

    yield* play.click(byRole("Back"));
    yield* play.expect(byId("status-back")).toHaveText("back 1");
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 0");
  }).pipe(Effect.provide(services))
);

it.effect("puts Cancel before the submit in the footer", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      keyboardHeight: 0,
      placement: "footer",
      withBack: false,
    });

    const labels = Arr.map(play.root.all(HtmlLocator.role("button")), (node) =>
      Str.trim(Locator.textOf(node))
    );

    const cancelAt = labels.indexOf("Cancel");
    const saveAt = labels.indexOf("Save");

    expect(cancelAt).toBeGreaterThanOrEqual(0);
    expect(saveAt).toBeGreaterThan(cancelAt);

    yield* play.click(byRole("Cancel"));
    yield* play.expect(byId("status-cancel")).toHaveText("cancel 1");
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 0");

    yield* play.click(saveButton);
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 1");
  }).pipe(Effect.provide(services))
);

it.effect("shows Next and the submit while the keyboard is open", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      keyboardHeight: 226,
      placement: "phone",
      withBack: false,
    });

    yield* play.click(byRole("Alpha"));
    yield* play.expect(byId("status-suggested")).toHaveText("suggested 1");

    yield* play.click(byRole("Next"));
    yield* play.expect(byId("status-next")).toHaveText("next 1");
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 0");

    yield* play.click(saveButton);
    yield* play.expect(byId("status-submitted")).toHaveText("submitted 1");
  }).pipe(Effect.provide(services))
);

it.effect("discards only on Discard", () =>
  Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(Fixture, {
      keyboardHeight: 0,
      placement: "footer",
      withBack: false,
    });

    yield* play.click(byRole("Discard draft"));
    yield* play.expect(byRole("Keep editing")).toExist();

    yield* play.click(byRole("Keep editing"));
    yield* play.expect(byId("status-kept")).toHaveText("kept 1");
    yield* play.expect(byId("status-discarded")).toHaveText("discarded 0");
    yield* play.expect(byRole("Discard")).toBeAbsent();

    yield* play.click(byRole("Discard draft"));
    yield* play.click(byRole("Discard"));
    yield* play.expect(byId("status-discarded")).toHaveText("discarded 1");
    yield* play.expect(byRole("Keep editing")).toBeAbsent();
  }).pipe(Effect.provide(services))
);
