import type {
  Align,
  Cap,
  Join,
  Matrix,
  RectF,
  Style,
} from "@nativescript-community/ui-canvas";
import type { Font } from "@nativescript/core";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Canvas } from "effect/ui/html";
import { describe, expect, it } from "vitest";

import { ChartCanvasRecorder } from "./chart-canvas-recorder.ts";
import type {
  NativeCanvasLike,
  NativeFactories,
  NativePaintLike,
  NativePathLike,
} from "./chart-canvas-recorder.ts";

interface FakeCall {
  readonly args: readonly unknown[];
  readonly method: string;
}

interface FakePaintState {
  alpha?: number;
  antiAlias?: boolean;
  color?: string;
  font?: Font;
  strokeCap?: Cap;
  strokeJoin?: Join;
  strokeWidth?: number;
  style?: Style;
  textAlign?: Align;
}

interface FakePaint extends NativePaintLike {
  readonly state: FakePaintState;
}

interface FakePath extends NativePathLike {
  readonly ops: readonly (readonly unknown[])[];
}

interface FakeCanvas {
  readonly calls: FakeCall[];
  readonly canvas: NativeCanvasLike;
}

// SAFETY: replay treats native tokens as opaque, so test tokens only need stable identity for assertions.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters, anti-slop/no-chained-type-assertions -- fake natives are opaque tokens in tests
const token = <T>(name: string): T => ({ name }) as unknown as T;

const createFakePaint = (): FakePaint => {
  const state: FakePaintState = {};

  return {
    getFontMetrics: () => ({ ascent: -10, descent: 2 }),
    setAlpha: (alpha) => {
      state.alpha = alpha;
    },
    setAntiAlias: (enabled) => {
      state.antiAlias = enabled;
    },
    setColor: (color) => {
      state.color = color;
    },
    setStrokeCap: (cap) => {
      state.strokeCap = cap;
    },
    setStrokeJoin: (join) => {
      state.strokeJoin = join;
    },
    setStrokeWidth: (width) => {
      state.strokeWidth = width;
    },
    setStyle: (style) => {
      state.style = style;
    },
    setTextAlign: (align) => {
      state.textAlign = align;
    },
    setTypeface: (font) => {
      state.font = font;
    },
    state,
  };
};

const createFakePath = (): FakePath => {
  const ops: unknown[][] = [];

  return {
    addArc: (rect, startAngle, sweepAngle) => {
      ops.push(["addArc", rect, startAngle, sweepAngle]);
    },
    close: () => {
      ops.push(["close"]);
    },
    cubicTo: (cp1x, cp1y, cp2x, cp2y, x, y) => {
      ops.push(["cubicTo", cp1x, cp1y, cp2x, cp2y, x, y]);
    },
    lineTo: (x, y) => {
      ops.push(["lineTo", x, y]);
    },
    moveTo: (x, y) => {
      ops.push(["moveTo", x, y]);
    },
    ops,
    quadTo: (cpx, cpy, x, y) => {
      ops.push(["quadTo", cpx, cpy, x, y]);
    },
  };
};

const createFakeCanvas = (width = 100, height = 50): FakeCanvas => {
  const calls: FakeCall[] = [];

  const canvas: NativeCanvasLike = {
    clipRect: (left, top, right, bottom) => {
      calls.push({ args: [left, top, right, bottom], method: "clipRect" });

      return true;
    },
    concat: (matrix) => {
      calls.push({ args: [matrix], method: "concat" });
    },
    drawPath: (path, paint) => {
      calls.push({ args: [path, paint], method: "drawPath" });
    },
    drawRect: (left, top, right, bottom, paint) => {
      calls.push({
        args: [left, top, right, bottom, paint],
        method: "drawRect",
      });
    },
    drawText: (text, x, y, paint) => {
      calls.push({ args: [text, x, y, paint], method: "drawText" });
    },
    getHeight: () => height,
    getWidth: () => width,
    restore: () => {
      calls.push({ args: [], method: "restore" });
    },
    rotate: (degrees) => {
      calls.push({ args: [degrees], method: "rotate" });
    },
    save: () => {
      calls.push({ args: [], method: "save" });

      return 1;
    },
    scale: (sx, sy) => {
      calls.push({ args: [sx, sy], method: "scale" });
    },
    translate: (dx, dy) => {
      calls.push({ args: [dx, dy], method: "translate" });
    },
  };

  return { calls, canvas };
};

