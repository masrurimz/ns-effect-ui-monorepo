import { arrayToNativeArray } from "@nativescript-community/arraybuffers";
import {
  Align,
  Cap,
  Join,
  Matrix,
  Paint,
  Path,
  RectF,
  Style,
} from "@nativescript-community/ui-canvas";
import type { Canvas as NativeCanvas } from "@nativescript-community/ui-canvas";
import { Font } from "@nativescript/core";

import { ChartCanvasRecorder } from "./chart-canvas-recorder.ts";
import type {
  NativeCanvasLike,
  NativeFactories,
} from "./chart-canvas-recorder.ts";

interface CapStatics {
  readonly BUT?: Cap;
  readonly BUTT?: Cap;
}

// SAFETY: ui-canvas declares Android Cap names for both platforms, while iOS names the butt value BUT.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the iOS Cap enum has no BUTT member in the shared declarations
const capStatics = Cap as CapStatics;

// SAFETY: ui-canvas bridges the Java Paint.Cap enum, whose constants are created by the Java enum constructor on the native side and typed as the Java base class here.
// oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above
const buttCap = capStatics.BUTT ?? capStatics.BUT ?? Cap.BUTT;

const createNativeFont = (font: string): Font => {
  const sizeMatch = /(?<size>\d+(?:\.\d+)?)px/u.exec(font);
  const sizeText = sizeMatch?.groups?.size;
  const size = sizeText === undefined ? 10 : Number(sizeText);
  const familyMatch = /px\s+(?<family>[^,]+)/u.exec(font);

  const family =
    familyMatch?.groups?.family?.trim().replaceAll('"', "") ?? "sans-serif";

  let nativeFont = new Font(family === "" ? "sans-serif" : family, size);

  if (/\bbold\b/u.test(font) || /\b[1-9]00\b/u.test(font)) {
    nativeFont = nativeFont.withFontWeight("bold");
  }

  if (/\bitalic\b/u.test(font)) {
    nativeFont = nativeFont.withFontStyle("italic");
  }

  return nativeFont;
};

// SAFETY: Align, Cap, Join and Style below are bridged Java Paint enums. Their statics are native enum constants created by the Java enum constructor and typed as the Java base class, and arrayToNativeArray returns the native Java array Matrix.setValues expects.
const nativeFactories: NativeFactories = {
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
  alignCenter: Align.CENTER,
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
  alignLeft: Align.LEFT,
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
  alignRight: Align.RIGHT,
  createFont: (font) => createNativeFont(font),
  createMatrix: (values) => {
    const matrix = new Matrix();

    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- arrayToNativeArray returns the native Java array, see SAFETY above nativeFactories
    matrix.setValues(arrayToNativeArray([...values], false, false));

    return matrix;
  },
  createPaint: () => new Paint(),
  createPath: () => new Path(),
  createRectF: (left, top, right, bottom) =>
    new RectF(left, top, right, bottom),
  parseCap: (cap) => {
    if (cap === "round") {
      // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
      return Cap.ROUND;
    }

    if (cap === "square") {
      // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
      return Cap.SQUARE;
    }

    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
    return buttCap;
  },
  parseJoin: (join) => {
    if (join === "bevel") {
      // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
      return Join.BEVEL;
    }

    if (join === "round") {
      // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
      return Join.ROUND;
    }

    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
    return Join.MITER;
  },
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
  styleFill: Style.FILL,
  // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- bridged Java enum constant, see SAFETY above nativeFactories
  styleStroke: Style.STROKE,
};

export class ChartCanvasContext extends ChartCanvasRecorder {
  replayNative(canvas: NativeCanvas): void {
    // SAFETY: ui-canvas Canvas implements the recorder canvas subset through its Paint and Path classes.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, anti-slop/no-chained-type-assertions -- replay treats native objects through a structural subset
    super.replay(canvas as unknown as NativeCanvasLike, nativeFactories);
  }
}
