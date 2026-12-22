import * as Predicate from "effect/Predicate";
import { Canvas } from "effect/ui/html";

import type { ChartConfig } from "./chart-config.ts";
import { withAlpha } from "./chart-palette.ts";
import type { ChartPalette } from "./chart-palette.ts";
import { bandScale, linearScale, niceTicks } from "./chart-scale.ts";
import type { ChartRow, ChartSpec } from "./chart-spec.ts";

// oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
type CanvasDrawItem = Canvas.Shape;

type PathCommand = Canvas.PathCommand;

export interface ChartLayoutInput {
  readonly categoryKey: string;
  readonly config: ChartConfig;
  readonly data: readonly ChartRow[];
  readonly height: number;
  readonly palette: ChartPalette;
  readonly selectedIndex: number | null;
  readonly series: readonly string[];
  readonly spec: ChartSpec;
  readonly width: number;
}

export interface ChartLayout {
  readonly hasData: boolean;
  readonly hit: (x: number, y: number) => number | null;
  readonly plotLeft: number;
  // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
  readonly shapes: readonly CanvasDrawItem[];
}

interface HitRect {
  readonly h: number;
  readonly index: number;
  readonly w: number;
  readonly x: number;
  readonly y: number;
}

interface CartesianPlot {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

interface CurveSegment {
  readonly cp1: Point | undefined;
  readonly cp2: Point | undefined;
  readonly from: Point;
  readonly to: Point;
}

const marginLeft = 36;

const marginLeftHorizontal = 72;

const marginRight = 8;

const marginRightHorizontal = 20;

const marginTop = 8;

const marginBottom = 26;

const axisFont = "11px sans-serif";

export const categoryLabelWidth = (content: string): number =>
  content.length * 6.5;

const radarLabelGap = 12;

const radarLabelEdge = 2;

const radarLabelHalfHeight = 6;

const categoryStride = (labels: readonly string[], step: number): number => {
  const widest = Math.max(0, ...labels.map(categoryLabelWidth));

  return widest <= step ? 1 : Math.ceil(widest / step);
};

const categoryLabelsFor = (input: ChartLayoutInput): readonly string[] =>
  input.data.map((row) => String(row[input.categoryKey] ?? ""));

const barRadius = 4;

const lineStrokeWidth = 2;

const startAngle = -Math.PI / 2;

const fullTurn = Math.PI * 2;

const numericValue = (row: ChartRow, key: string): number => {
  const value = Number(row[key] ?? 0);

  return Number.isFinite(value) && value > 0 ? value : 0;
};

const valueMatrix = (
  data: readonly ChartRow[],
  series: readonly string[]
): readonly (readonly number[])[] =>
  data.map((row) => series.map((key) => numericValue(row, key)));

export const chartHasData = (input: ChartLayoutInput): boolean => {
  const [first] = input.series;

  if (first === undefined) {
    return false;
  }

  const categorical =
    Predicate.isTagged("Pie")(input.spec) ||
    Predicate.isTagged("Radial")(input.spec);

  const keys = categorical ? [first] : input.series;

  return input.data.some((row) =>
    keys.some((key) => numericValue(row, key) > 0)
  );
};

export const seriesColor = (
  config: ChartConfig,
  palette: ChartPalette,
  key: string
): string => {
  const seriesConfig = config[key];

  return seriesConfig
    ? palette.series[seriesConfig.tone]
    : palette.series["chart-1"];
};

const segmentFill = (
  config: ChartConfig,
  palette: ChartPalette,
  key: string,
  dimmed: boolean
): string => {
  const color = seriesColor(config, palette, key);

  return dimmed ? withAlpha(color, 0.35) : color;
};

const emptyLayout = (plotLeft = 0): ChartLayout => ({
  hasData: false,
  hit: () => null,
  plotLeft,
  // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
  shapes: [],
});

const rectHit = (
  hits: readonly HitRect[],
  x: number,
  y: number
): number | null => {
  for (const hit of hits) {
    if (x >= hit.x && x < hit.x + hit.w && y >= hit.y && y < hit.y + hit.h) {
      return hit.index;
    }
  }

  return null;
};

const plotFor = (
  input: ChartLayoutInput,
  left: number,
  right = marginRight
): CartesianPlot => ({
  bottom: Math.max(marginTop + 1, input.height - marginBottom),
  left,
  right: Math.max(left + 1, input.width - right),
  top: marginTop,
});

const ticksFor = (
  matrix: readonly (readonly number[])[],
  stacked: boolean
): readonly number[] => {
  let maxValue = 0;

  for (const values of matrix) {
    let candidate = 0;

    if (stacked) {
      for (const value of values) {
        candidate += value;
      }
    } else {
      candidate = Math.max(0, ...values);
    }

    if (candidate > maxValue) {
      maxValue = candidate;
    }
  }

  const integer = matrix.every((values) =>
    values.every((value) => Number.isInteger(value))
  );

  return niceTicks(maxValue, 4, { integer });
};

const yAxisMarks = (
  palette: ChartPalette,
  plot: CartesianPlot,
  ticks: readonly number[],
  scaleY: (value: number) => number
): CanvasDrawItem[] => {
  const marks: CanvasDrawItem[] = [];

  for (const tick of ticks) {
    const y = scaleY(tick);

    marks.push(
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x: plot.left, y }),
          Canvas.PathCommand.LineTo({ x: plot.right, y }),
        ],
        lineWidth: 1,
        stroke: palette.grid,
      }),
      Canvas.Text({
        align: "right",
        baseline: "middle",
        content: String(tick),
        fill: palette.axis,
        font: axisFont,
        x: plot.left - 6,
        y,
      })
    );
  }

  return marks;
};