const replayRecorder = (
  recorder: ChartCanvasRecorder,
  width = 100,
  height = 50
) => {
  const paints: FakePaint[] = [];
  const paths: FakePath[] = [];
  const fakeCanvas = createFakeCanvas(width, height);

  const factories: NativeFactories = {
    alignCenter: token<Align>("center"),
    alignLeft: token<Align>("left"),
    alignRight: token<Align>("right"),

    createFont: (font) => token<Font>(`font:${font}`),

    createMatrix: (values) =>
      token<Matrix>(
        `matrix:${Arr.join(
          Arr.map(values, (value) => `${value}`),
          ","
        )}`
      ),
    createPaint: () => {
      const paint = createFakePaint();

      paints.push(paint);

      return paint;
    },
    createPath: () => {
      const path = createFakePath();

      paths.push(path);

      return path;
    },
    createRectF: (left, top, right, bottom) =>
      token<RectF>(`rect:${left},${top},${right},${bottom}`),

    parseCap: (cap) => token<Cap>(`cap:${cap}`),
    parseJoin: (join) => token<Join>(`join:${join}`),
    styleFill: token<Style>("fill"),
    styleStroke: token<Style>("stroke"),
  };

  recorder.replay(fakeCanvas.canvas, factories);

  return { calls: fakeCanvas.calls, paints, paths };
};

const paintScene = (
  recorder: ChartCanvasRecorder,
  items: Parameters<typeof Canvas.paint>[1]["shapes"]
): void => {
  // SAFETY: ChartCanvasRecorder implements every member Canvas.paint calls on a 2D context.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions -- the recorder is the native 2D context surface
  const context = recorder as unknown as Canvas.Context2D;
  const sceneKey = "shapes" as const;

  Canvas.paint(context, { height: 50, [sceneKey]: items, width: 100 });
};

