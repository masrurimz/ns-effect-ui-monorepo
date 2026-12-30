import { describe, expect, it } from "@effect/vitest";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import type { Canvas } from "effect/ui/html";

import type { ChartConfig } from "./chart-config.ts";
import { chartDefaults } from "./chart-defaults.ts";
import { layoutChart } from "./chart-layout.ts";
import { withAlpha } from "./chart-palette.ts";
import { ChartSpec } from "./chart-spec.ts";
import type { ChartRow } from "./chart-spec.ts";

const one = chartDefaults.light.series["chart-1"];

const two = chartDefaults.light.series["chart-2"];

type CanvasDrawItem = Canvas.Shape;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface ItemBox {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

const config: ChartConfig = {
  A: { label: "A", tone: "chart-1" },
  B: { label: "B", tone: "chart-2" },
  C: { label: "C", tone: "chart-3" },
  D: { label: "D", tone: "chart-4" },
  done: { label: "Done", tone: "chart-2" },
  open: { label: "Open", tone: "chart-1" },
};

const barData: readonly ChartRow[] = [
  { day: "Mon", done: 3, open: 2 },
  { day: "Tue", done: 0, open: 1 },
];

const layoutFor = (
  spec: ChartSpec,
  data: readonly ChartRow[],
  series: readonly string[] = ["open", "done"],
  selectedIndex: number | null = null,
  width = 320,
  height = 200
) =>
  layoutChart({
    categoryKey: "day",
    config,
    data,
    height,
    palette: chartDefaults.light,
    selectedIndex,
    series,
    spec,
    width,
  });

const labelWidth = (content: string): number => content.length * 6.5;

const bottomLabels = (
  spec: ChartSpec,
  data: readonly ChartRow[],
  width: number
) =>
  Arr.filter(
    layoutFor(spec, data, ["open", "done"], null, width).shapes,
    (item): item is Canvas.Text =>
      Predicate.isTagged("Text")(item) &&
      item.align === "center" &&
      item.y > 170
  );

const overlaps = (marks: readonly Canvas.Text[]): boolean =>
  Arr.some(marks, (mark, index) => {
    const next = marks[index + 1];

    return (
      next !== undefined &&
      mark.x + labelWidth(mark.content) / 2 >
        next.x - labelWidth(next.content) / 2
    );
  });

const pointOf = (command: Canvas.PathCommand): Point => {
  if (
    Predicate.isTagged("MoveTo")(command) ||
    Predicate.isTagged("LineTo")(command) ||
    Predicate.isTagged("QuadTo")(command) ||
    Predicate.isTagged("BezierTo")(command)
  ) {
    return { x: command.x, y: command.y };
  }

  return { x: 0, y: 0 };
};

const pointsOf = (item: Canvas.Path): readonly Point[] =>
  Arr.map(
    Arr.filter(
      item.commands,
      (command) => !Predicate.isTagged("Close")(command)
    ),
    (command) => pointOf(command)
  );

const isFilled = (item: CanvasDrawItem): item is Canvas.Rect | Canvas.Path =>
  (Predicate.isTagged("Path")(item) || Predicate.isTagged("Rect")(item)) &&
  "fill" in item &&
  item.fill !== undefined;

const filledItems = (drawn: readonly CanvasDrawItem[]) =>
  Arr.filter(drawn, isFilled);

const boundsOf = (item: Canvas.Rect | Canvas.Path): ItemBox => {
  if (Predicate.isTagged("Rect")(item)) {
    return { height: item.height, width: item.width, x: item.x, y: item.y };
  }

  const points = pointsOf(item);

  const xs = Arr.map(points, (point) => point.x);

  const ys = Arr.map(points, (point) => point.y);

  const x = Arr.isReadonlyArrayNonEmpty(xs)
    ? Arr.min(xs, Num.Order)
    : Number.POSITIVE_INFINITY;

  const y = Arr.isReadonlyArrayNonEmpty(ys)
    ? Arr.min(ys, Num.Order)
    : Number.POSITIVE_INFINITY;

  const maxX = Arr.isReadonlyArrayNonEmpty(xs)
    ? Arr.max(xs, Num.Order)
    : Number.NEGATIVE_INFINITY;

  const maxY = Arr.isReadonlyArrayNonEmpty(ys)
    ? Arr.max(ys, Num.Order)
    : Number.NEGATIVE_INFINITY;

  return {
    height: maxY - y,
    width: maxX - x,
    x,
    y,
  };
};

const strokePath = (drawn: readonly CanvasDrawItem[], stroke: string) =>
  Option.getOrUndefined(
    Arr.findFirst(
      drawn,
      (item): item is Canvas.Path =>
        Predicate.isTagged("Path")(item) && item.stroke === stroke
    )
  );

const angleSweep = (
  points: readonly Point[],
  cx: number,
  cy: number
): number => {
  let total = 0;

  let previous: number | undefined;

  for (const point of points) {
    const angle = Math.atan2(point.y - cy, point.x - cx);

    if (previous !== undefined) {
      total +=
        (((angle - previous) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    }

    previous = angle;
  }

  return total;
};

const outerPointsOf = (
  item: Canvas.Path,
  cx: number,
  cy: number
): readonly Point[] => {
  const points = pointsOf(item);

  const distances = Arr.map(points, (point) =>
    Math.hypot(point.x - cx, point.y - cy)
  );

  const radiusMax = Arr.isReadonlyArrayNonEmpty(distances)
    ? Arr.max(distances, Num.Order)
    : Number.NEGATIVE_INFINITY;

  return Arr.filter(
    points,
    (point) => Math.hypot(point.x - cx, point.y - cy) >= radiusMax - 1e-6
  );
};

describe("layoutChart bar", () => {
  it("stacks series values to the row total", () => {
    const layout = layoutFor(
      ChartSpec.Bar({ layout: "vertical", stacked: true }),
      barData
    );

    const bars = Arr.map(filledItems(layout.shapes), boundsOf);

    expect(bars).toHaveLength(3);

    expect(bars[0]?.height).toBeCloseTo((2 / 6) * 166, 5);
    expect((bars[0]?.y ?? 0) + (bars[0]?.height ?? 0)).toBeCloseTo(174, 5);
    expect(bars[1]?.y).toBeCloseTo(174 - (5 / 6) * 166, 5);
    expect(bars[0]?.width).toBeCloseTo(bars[1]?.width ?? 0, 5);
  });

  it("dims bars outside the selection to thirty five percent alpha", () => {
    const layout = layoutFor(
      ChartSpec.Bar({ layout: "vertical", stacked: true }),
      barData,
      ["open", "done"],
      0
    );

    const bars = filledItems(layout.shapes);

    expect(bars[0]?.fill).toBe(one);
    expect(bars[2]?.fill).toBe(withAlpha(one, 0.35));
  });

  it("groups bars side by side when not stacked", () => {
    const layout = layoutFor(
      ChartSpec.Bar({ layout: "vertical", stacked: false }),
      barData
    );

    const bars = Arr.map(filledItems(layout.shapes), boundsOf);

    expect(bars).toHaveLength(3);
    expect(bars[0]?.width).toBeCloseTo(55.2, 5);
    expect(bars[1]?.width).toBeCloseTo(55.2, 5);
    expect((bars[1]?.x ?? 0) - (bars[0]?.x ?? 0)).toBeCloseTo(55.2, 5);
    expect(bars[0]?.height).toBeCloseTo((2 / 3) * 166, 5);
    expect(bars[1]?.height).toBeCloseTo(166, 5);
    expect((bars[1]?.y ?? 0) + (bars[1]?.height ?? 0)).toBeCloseTo(174, 5);
  });

  it("flips bars horizontally and stacks along x", () => {
    const layout = layoutFor(
      ChartSpec.Bar({ layout: "horizontal", stacked: true }),
      barData
    );

    const bars = Arr.map(filledItems(layout.shapes), boundsOf);

    expect(bars).toHaveLength(3);
    expect(bars[0]?.x).toBeCloseTo(72, 5);
    expect(bars[0]?.width).toBeCloseTo((2 / 6) * 228, 5);
    expect((bars[1]?.x ?? 0) + (bars[1]?.width ?? 0)).toBeCloseTo(
      72 + (5 / 6) * 228,
      5
    );
    expect(bars[0]?.height).toBeCloseTo(bars[1]?.height ?? 0, 5);
  });

  it("hit tests a point against the bar bands", () => {
    const vertical = layoutFor(
      ChartSpec.Bar({ layout: "vertical", stacked: true }),
      barData
    );

    expect(vertical.hit(60, 60)).toBe(0);
    expect(vertical.hit(240, 60)).toBe(1);
    expect(vertical.hit(2, 2)).toBeNull();

    const horizontal = layoutFor(
      ChartSpec.Bar({ layout: "horizontal", stacked: true }),
      barData
    );

    expect(horizontal.hit(100, 40)).toBe(0);
    expect(horizontal.hit(100, 130)).toBe(1);
    expect(horizontal.hit(20, 40)).toBeNull();
  });
});

describe("layoutChart line and area", () => {
  const lineData: readonly ChartRow[] = [
    { day: "Mon", done: 3, open: 2 },
    { day: "Tue", done: 5, open: 4 },
  ];

  it("places line points on the scaled values", () => {
    const layout = layoutFor(
      ChartSpec.Line({ curve: "linear", dots: true }),
      lineData,
      ["open"]
    );

    const line = strokePath(layout.shapes, one);

    const points = line === undefined ? [] : pointsOf(line);

    expect(points).toHaveLength(2);
    expect(points[0]?.y).toBeCloseTo(174 - (2 / 4) * 166, 5);
    expect(points[1]?.y).toBeCloseTo(8, 5);

    const dots = Arr.filter(layout.shapes, (item): item is Canvas.Circle =>
      Predicate.isTagged("Circle")(item)
    );

    expect(dots).toHaveLength(2);
    expect(dots[0]?.y).toBeCloseTo(points[0]?.y ?? 0, 5);
  });

  it("keeps monotone curves within the segment data range", () => {
    const data: readonly ChartRow[] = [
      { day: "Mon", open: 1 },
      { day: "Tue", open: 4 },
      { day: "Wed", open: 2 },
      { day: "Thu", open: 3 },
    ];

    const layout = layoutFor(
      ChartSpec.Line({ curve: "monotone", dots: false }),
      data,
      ["open"]
    );

    const line = strokePath(layout.shapes, one);

    expect(line).toBeDefined();

    const commands = line?.commands ?? [];

    let current: Point | undefined;

    let segments = 0;

    let samples = 0;

    const outOfRange: number[] = [];

    for (const command of commands) {
      if (Predicate.isTagged("MoveTo")(command)) {
        current = { x: command.x, y: command.y };
      } else if (
        Predicate.isTagged("BezierTo")(command) &&
        current !== undefined
      ) {
        const from = current;

        const to = { x: command.x, y: command.y };

        const low = Math.min(from.y, to.y);

        const high = Math.max(from.y, to.y);

        for (let step = 0; step <= 20; step += 1) {
          const t = step / 20;

          const u = 1 - t;

          const y =
            u * u * u * from.y +
            3 * u * u * t * command.cp1y +
            3 * u * t * t * command.cp2y +
            t * t * t * to.y;

          samples += 1;

          if (!Num.between(y, { maximum: high + 1e-9, minimum: low - 1e-9 })) {
            outOfRange.push(y);
          }
        }

        segments += 1;
        current = to;
      }
    }

    expect(segments).toBe(3);
    expect(samples).toBe(63);
    expect(outOfRange).toEqual([]);
  });

  it("stacks areas to the cumulative totals", () => {
    const layout = layoutFor(
      ChartSpec.Area({ curve: "linear", stacked: true }),
      [
        { day: "Mon", done: 3, open: 2 },
        { day: "Tue", done: 1, open: 1 },
      ]
    );

    const fills = Arr.filter(
      filledItems(layout.shapes),
      (item): item is Canvas.Path => Predicate.isTagged("Path")(item)
    );

    const openArea = Option.getOrUndefined(
      Arr.findFirst(fills, (item) => item.fill === withAlpha(one, 0.3))
    );

    const doneArea = Option.getOrUndefined(
      Arr.findFirst(fills, (item) => item.fill === withAlpha(two, 0.3))
    );

    expect(openArea).toBeDefined();
    expect(doneArea).toBeDefined();

    const openPoints = openArea === undefined ? [] : pointsOf(openArea);

    const donePoints = doneArea === undefined ? [] : pointsOf(doneArea);

    expect(openPoints[0]?.y).toBeCloseTo(174 - (2 / 6) * 166, 5);
    expect(donePoints[0]?.y).toBeCloseTo(174 - ((2 + 3) / 6) * 166, 5);
  });

  it("hit tests line and area by nearest category band", () => {
    const line = layoutFor(
      ChartSpec.Line({ curve: "linear", dots: false }),
      lineData,
      ["open"]
    );

    expect(line.hit(120, 40)).toBe(0);
    expect(line.hit(260, 40)).toBe(1);

    const area = layoutFor(
      ChartSpec.Area({ curve: "linear", stacked: false }),
      lineData,
      ["open"]
    );

    expect(area.hit(120, 40)).toBe(0);
    expect(area.hit(260, 40)).toBe(1);
  });
});

describe("layoutChart pie and radial", () => {
  const pieData: readonly ChartRow[] = [
    { day: "A", open: 1 },
    { day: "B", open: 3 },
  ];

  it("sweeps pie slices whose angles sum to a full turn", () => {
    const layout = layoutFor(ChartSpec.Pie({ innerRadius: 0 }), pieData, [
      "open",
    ]);

    const slices = Arr.filter(
      filledItems(layout.shapes),
      (item): item is Canvas.Path => Predicate.isTagged("Path")(item)
    );

    expect(slices).toHaveLength(2);

    const sweeps = Arr.map(slices, (slice) =>
      angleSweep(outerPointsOf(slice, 160, 100), 160, 100)
    );

    expect(sweeps[0]).toBeCloseTo(Math.PI / 2, 5);
    expect(sweeps[1]).toBeCloseTo((3 * Math.PI) / 2, 5);
    expect((sweeps[0] ?? 0) + (sweeps[1] ?? 0)).toBeCloseTo(Math.PI * 2, 5);
  });

  it("hit tests pie slices by angle and donuts exclude the hole", () => {
    const pie = layoutFor(ChartSpec.Pie({ innerRadius: 0 }), pieData, ["open"]);

    const angle = -Math.PI / 4;

    const pointX = 160 + 70 * Math.cos(angle);

    const pointY = 100 + 70 * Math.sin(angle);

    expect(pie.hit(pointX, pointY)).toBe(0);
    expect(pie.hit(160 + 70 * Math.cos(Math.PI), 100)).toBe(1);

    const donut = layoutFor(ChartSpec.Pie({ innerRadius: 0.6 }), pieData, [
      "open",
    ]);

    expect(donut.hit(pointX, pointY)).toBe(0);
    expect(donut.hit(170, 100)).toBeNull();
  });

  it("sweeps radial rings proportionally to the maximum", () => {
    const layout = layoutFor(ChartSpec.Radial(), pieData, ["open"]);

    const rings = Arr.filter(
      filledItems(layout.shapes),
      (item): item is Canvas.Path => Predicate.isTagged("Path")(item)
    );

    expect(rings).toHaveLength(2);

    const sweeps = Arr.map(rings, (ring) =>
      angleSweep(outerPointsOf(ring, 160, 100), 160, 100)
    );

    expect(sweeps[0]).toBeCloseTo((2 * Math.PI) / 3, 5);
    expect(sweeps[1]).toBeCloseTo(Math.PI * 2, 5);
  });

  it("hit tests radial rings by radius and sweep", () => {
    const layout = layoutFor(ChartSpec.Radial(), pieData, ["open"]);

    expect(layout.hit(160, 100 - 70)).toBe(0);
    expect(layout.hit(160, 100 + 30)).toBe(1);
    expect(layout.hit(160, 100 + 70)).toBeNull();
  });
});

describe("layoutChart radar", () => {
  const radarData: readonly ChartRow[] = [
    { day: "A", open: 2 },
    { day: "B", open: 4 },
    { day: "C", open: 1 },
    { day: "D", open: 0 },
  ];

  it("places vertices at value over maximum radius", () => {
    const layout = layoutFor(ChartSpec.Radar({ dots: false }), radarData, [
      "open",
    ]);

    const polygon = Option.getOrUndefined(
      Arr.findFirst(
        layout.shapes,
        (item): item is Canvas.Path =>
          Predicate.isTagged("Path")(item) && item.fill === withAlpha(one, 0.22)
      )
    );

    expect(polygon).toBeDefined();

    const points = polygon === undefined ? [] : pointsOf(polygon);

    const radii = Arr.map(points, (point) =>
      Math.hypot(point.x - 160, point.y - 100)
    );

    expect(radii[0]).toBeCloseTo(36, 5);
    expect(radii[1]).toBeCloseTo(72, 5);
    expect(radii[2]).toBeCloseTo(18, 5);
    expect(radii[3]).toBeCloseTo(0, 5);
  });

  it("hit tests radar by nearest axis angle", () => {
    const layout = layoutFor(ChartSpec.Radar({ dots: false }), radarData, [
      "open",
    ]);

    expect(layout.hit(160, 70)).toBe(0);
    expect(layout.hit(200, 100)).toBe(1);
    expect(layout.hit(160, 130)).toBe(2);
    expect(layout.hit(120, 100)).toBe(3);
  });

  it("keeps every axis label inside the canvas at narrow widths", () => {
    const skillData: readonly ChartRow[] = [
      { day: "TypeScript", open: 186 },
      { day: "Effect UI", open: 165 },
      { day: "NativeScript", open: 145 },
      { day: "CSS", open: 190 },
      { day: "Testing", open: 132 },
      { day: "Backend", open: 158 },
    ];

    for (const width of [185, 240, 288, 320, 800]) {
      const layout = layoutFor(
        ChartSpec.Radar({ dots: false }),
        skillData,
        ["open"],
        null,
        width,
        240
      );

      const marks = Arr.filter(layout.shapes, (item): item is Canvas.Text =>
        Predicate.isTagged("Text")(item)
      );

      expect(Arr.map(marks, (mark) => mark.content)).toEqual(
        Arr.map(skillData, (row) => String(row.day))
      );

      for (const mark of marks) {
        const textWidth = labelWidth(mark.content);

        let left = mark.x - textWidth / 2;

        if (mark.align === "left") {
          left = mark.x;
        } else if (mark.align === "right") {
          left = mark.x - textWidth;
        }

        expect(left).toBeGreaterThanOrEqual(0);
        expect(left + textWidth).toBeLessThanOrEqual(width);
        expect(mark.y - 6).toBeGreaterThanOrEqual(0);
        expect(mark.y + 6).toBeLessThanOrEqual(240);
      }
    }
  });
});

describe("layoutChart empty data", () => {
  it("reports no data for an all zero dataset", () => {
    const layout = layoutFor(
      ChartSpec.Bar({ layout: "vertical", stacked: true }),
      [{ day: "Mon", done: 0, open: 0 }]
    );

    expect(layout.hasData).toBe(false);
    expect(layout.shapes).toHaveLength(0);
    expect(layout.hit(60, 60)).toBeNull();
  });
});

describe("layoutChart category labels", () => {
  const monthData: readonly ChartRow[] = [
    { day: "January", done: 80, open: 186 },
    { day: "February", done: 200, open: 305 },
    { day: "March", done: 120, open: 237 },
    { day: "April", done: 190, open: 73 },
    { day: "May", done: 130, open: 209 },
    { day: "June", done: 140, open: 214 },
  ];

  it("thins full month names at 320 so adjacent label boxes never overlap", () => {
    const specs = [
      ChartSpec.Bar({ layout: "vertical", stacked: true }),
      ChartSpec.Line({ curve: "linear", dots: true }),
      ChartSpec.Area({ curve: "linear", stacked: true }),
    ];

    for (const spec of specs) {
      const marks = bottomLabels(spec, monthData, 320);

      expect(marks.length).toBeGreaterThan(0);
      expect(marks.length).toBeLessThan(monthData.length);
      expect(overlaps(marks)).toBe(false);
    }
  });

  it("keeps every month label at 1200 where the bands are wide enough", () => {
    const marks = bottomLabels(
      ChartSpec.Bar({ layout: "vertical", stacked: true }),
      monthData,
      1200
    );

    expect(Arr.map(marks, (mark) => mark.content)).toEqual(
      Arr.map(monthData, (row) => String(row.day))
    );
    expect(overlaps(marks)).toBe(false);
  });
});
