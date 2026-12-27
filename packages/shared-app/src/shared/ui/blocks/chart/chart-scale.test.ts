import { describe, expect, it } from "@effect/vitest";

import { bandScale, linearScale, niceTicks } from "./chart-scale.ts";

describe("chart scales", () => {
  it("maps linear domain values into the range", () => {
    const scale = linearScale(0, 10, 100, 0);

    expect(scale(0)).toBe(100);
    expect(scale(2.5)).toBe(75);
    expect(scale(10)).toBe(0);
  });

  it("returns a zero based domain for an empty maximum", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
  });

  it("uses steps of one, two, two point five, five or ten", () => {
    expect(niceTicks(7, 4)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(3, 4)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(90, 4)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(0.7, 4)).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  });

  it("keeps whole-number steps for whole-number data", () => {
    expect(niceTicks(2, 4, { integer: true })).toEqual([0, 1, 2]);
    expect(niceTicks(1, 4, { integer: true })).toEqual([0, 1]);
    expect(niceTicks(10, 4, { integer: true })).toEqual([0, 5, 10]);
  });

  it("places bands with padding inside the width", () => {
    const bands = bandScale(4, 100);

    expect(bands.step).toBe(25);
    expect(bands.bandwidth).toBe(20);
    expect(bands.position(1)).toBe(27.5);
    expect(bands.center(1)).toBe(37.5);
  });
});
