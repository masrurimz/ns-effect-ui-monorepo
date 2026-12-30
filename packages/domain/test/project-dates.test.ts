import { describe, expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import {
  CreateProjectSchema,
  DateStringSchema,
  UpdateProjectSchema,
} from "../src/projects/project.ts";

describe("project date validation", () => {
  it.effect("rejects impossible calendar dates", () =>
    Effect.gen(function* checkImpossible() {
      for (const bad of [
        "2026-02-31",
        "2026-13-01",
        "2026-04-31",
        "2023-02-29",
        "2026-00-10",
        "2026-01-00",
      ]) {
        expect(
          (yield* Effect.exit(Schema.decodeEffect(DateStringSchema)(bad)))._tag
        ).toBe("Failure");
      }
    })
  );

  it.effect("accepts real dates, including leap day", () =>
    Effect.gen(function* checkReal() {
      expect(
        (yield* Effect.exit(
          Schema.decodeEffect(DateStringSchema)("2024-02-29")
        ))._tag
      ).toBe("Success");
      expect(
        (yield* Effect.exit(
          Schema.decodeEffect(DateStringSchema)("2026-12-31")
        ))._tag
      ).toBe("Success");
    })
  );

  it.effect("rejects create with end before start", () =>
    Effect.gen(function* checkCreateOrder() {
      expect(
        (yield* Effect.exit(
          Schema.decodeEffect(CreateProjectSchema)({
            endsOn: "2026-01-01",
            name: "x",
            note: "",
            startsOn: "2026-02-01",
          })
        ))._tag
      ).toBe("Failure");
    })
  );

  it.effect("accepts create with end on or after start", () =>
    Effect.gen(function* checkCreateEqual() {
      expect(
        (yield* Effect.exit(
          Schema.decodeEffect(CreateProjectSchema)({
            endsOn: "2026-02-01",
            name: "x",
            note: "",
            startsOn: "2026-02-01",
          })
        ))._tag
      ).toBe("Success");
    })
  );

  it.effect("rejects update with both dates and end before start", () =>
    Effect.gen(function* checkUpdateOrder() {
      expect(
        (yield* Effect.exit(
          Schema.decodeEffect(UpdateProjectSchema)({
            endsOn: "2026-01-01",
            id: "east",
            startsOn: "2026-02-01",
          })
        ))._tag
      ).toBe("Failure");
    })
  );
});
