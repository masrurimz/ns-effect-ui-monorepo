import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Str from "effect/String";

import { CreateTask } from "../src/current-user/current-user.ts";

const long = (count: number) => Str.repeat("x", count);

describe("CreateTask text limits", () => {
  it.effect("rejects an empty title and a long tag", () =>
    Effect.gen(function* checkLimits() {
      const emptyTitle = yield* Effect.exit(
        Schema.decodeEffect(CreateTask)({
          priority: "normal",
          tag: "core",
          title: "",
        })
      );

      expect(emptyTitle._tag).toBe("Failure");

      const longTag = yield* Effect.exit(
        Schema.decodeEffect(CreateTask)({
          priority: "normal",
          tag: long(121),
          title: "ok",
        })
      );

      expect(longTag._tag).toBe("Failure");
    })
  );

  it.effect("accepts a boundary-length title and tag", () =>
    Effect.gen(function* checkBoundary() {
      const decoded = yield* Schema.decodeEffect(CreateTask)({
        priority: "normal",
        tag: long(120),
        title: long(120),
      });

      expect(decoded.title).toBe(long(120));
      expect(decoded.tag).toBe(long(120));
    })
  );
});
