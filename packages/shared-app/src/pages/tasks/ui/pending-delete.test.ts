import { TestPlatform } from "@effect/ui-nativescript/testing";
import { assert, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { Component } from "effect/ui";
import { Story, TestHost } from "effect/ui/testing";

import { Preferences, TriggerHaptic } from "../../../shared/device/index.ts";
import { DeleteTaskCommand } from "./delete-task.ts";
import { PendingDelete, PendingDeleteMessageSchema } from "./pending-delete.ts";

const testLayer = Layer.mergeAll(
  TestHost.layer(),
  TriggerHaptic.layer.pipe(
    Layer.provideMerge(Preferences.layerMemory),
    Layer.provide(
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
  )
);

it.effect("undo restores the task and never deletes", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(PendingDelete, {});

    story.send(
      PendingDeleteMessageSchema.DeletedTask({ id: "t-1", title: "One" })
    );
    story.resolve(TriggerHaptic, Component.noop);

    assert.deepStrictEqual(story.model.hiddenTaskIds, ["t-1"]);

    story.send(PendingDeleteMessageSchema.UndoRequested());
    story.resolve(TriggerHaptic, Component.noop);

    assert.deepStrictEqual(story.model.hiddenTaskIds, []);
    assert.strictEqual(story.model.undoTask, null);
    assert.strictEqual(
      Arr.filter(
        story.pending,
        (entry) => entry.command.name === "app/DeleteTask"
      ).length,
      0
    );
  }).pipe(Effect.provide(testLayer))
);

it.effect("closing the toast deletes once", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(PendingDelete, {});

    story.send(
      PendingDeleteMessageSchema.DeletedTask({ id: "t-1", title: "One" })
    );
    story.resolve(TriggerHaptic, Component.noop);

    story.send(PendingDeleteMessageSchema.RemovePending());

    assert.strictEqual(story.model.undoTask, null);
    assert.deepStrictEqual(story.model.hiddenTaskIds, ["t-1"]);
    assert.strictEqual(
      Arr.filter(
        story.pending,
        (entry) => entry.command.name === "app/DeleteTask"
      ).length,
      1
    );

    story.resolve(DeleteTaskCommand, undefined);

    assert.deepStrictEqual(story.model.hiddenTaskIds, []);
    assert.strictEqual(
      Arr.filter(
        story.pending,
        (entry) => entry.command.name === "app/DeleteTask"
      ).length,
      0
    );
  }).pipe(Effect.provide(testLayer))
);

it.effect("a switch keeps a deleted task hidden, not one that failed", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(PendingDelete, {});

    story.send(
      PendingDeleteMessageSchema.DeletedTask({ id: "t-1", title: "One" })
    );
    story.resolve(TriggerHaptic, Component.noop);
    story.send(
      PendingDeleteMessageSchema.WorkspaceSwitched({ deletedId: "t-1" })
    );

    assert.deepStrictEqual(story.model.hiddenTaskIds, ["t-1"]);

    story.send(
      PendingDeleteMessageSchema.WorkspaceSwitched({ deletedId: null })
    );

    assert.deepStrictEqual(story.model.hiddenTaskIds, []);
  }).pipe(Effect.provide(testLayer))
);

it.effect("deleting a second task commits the first", () =>
  Effect.gen(function* test() {
    const story = yield* Story.make(PendingDelete, {});

    story.send(
      PendingDeleteMessageSchema.DeletedTask({ id: "t-1", title: "One" })
    );
    story.resolve(TriggerHaptic, Component.noop);

    story.send(
      PendingDeleteMessageSchema.DeletedTask({ id: "t-2", title: "Two" })
    );
    story.resolve(TriggerHaptic, Component.noop);

    assert.deepStrictEqual(story.model.hiddenTaskIds, ["t-1", "t-2"]);
    assert.strictEqual(story.model.undoTask?.id, "t-2");
    assert.strictEqual(
      Arr.filter(
        story.pending,
        (entry) => entry.command.name === "app/DeleteTask"
      ).length,
      1
    );

    const first = Arr.findFirst(
      story.pending,
      (entry) => entry.command.name === "app/DeleteTask"
    ).pipe(Option.getOrThrow);

    assert.deepStrictEqual(first.command.args, { id: "t-1" });

    story.resolve(DeleteTaskCommand, undefined);

    assert.deepStrictEqual(story.model.hiddenTaskIds, ["t-2"]);
  }).pipe(Effect.provide(testLayer))
);