const xAxisMarks = (
  palette: ChartPalette,
  plot: CartesianPlot,
  ticks: readonly number[],
  scaleX: (value: number) => number
): CanvasDrawItem[] => {
  const marks: CanvasDrawItem[] = [];

  for (const tick of ticks) {
    const x = scaleX(tick);

    marks.push(
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x, y: plot.top }),
          Canvas.PathCommand.LineTo({ x, y: plot.bottom }),
        ],
        lineWidth: 1,
        stroke: palette.grid,
      }),
      Canvas.Text({
        align: "center",
        baseline: "top",
        content: String(tick),
        fill: palette.axis,
        font: axisFont,
        x,
        y: plot.bottom + 6,
      })
    );
  }

  return marks;
};

const categoryMark = (
  palette: ChartPalette,
  content: string,
  x: number,
  y: number
): CanvasDrawItem =>
  Canvas.Text({
    align: "center",
    baseline: "top",
    content,
    fill: palette.axis,
    font: axisFont,
    x,
    y,
  });

const roundedTopPath = (
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string
): CanvasDrawItem => {
  const radius = Math.min(barRadius, height / 2, width / 2);

  if (radius <= 0) {
    return Canvas.Rect({ fill, height, width, x, y });
  }

  return Canvas.Path({
    commands: [
      Canvas.PathCommand.MoveTo({ x, y: y + height }),
      Canvas.PathCommand.LineTo({ x, y: y + radius }),
      Canvas.PathCommand.QuadTo({ cpx: x, cpy: y, x: x + radius, y }),
      Canvas.PathCommand.LineTo({ x: x + width - radius, y }),
      Canvas.PathCommand.QuadTo({
        cpx: x + width,
        cpy: y,
        x: x + width,
        y: y + radius,
      }),
      Canvas.PathCommand.LineTo({ x: x + width, y: y + height }),
      Canvas.PathCommand.Close(),
    ],
    fill,
  });
};

const roundedRightPath = (
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string
): CanvasDrawItem => {
  const radius = Math.min(barRadius, width / 2, height / 2);

  if (radius <= 0) {
    return Canvas.Rect({ fill, height, width, x, y });
  }

  return Canvas.Path({
    commands: [
      Canvas.PathCommand.MoveTo({ x, y }),
      Canvas.PathCommand.LineTo({ x: x + width - radius, y }),
      Canvas.PathCommand.QuadTo({
        cpx: x + width,
        cpy: y,
        x: x + width,
        y: y + radius,
      }),
      Canvas.PathCommand.LineTo({ x: x + width, y: y + height - radius }),
      Canvas.PathCommand.QuadTo({
        cpx: x + width,
        cpy: y + height,
        x: x + width - radius,
        y: y + height,
      }),
      Canvas.PathCommand.LineTo({ x, y: y + height }),
      Canvas.PathCommand.Close(),
    ],
    fill,
  });
};

const topSeriesIndex = (values: readonly number[]): number => {
  let top = -1;

  for (const [seriesIndex, value] of values.entries()) {
    if (value > 0) {
      top = seriesIndex;
    }
  }

  return top;
};

type BarSpec = Extract<ChartSpec, { _tag: "Bar" }>;