describe("ChartCanvasRecorder", () => {
  it("maps a density-scaled scene to the native canvas once", () => {
    const recorder = new ChartCanvasRecorder();
    recorder.setBackingSize(995, 630);
    recorder.setTransform(2.625, 0, 0, 2.625, 0, 0);
    recorder.fillRect(0, 0, 379, 240);

    const { calls } = replayRecorder(recorder, 379, 240);

    const clipIndex = Option.getOrElse(
      Arr.findFirstIndex(calls, (call) => call.method === "clipRect"),
      () => -1
    );

    const drawIndex = Option.getOrElse(
      Arr.findFirstIndex(calls, (call) => call.method === "drawRect"),
      () => -1
    );

    expect(calls[clipIndex]?.args).toEqual([0, 0, 379, 240]);
    expect(clipIndex).toBeGreaterThanOrEqual(0);
    expect(clipIndex).toBeLessThan(drawIndex);
    let scaleX = 2.625;
    let scaleY = 2.625;

    for (const call of calls) {
      if (call.method === "scale") {
        scaleX *= Number(call.args[0]);
        scaleY *= Number(call.args[1]);
      }

      if (call.method === "concat") {
        // SAFETY: the fake matrix factory encodes values in the token name.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- fake matrix token carries its values in name
        const matrixToken = call.args[0] as { readonly name: string };

        const values = Arr.map(
          Str.split(Str.slice(matrixToken.name, "matrix:".length), ","),
          Number
        );

        scaleX *= values[0] ?? 1;
        scaleY *= values[4] ?? 1;
      }
    }

    expect(379 * scaleX).toBeCloseTo(995, 0);
    expect(240 * scaleY).toBeCloseTo(630, 0);
  });

  it("records a rect scene as fill and stroke rects", () => {
    const recorder = new ChartCanvasRecorder();

    paintScene(recorder, [
      Canvas.Rect({
        fill: "#ff0000",
        height: 20,
        lineWidth: 2,
        stroke: "#00ff00",
        width: 30,
        x: 10,
        y: 5,
      }),
    ]);

    const result = replayRecorder(recorder);

    const rectCalls = Arr.filter(
      result.calls,
      (call) => call.method === "drawRect"
    );

    expect(rectCalls).toHaveLength(2);
    expect(rectCalls[0]?.args.slice(0, 4)).toEqual([10, 5, 40, 25]);
    expect(result.paints[0]?.state).toEqual(
      expect.objectContaining({
        alpha: 255,
        color: "#ff0000",
        style: { name: "fill" },
      })
    );
    expect(rectCalls[1]?.args.slice(0, 4)).toEqual([10, 5, 40, 25]);
    expect(result.paints[1]?.state).toEqual(
      expect.objectContaining({
        alpha: 255,
        color: "#00ff00",
        strokeCap: { name: "cap:butt" },
        strokeJoin: { name: "join:miter" },
        strokeWidth: 2,
        style: { name: "stroke" },
      })
    );
  });

  it("multiplies a translucent fill alpha by global alpha", () => {
    const recorder = new ChartCanvasRecorder();

    paintScene(recorder, [
      Canvas.Rect({
        fill: "rgba(0,144,255,0.35)",
        height: 20,
        width: 30,
        x: 10,
        y: 5,
      }),
    ]);

    const dimmed = replayRecorder(recorder);

    expect(dimmed.paints[0]?.state.alpha).toBe(89);

    const grouped = new ChartCanvasRecorder();

    paintScene(grouped, [
      Canvas.Group({
        opacity: 0.5,
        shapes: [
          Canvas.Rect({
            fill: "rgba(0,144,255,0.35)",
            height: 20,
            width: 30,
            x: 10,
            y: 5,
          }),
        ],
      }),
    ]);

    const dimmedGroup = replayRecorder(grouped);

    expect(dimmedGroup.paints[0]?.state.alpha).toBe(45);
  });

  it("reset clears the previous scene and notifies once", () => {
    let changes = 0;

    const recorder = new ChartCanvasRecorder(() => {
      changes += 1;
    });

    paintScene(recorder, [
      Canvas.Rect({
        fill: "#ff0000",
        height: 20,
        width: 30,
        x: 10,
        y: 5,
      }),
    ]);

    expect(changes).toBe(0);

    recorder.reset();

    expect(changes).toBe(1);

    paintScene(recorder, [
      Canvas.Rect({
        fill: "#00ff00",
        height: 10,
        width: 10,
        x: 1,
        y: 2,
      }),
    ]);

    const result = replayRecorder(recorder);

    const rectCalls = Arr.filter(
      result.calls,
      (call) => call.method === "drawRect"
    );

    expect(rectCalls).toHaveLength(1);
    expect(result.paints[0]?.state.color).toBe("#00ff00");
  });

  it("records a path scene as native path operations", () => {
    const recorder = new ChartCanvasRecorder();

    paintScene(recorder, [
      Canvas.Path({
        commands: [
          Canvas.PathCommand.MoveTo({ x: 1, y: 2 }),
          Canvas.PathCommand.LineTo({ x: 30, y: 2 }),
          Canvas.PathCommand.QuadTo({ cpx: 20, cpy: 20, x: 30, y: 30 }),
          Canvas.PathCommand.BezierTo({
            cp1x: 10,
            cp1y: 40,
            cp2x: 40,
            cp2y: 40,
            x: 50,
            y: 20,
          }),
          Canvas.PathCommand.Close(),
        ],
        fill: "#123456",
        lineCap: "round",
        lineJoin: "bevel",
        lineWidth: 3,
        stroke: "#abcdef",
      }),
    ]);

    const result = replayRecorder(recorder);

    const pathCalls = Arr.filter(
      result.calls,
      (call) => call.method === "drawPath"
    );

    expect(pathCalls).toHaveLength(2);
    expect(result.paths[0]?.ops).toEqual([
      ["moveTo", 1, 2],
      ["lineTo", 30, 2],
      ["quadTo", 20, 20, 30, 30],
      ["cubicTo", 10, 40, 40, 40, 50, 20],
      ["close"],
    ]);
    expect(result.paints[0]?.state).toEqual(
      expect.objectContaining({ color: "#123456", style: { name: "fill" } })
    );
    expect(result.paints[1]?.state).toEqual(
      expect.objectContaining({
        color: "#abcdef",
        strokeCap: { name: "cap:round" },
        strokeJoin: { name: "join:bevel" },
        strokeWidth: 3,
        style: { name: "stroke" },
      })
    );
  });

  it("records a text scene with font, alignment, and baseline adjustment", () => {
    const recorder = new ChartCanvasRecorder();

    paintScene(recorder, [
      Canvas.Text({
        align: "right",
        baseline: "middle",
        content: "12",
        fill: "#111111",
        font: "11px sans-serif",
        x: 36,
        y: 20,
      }),
    ]);

    const result = replayRecorder(recorder);

    const textCalls = Arr.filter(
      result.calls,
      (call) => call.method === "drawText"
    );

    expect(textCalls).toHaveLength(1);
    expect(textCalls[0]?.args.slice(0, 3)).toEqual(["12", 36, 24]);
    expect(result.paints[0]?.state).toEqual(
      expect.objectContaining({
        color: "#111111",
        font: { name: "font:11px sans-serif" },
        style: { name: "fill" },
        textAlign: { name: "right" },
      })
    );
  });
});
