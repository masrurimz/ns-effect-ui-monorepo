import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";
import * as Str from "effect/String";

import { TaskSchema, UpdateTaskSchema } from "../src/tasks/task.ts";
import type { UpdateTask } from "../src/tasks/task.ts";

const long = (count: number) => Str.repeat("x", count);

describe("task text limits", () => {
  it.effect("rejects an empty title", () =>
    Effect.gen(function* checkEmpty() {
      const result = yield* Effect.exit(
        Schema.decodeEffect(UpdateTaskSchema)({ id: "t-1", title: "" })
      );

      expect(result._tag).toBe("Failure");
    })
  );

  it.effect("rejects a title over the name limit", () =>
    Effect.gen(function* checkTitle() {
      const result = yield* Effect.exit(
        Schema.decodeEffect(UpdateTaskSchema)({
          id: "t-1",
          title: long(121),
        })
      );

      expect(result._tag).toBe("Failure");
    })
  );

  it.effect("rejects a tag over the name limit", () =>
    Effect.gen(function* checkTag() {
      const result = yield* Effect.exit(
        Schema.decodeEffect(UpdateTaskSchema)({
          id: "t-1",
          tag: long(121),
        })
      );

      expect(result._tag).toBe("Failure");
    })
  );

  it.effect("rejects notes over the note limit", () =>
    Effect.gen(function* checkNotes() {
      const result = yield* Effect.exit(
        Schema.decodeEffect(UpdateTaskSchema)({
          id: "t-1",
          notes: long(5001),
        })
      );

      expect(result._tag).toBe("Failure");
    })
  );

  it.effect("accepts boundary-length title, tag and notes", () =>
    Effect.gen(function* checkBoundary() {
      const decoded: UpdateTask = yield* Schema.decodeEffect(UpdateTaskSchema)({
        id: "t-1",
        notes: long(5000),
        tag: long(120),
        title: long(120),
      });

      expect(decoded.title).toBe(long(120));
      expect(decoded.tag).toBe(long(120));
      expect(decoded.notes).toBe(long(5000));
    })
  );

  it.effect("still reads a stored task from before the limits", () =>
    Effect.gen(function* readOld() {
      const task = yield* Schema.decodeEffect(TaskSchema)({
        canDelete: true,
        canEdit: true,
        createdAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
        done: false,
        dueAt: null,
        id: "t-1",
        notes: long(6000),
        orgId: "root",
        priority: "normal",
        startedAt: null,
        tag: "",
        title: long(200),
      });

      expect(task.tag).toBe("");
      expect(task.notes).toBe(long(6000));
    })
  );
});