const layoutBarVertical = (
  input: ChartLayoutInput,
  spec: BarSpec
): ChartLayout => {
  const plot = plotFor(input, marginLeft);

  const plotWidth = plot.right - plot.left;

  const plotHeight = plot.bottom - plot.top;

  const matrix = valueMatrix(input.data, input.series);

  const ticks = ticksFor(matrix, spec.stacked);

  const domainMax = ticks.at(-1) ?? 1;

  const scaleY = linearScale(0, domainMax, plot.bottom, plot.top);

  const bands = bandScale(input.data.length, plotWidth);

  const stride = categoryStride(categoryLabelsFor(input), bands.step);

  const marks = yAxisMarks(input.palette, plot, ticks, scaleY);

  const hits: HitRect[] = [];

  for (const [index, row] of input.data.entries()) {
    const bandX = plot.left + bands.position(index);

    hits.push({
      h: plotHeight,
      index,
      w: bands.step,
      x: plot.left + index * bands.step,
      y: plot.top,
    });

    const values = matrix[index] ?? [];

    const topIndex = topSeriesIndex(values);

    const groupWidth = spec.stacked
      ? bands.bandwidth
      : bands.bandwidth / Math.max(1, input.series.length);

    let cumulative = 0;

    for (const [seriesIndex, key] of input.series.entries()) {
      const value = values[seriesIndex] ?? 0;

      if (value <= 0) {
        continue;
      }

      const base = spec.stacked ? cumulative : 0;

      const yTop = scaleY(base + value);

      const yBottom = scaleY(base);

      const segmentHeight = Math.max(0, yBottom - yTop);

      const x = spec.stacked ? bandX : bandX + seriesIndex * groupWidth;

      const dimmed =
        input.selectedIndex !== null && input.selectedIndex !== index;

      const fill = segmentFill(input.config, input.palette, key, dimmed);

      const rounded = spec.stacked ? seriesIndex === topIndex : true;

      marks.push(
        rounded
          ? roundedTopPath(x, yTop, groupWidth, segmentHeight, fill)
          : Canvas.Rect({
              fill,
              height: segmentHeight,
              width: groupWidth,
              x,
              y: yTop,
            })
      );
      cumulative += value;
    }

    if (index % stride === 0) {
      marks.push(
        categoryMark(
          input.palette,
          String(row[input.categoryKey] ?? ""),
          plot.left + bands.center(index),
          plot.bottom + 6
        )
      );
    }
  }

  return {
    hasData: true,
    hit: (x, y) => rectHit(hits, x, y),
    plotLeft: plot.left,
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

const layoutBarHorizontal = (
  input: ChartLayoutInput,
  spec: BarSpec
): ChartLayout => {
  const plot = plotFor(input, marginLeftHorizontal, marginRightHorizontal);

  const plotWidth = plot.right - plot.left;

  const plotHeight = plot.bottom - plot.top;

  const matrix = valueMatrix(input.data, input.series);

  const ticks = ticksFor(matrix, spec.stacked);

  const domainMax = ticks.at(-1) ?? 1;

  const scaleX = linearScale(0, domainMax, plot.left, plot.right);

  const bands = bandScale(input.data.length, plotHeight);

  const marks = xAxisMarks(input.palette, plot, ticks, scaleX);

  const hits: HitRect[] = [];

  for (const [index, row] of input.data.entries()) {
    const bandY = plot.top + bands.position(index);

    hits.push({
      h: bands.step,
      index,
      w: plotWidth,
      x: plot.left,
      y: plot.top + index * bands.step,
    });

    const values = matrix[index] ?? [];

    const topIndex = topSeriesIndex(values);

    const groupHeight = spec.stacked
      ? bands.bandwidth
      : bands.bandwidth / Math.max(1, input.series.length);

    let cumulative = 0;

    for (const [seriesIndex, key] of input.series.entries()) {
      const value = values[seriesIndex] ?? 0;

      if (value <= 0) {
        continue;
      }

      const base = spec.stacked ? cumulative : 0;

      const xStart = scaleX(base);

      const xEnd = scaleX(base + value);

      const segmentWidth = Math.max(0, xEnd - xStart);

      const y = spec.stacked ? bandY : bandY + seriesIndex * groupHeight;

      const dimmed =
        input.selectedIndex !== null && input.selectedIndex !== index;

      const fill = segmentFill(input.config, input.palette, key, dimmed);

      const rounded = spec.stacked ? seriesIndex === topIndex : true;

      marks.push(
        rounded
          ? roundedRightPath(xStart, y, segmentWidth, groupHeight, fill)
          : Canvas.Rect({
              fill,
              height: groupHeight,
              width: segmentWidth,
              x: xStart,
              y,
            })
      );
      cumulative += value;
    }

    marks.push(
      Canvas.Text({
        align: "right",
        baseline: "middle",
        content: String(row[input.categoryKey] ?? ""),
        fill: input.palette.axis,
        font: axisFont,
        x: plot.left - 6,
        y: plot.top + bands.center(index),
      })
    );
  }

  return {
    hasData: true,
    hit: (x, y) => rectHit(hits, x, y),
    plotLeft: plot.left,
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

const layoutBar = (input: ChartLayoutInput, spec: BarSpec): ChartLayout =>
  spec.layout === "vertical"
    ? layoutBarVertical(input, spec)
    : layoutBarHorizontal(input, spec);

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

const curveSegments = (
  points: readonly Point[],
  curve: "linear" | "monotone"
): readonly CurveSegment[] => {
  const segments: CurveSegment[] = [];

  if (points.length < 2) {
    return segments;
  }

  if (curve === "linear" || points.length === 2) {
    for (const [index, from] of points.entries()) {
      const to = points[index + 1];

      if (to !== undefined) {
        segments.push({ cp1: undefined, cp2: undefined, from, to });
      }
    }

    return segments;
  }

  const slopes: number[] = [];

  for (const [index] of points.entries()) {
    const from = points[index];
    const to = points[index + 1];

    if (from !== undefined && to !== undefined) {
      slopes.push((to.y - from.y) / (to.x - from.x));
    }
  }

  const tangents: number[] = points.map((point, index) => {
    const previous = slopes[index - 1];
    const next = slopes[index];

    if (index === 0) {
      return next ?? 0;
    }

    if (index === points.length - 1) {
      return previous ?? 0;
    }

    if (
      previous === undefined ||
      next === undefined ||
      previous === 0 ||
      next === 0 ||
      Math.sign(previous) !== Math.sign(next)
    ) {
      return 0;
    }

    const before = points[index - 1];
    const current = point;
    const after = points[index + 1];

    if (before === undefined || after === undefined) {
      return 0;
    }

    const dxBefore = current.x - before.x;

    const dxAfter = after.x - current.x;

    return (dxBefore + dxAfter) / (dxBefore / previous + dxAfter / next);
  });

  for (const [index, from] of points.entries()) {
    const to = points[index + 1];

    if (to === undefined) {
      continue;
    }

    const dx = to.x - from.x;

    const lowY = Math.min(from.y, to.y);

    const highY = Math.max(from.y, to.y);

    const cp1Y = clamp(from.y + ((tangents[index] ?? 0) * dx) / 3, lowY, highY);

    const cp2Y = clamp(
      to.y - ((tangents[index + 1] ?? 0) * dx) / 3,
      lowY,
      highY
    );

    segments.push({
      cp1: { x: from.x + dx / 3, y: cp1Y },
      cp2: { x: to.x - dx / 3, y: cp2Y },
      from,
      to,
    });
  }

  return segments;
};

const appendSegment = (
  commands: PathCommand[],
  segment: CurveSegment,
  reversed: boolean
): void => {
  const end = reversed ? segment.from : segment.to;

  const cp1 = reversed ? segment.cp2 : segment.cp1;

  const cp2 = reversed ? segment.cp1 : segment.cp2;

  if (cp1 === undefined || cp2 === undefined) {
    commands.push(Canvas.PathCommand.LineTo(end));
  } else {
    commands.push(
      Canvas.PathCommand.BezierTo({
        cp1x: cp1.x,
        cp1y: cp1.y,
        cp2x: cp2.x,
        cp2y: cp2.y,
        x: end.x,
        y: end.y,
      })
    );
  }
};

const forwardCommands = (
  points: readonly Point[],
  segments: readonly CurveSegment[]
): PathCommand[] => {
  const commands: PathCommand[] = [];

  const [first] = points;

  if (first === undefined) {
    return commands;
  }

  commands.push(Canvas.PathCommand.MoveTo(first));

  for (const segment of segments) {
    appendSegment(commands, segment, false);
  }

  return commands;
};

const pointsForSeries = (
  matrix: readonly (readonly number[])[],
  seriesIndex: number,
  stacked: boolean,
  xAt: (index: number) => number,
  scaleY: (value: number) => number,
  baseline: number
): readonly Point[] =>
  matrix.map((values, index) => {
    let value = baseline;

    if (stacked) {
      value = 0;

      for (let cursor = 0; cursor <= seriesIndex; cursor += 1) {
        value += values[cursor] ?? 0;
      }
    } else {
      value = values[seriesIndex] ?? 0;
    }

    return { x: xAt(index), y: scaleY(value) };
  });

const layoutLine = (
  input: ChartLayoutInput,
  spec: Extract<ChartSpec, { _tag: "Line" }>
): ChartLayout => {
  const plot = plotFor(input, marginLeft);

  const plotWidth = plot.right - plot.left;

  const matrix = valueMatrix(input.data, input.series);

  const ticks = ticksFor(matrix, false);

  const domainMax = ticks.at(-1) ?? 1;

  const scaleY = linearScale(0, domainMax, plot.bottom, plot.top);

  const bands = bandScale(input.data.length, plotWidth);

  const stride = categoryStride(categoryLabelsFor(input), bands.step);

  const marks = yAxisMarks(input.palette, plot, ticks, scaleY);

  const xAt = (index: number) => plot.left + bands.center(index);

  for (const [seriesIndex, key] of input.series.entries()) {
    const color = seriesColor(input.config, input.palette, key);

    const points = pointsForSeries(matrix, seriesIndex, false, xAt, scaleY, 0);

    const segments = curveSegments(points, spec.curve);

    marks.push(
      Canvas.Path({
        commands: forwardCommands(points, segments),
        lineCap: "round",
        lineJoin: "round",
        lineWidth: lineStrokeWidth,
        stroke: color,
      })
    );

    if (spec.dots) {
      for (const point of points) {
        marks.push(
          Canvas.Circle({ fill: color, radius: 3, x: point.x, y: point.y })
        );
      }
    }
  }

  if (
    input.selectedIndex !== null &&
    input.selectedIndex >= 0 &&
    input.selectedIndex < input.data.length
  ) {
    const x = xAt(input.selectedIndex);

    marks.push(
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x, y: plot.top }),
          Canvas.PathCommand.LineTo({ x, y: plot.bottom }),
        ],
        lineWidth: 1,
        stroke: input.palette.axis,
      })
    );
  }

  for (const [index, row] of input.data.entries()) {
    if (index % stride === 0) {
      marks.push(
        categoryMark(
          input.palette,
          String(row[input.categoryKey] ?? ""),
          xAt(index),
          plot.bottom + 6
        )
      );
    }
  }

  const hits: HitRect[] = input.data.map((_row, index) => ({
    h: plot.bottom - plot.top,
    index,
    w: bands.step,
    x: plot.left + index * bands.step,
    y: plot.top,
  }));

  return {
    hasData: true,
    hit: (x, y) => rectHit(hits, x, y),
    plotLeft: plot.left,
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

const layoutArea = (
  input: ChartLayoutInput,
  spec: Extract<ChartSpec, { _tag: "Area" }>
): ChartLayout => {
  const plot = plotFor(input, marginLeft);

  const plotWidth = plot.right - plot.left;

  const matrix = valueMatrix(input.data, input.series);

  const ticks = ticksFor(matrix, spec.stacked);

  const domainMax = ticks.at(-1) ?? 1;

  const scaleY = linearScale(0, domainMax, plot.bottom, plot.top);

  const bands = bandScale(input.data.length, plotWidth);

  const stride = categoryStride(categoryLabelsFor(input), bands.step);

  const marks = yAxisMarks(input.palette, plot, ticks, scaleY);

  const xAt = (index: number) => plot.left + bands.center(index);

  const baselineY = scaleY(0);

  for (const [seriesIndex, key] of input.series.entries()) {
    const color = seriesColor(input.config, input.palette, key);

    const points = pointsForSeries(
      matrix,
      seriesIndex,
      spec.stacked,
      xAt,
      scaleY,
      0
    );

    const segments = curveSegments(points, spec.curve);

    const commands = forwardCommands(points, segments);

    if (spec.stacked && seriesIndex > 0) {
      const lowerPoints = pointsForSeries(
        matrix,
        seriesIndex - 1,
        true,
        xAt,
        scaleY,
        0
      );

      const lowerLast = lowerPoints.at(-1);

      if (lowerLast !== undefined) {
        commands.push(Canvas.PathCommand.LineTo(lowerLast));
      }

      const lowerSegments = curveSegments(lowerPoints, spec.curve);

      for (let index = lowerSegments.length - 1; index >= 0; index -= 1) {
        const segment = lowerSegments[index];

        if (segment !== undefined) {
          appendSegment(commands, segment, true);
        }
      }
    } else {
      const [first] = points;
      const last = points.at(-1);

      if (first !== undefined && last !== undefined) {
        commands.push(
          Canvas.PathCommand.LineTo({ x: last.x, y: baselineY }),
          Canvas.PathCommand.LineTo({ x: first.x, y: baselineY })
        );
      }
    }

    commands.push(Canvas.PathCommand.Close());

    marks.push(
      Canvas.Path({ commands, fill: withAlpha(color, 0.3) }),
      Canvas.Path({
        commands: forwardCommands(points, segments),
        lineCap: "round",
        lineJoin: "round",
        lineWidth: lineStrokeWidth,
        stroke: color,
      })
    );
  }

  if (
    input.selectedIndex !== null &&
    input.selectedIndex >= 0 &&
    input.selectedIndex < input.data.length
  ) {
    const x = xAt(input.selectedIndex);

    marks.push(
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x, y: plot.top }),
          Canvas.PathCommand.LineTo({ x, y: plot.bottom }),
        ],
        lineWidth: 1,
        stroke: input.palette.axis,
      })
    );
  }

  for (const [index, row] of input.data.entries()) {
    if (index % stride === 0) {
      marks.push(
        categoryMark(
          input.palette,
          String(row[input.categoryKey] ?? ""),
          xAt(index),
          plot.bottom + 6
        )
      );
    }
  }

  const hits: HitRect[] = input.data.map((_row, index) => ({
    h: plot.bottom - plot.top,
    index,
    w: bands.step,
    x: plot.left + index * bands.step,
    y: plot.top,
  }));

  return {
    hasData: true,
    hit: (x, y) => rectHit(hits, x, y),
    plotLeft: plot.left,
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

const normalizeAngle = (angle: number): number =>
  ((angle % fullTurn) + fullTurn) % fullTurn;

const arcPoints = (
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number
): readonly Point[] => {
  const steps = Math.max(2, Math.ceil(Math.abs(end - start) / (Math.PI / 16)));

  const points: Point[] = [];

  for (let step = 0; step <= steps; step += 1) {
    const angle = start + ((end - start) * step) / steps;

    points.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }

  return points;
};

const arcSlicePath = (
  cx: number,
  cy: number,
  radiusOuter: number,
  radiusInner: number,
  start: number,
  end: number,
  fill: string
): CanvasDrawItem => {
  const outer = arcPoints(cx, cy, radiusOuter, start, end);

  const commands: PathCommand[] = [];

  if (radiusInner <= 0) {
    commands.push(Canvas.PathCommand.MoveTo({ x: cx, y: cy }));

    for (const point of outer) {
      commands.push(Canvas.PathCommand.LineTo(point));
    }

    commands.push(Canvas.PathCommand.Close());

    return Canvas.Path({ commands, fill });
  }

  const [firstOuter] = outer;

  if (firstOuter === undefined) {
    return Canvas.Path({ commands, fill });
  }

  commands.push(Canvas.PathCommand.MoveTo(firstOuter));

  for (const point of outer.slice(1)) {
    commands.push(Canvas.PathCommand.LineTo(point));
  }

  const inner = arcPoints(cx, cy, radiusInner, start, end);

  const lastInner = inner.at(-1);

  if (lastInner !== undefined) {
    commands.push(Canvas.PathCommand.LineTo(lastInner));
  }

  for (let index = inner.length - 2; index >= 0; index -= 1) {
    const point = inner[index];

    if (point !== undefined) {
      commands.push(Canvas.PathCommand.LineTo(point));
    }
  }

  commands.push(Canvas.PathCommand.Close());

  return Canvas.Path({ commands, fill });
};

interface PolarSlice {
  readonly endOffset: number;
  readonly index: number;
  readonly startOffset: number;
}

const categoricalValues = (input: ChartLayoutInput): readonly number[] => {
  const key = input.series[0] ?? "";

  return input.data.map((row) => numericValue(row, key));
};

const layoutPie = (
  input: ChartLayoutInput,
  spec: Extract<ChartSpec, { _tag: "Pie" }>
): ChartLayout => {
  const cx = input.width / 2;

  const cy = input.height / 2;

  const radiusOuter = Math.max(1, Math.min(input.width, input.height) / 2 - 12);

  const ratio = Number.isFinite(spec.innerRadius)
    ? clamp(spec.innerRadius, 0, 0.9)
    : 0;

  const radiusInner = radiusOuter * ratio;

  const values = categoricalValues(input);

  const total = values.reduce((sum, value) => sum + value, 0);

  const marks: CanvasDrawItem[] = [];

  const slices: PolarSlice[] = [];

  let offset = 0;

  for (const [index, row] of input.data.entries()) {
    const value = values[index] ?? 0;

    const sweep = total > 0 ? (value / total) * fullTurn : 0;

    const start = startAngle + offset;

    const end = start + sweep;

    slices.push({ endOffset: offset + sweep, index, startOffset: offset });

    if (value > 0 && sweep > 0) {
      const category = String(row[input.categoryKey] ?? "");

      const dimmed =
        input.selectedIndex !== null && input.selectedIndex !== index;

      marks.push(
        arcSlicePath(
          cx,
          cy,
          radiusOuter,
          radiusInner,
          start,
          end,
          segmentFill(input.config, input.palette, category, dimmed)
        )
      );
    }

    offset += sweep;
  }

  return {
    hasData: true,
    hit: (x, y) => {
      const dx = x - cx;

      const dy = y - cy;

      const distance = Math.hypot(dx, dy);

      if (distance <= radiusInner || distance > radiusOuter) {
        return null;
      }

      const angleOffset = normalizeAngle(Math.atan2(dy, dx) - startAngle);

      for (const slice of slices) {
        if (angleOffset >= slice.startOffset && angleOffset < slice.endOffset) {
          return slice.index;
        }
      }

      return null;
    },
    plotLeft: Math.max(0, cx - radiusOuter),
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

const layoutRadial = (input: ChartLayoutInput): ChartLayout => {
  const cx = input.width / 2;

  const cy = input.height / 2;

  const radiusMax = Math.max(1, Math.min(input.width, input.height) / 2 - 12);

  const values = categoricalValues(input);

  const maxValue = Math.max(0, ...values);

  const count = Math.max(1, values.length);

  const ringBand = radiusMax / count;

  const marks: CanvasDrawItem[] = [];

  const ringList: {
    index: number;
    radiusInner: number;
    radiusOuter: number;
    sweep: number;
  }[] = [];

  for (const [index, row] of input.data.entries()) {
    const value = values[index] ?? 0;

    const radiusOuter = radiusMax - index * ringBand - 2;

    const radiusInner = radiusOuter - ringBand * 0.72;

    const sweep = maxValue > 0 ? (value / maxValue) * fullTurn : 0;

    ringList.push({ index, radiusInner, radiusOuter, sweep });

    if (value > 0 && sweep > 0 && radiusInner > 0) {
      const category = String(row[input.categoryKey] ?? "");

      const dimmed =
        input.selectedIndex !== null && input.selectedIndex !== index;

      marks.push(
        arcSlicePath(
          cx,
          cy,
          radiusOuter,
          radiusInner,
          startAngle,
          startAngle + sweep,
          segmentFill(input.config, input.palette, category, dimmed)
        )
      );
    }
  }

  return {
    hasData: true,
    hit: (x, y) => {
      const dx = x - cx;

      const dy = y - cy;

      const distance = Math.hypot(dx, dy);

      const angleOffset = normalizeAngle(Math.atan2(dy, dx) - startAngle);

      for (const ring of ringList) {
        if (
          distance >= ring.radiusInner &&
          distance <= ring.radiusOuter &&
          angleOffset <= ring.sweep
        ) {
          return ring.index;
        }
      }

      return null;
    },
    plotLeft: Math.max(0, cx - radiusMax),
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

const polarPoint = (
  cx: number,
  cy: number,
  radius: number,
  angle: number
): Point => ({
  x: cx + radius * Math.cos(angle),
  y: cy + radius * Math.sin(angle),
});

const radarLabelAlign = (cosine: number): "center" | "left" | "right" => {
  if (cosine > 0.35) {
    return "left";
  }

  if (cosine < -0.35) {
    return "right";
  }

  return "center";
};

const radarRadiusMax = (input: ChartLayoutInput, step: number): number => {
  const cx = input.width / 2;

  const cy = input.height / 2;

  let radiusMax = Math.max(1, Math.min(input.width, input.height) / 2 - 28);

  for (const [index, row] of input.data.entries()) {
    const angle = startAngle + index * step;

    const cosine = Math.cos(angle);

    const sine = Math.sin(angle);

    const textWidth = categoryLabelWidth(String(row[input.categoryKey] ?? ""));

    const align = radarLabelAlign(cosine);

    let leftExtent = textWidth / 2;

    let rightExtent = textWidth / 2;

    if (align === "left") {
      leftExtent = 0;
      rightExtent = textWidth;
    } else if (align === "right") {
      leftExtent = textWidth;
      rightExtent = 0;
    }

    if (cosine > 0.001) {
      radiusMax = Math.min(
        radiusMax,
        (input.width - radarLabelEdge - rightExtent - cx) / cosine -
          radarLabelGap
      );
    } else if (cosine < -0.001) {
      radiusMax = Math.min(
        radiusMax,
        (cx - leftExtent - radarLabelEdge) / -cosine - radarLabelGap
      );
    }

    if (sine > 0.001) {
      radiusMax = Math.min(
        radiusMax,
        (input.height - radarLabelEdge - radarLabelHalfHeight - cy) / sine -
          radarLabelGap
      );
    } else if (sine < -0.001) {
      radiusMax = Math.min(
        radiusMax,
        (cy - radarLabelHalfHeight - radarLabelEdge) / -sine - radarLabelGap
      );
    }
  }

  return Math.max(1, radiusMax);
};

const layoutRadar = (
  input: ChartLayoutInput,
  spec: Extract<ChartSpec, { _tag: "Radar" }>
): ChartLayout => {
  const cx = input.width / 2;

  const cy = input.height / 2;
  const count = input.data.length;

  const step = count > 0 ? fullTurn / count : fullTurn;
  const matrix = valueMatrix(input.data, input.series);

  let maxValue = 0;

  for (const values of matrix) {
    maxValue = Math.max(maxValue, ...values);
  }

  const radiusMax = radarRadiusMax(input, step);

  const marks: CanvasDrawItem[] = [];

  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    const commands: PathCommand[] = [];

    for (const [index] of input.data.entries()) {
      const point = polarPoint(
        cx,
        cy,
        radiusMax * fraction,
        startAngle + index * step
      );

      if (index === 0) {
        commands.push(Canvas.PathCommand.MoveTo(point));
      } else {
        commands.push(Canvas.PathCommand.LineTo(point));
      }
    }

    commands.push(Canvas.PathCommand.Close());

    marks.push(
      Canvas.Path({ commands, lineWidth: 1, stroke: input.palette.grid })
    );
  }

  for (const [index] of input.data.entries()) {
    const point = polarPoint(cx, cy, radiusMax, startAngle + index * step);

    marks.push(
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x: cx, y: cy }),
          Canvas.PathCommand.LineTo(point),
        ],
        lineWidth: 1,
        stroke: input.palette.grid,
      })
    );
  }

  for (const [seriesIndex, key] of input.series.entries()) {
    const color = seriesColor(input.config, input.palette, key);

    const points = input.data.map((row, index) => {
      const value = matrix[index]?.[seriesIndex] ?? 0;

      const radius = maxValue > 0 ? (value / maxValue) * radiusMax : 0;

      return polarPoint(cx, cy, radius, startAngle + index * step);
    });

    const commands: PathCommand[] = [];

    for (const [index, point] of points.entries()) {
      if (index === 0) {
        commands.push(Canvas.PathCommand.MoveTo(point));
      } else {
        commands.push(Canvas.PathCommand.LineTo(point));
      }
    }

    commands.push(Canvas.PathCommand.Close());

    marks.push(
      Canvas.Path({
        commands,
        fill: withAlpha(color, 0.22),
        lineJoin: "round",
        lineWidth: lineStrokeWidth,
        stroke: color,
      })
    );

    if (spec.dots) {
      for (const point of points) {
        marks.push(
          Canvas.Circle({ fill: color, radius: 3, x: point.x, y: point.y })
        );
      }
    }
  }

  if (
    input.selectedIndex !== null &&
    input.selectedIndex >= 0 &&
    input.selectedIndex < count
  ) {
    const point = polarPoint(
      cx,
      cy,
      radiusMax,
      startAngle + input.selectedIndex * step
    );

    marks.push(
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x: cx, y: cy }),
          Canvas.PathCommand.LineTo(point),
        ],
        lineWidth: 2,
        stroke: input.palette.axis,
      })
    );
  }

  for (const [index, row] of input.data.entries()) {
    const angle = startAngle + index * step;

    const point = polarPoint(cx, cy, radiusMax + radarLabelGap, angle);

    const cosine = Math.cos(angle);

    const align = radarLabelAlign(cosine);

    marks.push(
      Canvas.Text({
        align,
        baseline: "middle",
        content: String(row[input.categoryKey] ?? ""),
        fill: input.palette.axis,
        font: axisFont,
        x: point.x,
        y: point.y,
      })
    );
  }

  return {
    hasData: true,
    hit: (x, y) => {
      const dx = x - cx;

      const dy = y - cy;

      const distance = Math.hypot(dx, dy);

      if (distance <= 0 || distance > radiusMax || count === 0) {
        return null;
      }

      const offset = normalizeAngle(Math.atan2(dy, dx) - startAngle);

      return Math.round(offset / step) % count;
    },
    plotLeft: Math.max(0, cx - radiusMax - radarLabelGap),
    // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names -- upstream Canvas contract names this field shapes
    shapes: marks,
  };
};

type LayoutFunction = (input: ChartLayoutInput) => ChartLayout;

export const layouts: Record<ChartSpec["_tag"], LayoutFunction> = {
  Area: (input) => {
    const { spec } = input;

    return Predicate.isTagged("Area")(spec)
      ? layoutArea(input, spec)
      : emptyLayout();
  },
  Bar: (input) => {
    const { spec } = input;

    return Predicate.isTagged("Bar")(spec)
      ? layoutBar(input, spec)
      : emptyLayout();
  },
  Line: (input) => {
    const { spec } = input;

    return Predicate.isTagged("Line")(spec)
      ? layoutLine(input, spec)
      : emptyLayout();
  },
  Pie: (input) => {
    const { spec } = input;

    return Predicate.isTagged("Pie")(spec)
      ? layoutPie(input, spec)
      : emptyLayout();
  },
  Radar: (input) => {
    const { spec } = input;

    return Predicate.isTagged("Radar")(spec)
      ? layoutRadar(input, spec)
      : emptyLayout();
  },
  Radial: (input) => layoutRadial(input),
};

export const layoutChart = (input: ChartLayoutInput): ChartLayout => {
  if (!chartHasData(input)) {
    return emptyLayout();
  }

  return layouts[input.spec._tag](input);
};
