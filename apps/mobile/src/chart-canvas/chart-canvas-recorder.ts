import type {
  Align,
  Cap,
  Join,
  Matrix,
  RectF,
  Style,
} from "@nativescript-community/ui-canvas";
import type { Font } from "@nativescript/core";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Str from "effect/String";

export type CanvasLineCap = "butt" | "round" | "square";

export type CanvasLineJoin = "bevel" | "miter" | "round";

export type CanvasTextAlign = "center" | "end" | "left" | "right" | "start";

export type CanvasTextBaseline =
  | "alphabetic"
  | "bottom"
  | "central"
  | "hanging"
  | "ideographic"
  | "middle"
  | "top";

type MatrixValues = [number, number, number, number, number, number];

interface PaintState {
  fillStyle: string;
  font: string;
  globalAlpha: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  lineWidth: number;
  strokeStyle: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
}

type Command =
  | {
      readonly endAngle: number;
      readonly radius: number;
      readonly startAngle: number;
      readonly type: "arc";
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: "beginPath" }
  | { readonly type: "close" }
  | {
      readonly cp1x: number;
      readonly cp1y: number;
      readonly cp2x: number;
      readonly cp2y: number;
      readonly type: "cubicTo";
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: "fill"; readonly state: PaintState }
  | {
      readonly height: number;
      readonly state: PaintState;
      readonly type: "fillRect";
      readonly width: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly state: PaintState;
      readonly text: string;
      readonly type: "fillText";
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: "lineTo"; readonly x: number; readonly y: number }
  | { readonly type: "moveTo"; readonly x: number; readonly y: number }
  | {
      readonly cpx: number;
      readonly cpy: number;
      readonly type: "quadTo";
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: "restore" }
  | { readonly angle: number; readonly type: "rotate" }
  | { readonly type: "save" }
  | { readonly type: "scale"; readonly x: number; readonly y: number }
  | { readonly transform: MatrixValues; readonly type: "setTransform" }
  | { readonly type: "stroke"; readonly state: PaintState }
  | {
      readonly height: number;
      readonly state: PaintState;
      readonly type: "strokeRect";
      readonly width: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly state: PaintState;
      readonly text: string;
      readonly type: "strokeText";
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: "translate"; readonly x: number; readonly y: number };

export interface FontMetricsLike {
  readonly ascent: number;
  readonly descent: number;
}

export interface NativePaintLike {
  getFontMetrics: () => FontMetricsLike;
  setAlpha: (alpha: number) => void;
  setAntiAlias: (enabled: boolean) => void;
  setColor: (color: string) => void;
  setStrokeCap: (cap: Cap) => void;
  setStrokeJoin: (join: Join) => void;
  setStrokeWidth: (width: number) => void;
  setStyle: (style: Style) => void;
  setTextAlign: (align: Align) => void;
  setTypeface: (font: Font) => void;
}

export interface NativePathLike {
  addArc: (rect: RectF, startAngle: number, sweepAngle: number) => void;
  close: () => void;
  cubicTo: (
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ) => void;
  lineTo: (x: number, y: number) => void;
  moveTo: (x: number, y: number) => void;
  quadTo: (cpx: number, cpy: number, x: number, y: number) => void;
}

export interface NativeCanvasLike {
  clipRect: (
    left: number,
    top: number,
    right: number,
    bottom: number
  ) => boolean;
  concat: (matrix: Matrix) => void;
  drawPath: (path: NativePathLike, paint: NativePaintLike) => void;
  drawRect: (
    left: number,
    top: number,
    right: number,
    bottom: number,
    paint: NativePaintLike
  ) => void;
  drawText: (
    text: string,
    x: number,
    y: number,
    paint: NativePaintLike
  ) => void;
  getHeight: () => number;
  getWidth: () => number;
  restore: () => void;
  rotate: (degrees: number) => void;
  save: () => number;
  scale: (sx: number, sy: number) => void;
  translate: (dx: number, dy: number) => void;
}

export interface NativeFactories {
  alignCenter: Align;
  alignLeft: Align;
  alignRight: Align;
  createFont: (font: string) => Font;
  createMatrix: (values: readonly number[]) => Matrix;
  createPaint: () => NativePaintLike;
  createPath: () => NativePathLike;
  createRectF: (
    left: number,
    top: number,
    right: number,
    bottom: number
  ) => RectF;
  parseCap: (cap: CanvasLineCap) => Cap;
  parseJoin: (join: CanvasLineJoin) => Join;
  styleFill: Style;
  styleStroke: Style;
}

const identity = (): MatrixValues => [1, 0, 0, 1, 0, 0];

const multiply = (left: MatrixValues, right: MatrixValues): MatrixValues => [
  left[0] * right[0] + left[2] * right[1],
  left[1] * right[0] + left[3] * right[1],
  left[0] * right[2] + left[2] * right[3],
  left[1] * right[2] + left[3] * right[3],
  left[0] * right[4] + left[2] * right[5] + left[4],
  left[1] * right[4] + left[3] * right[5] + left[5],
];

const invert = (matrix: MatrixValues): MatrixValues | undefined => {
  const determinant = matrix[0] * matrix[3] - matrix[1] * matrix[2];

  if (determinant === 0) {
    return undefined;
  }

  return [
    matrix[3] / determinant,
    -matrix[1] / determinant,
    -matrix[2] / determinant,
    matrix[0] / determinant,
    (matrix[2] * matrix[5] - matrix[3] * matrix[4]) / determinant,
    (matrix[1] * matrix[4] - matrix[0] * matrix[5]) / determinant,
  ];
};

const isIdentity = (matrix: MatrixValues): boolean =>
  matrix[0] === 1 &&
  matrix[1] === 0 &&
  matrix[2] === 0 &&
  matrix[3] === 1 &&
  matrix[4] === 0 &&
  matrix[5] === 0;

const cloneState = (state: PaintState): PaintState => ({
  fillStyle: state.fillStyle,
  font: state.font,
  globalAlpha: state.globalAlpha,
  lineCap: state.lineCap,
  lineJoin: state.lineJoin,
  lineWidth: state.lineWidth,
  strokeStyle: state.strokeStyle,
  textAlign: state.textAlign,
  textBaseline: state.textBaseline,
});

const defaultState = (): PaintState => ({
  fillStyle: "#000000",
  font: "10px sans-serif",
  globalAlpha: 1,
  lineCap: "butt",
  lineJoin: "miter",
  lineWidth: 1,
  strokeStyle: "#000000",
  textAlign: "start",
  textBaseline: "alphabetic",
});

const parseAlphaValue = (value: string): number => {
  const trimmed = Str.replace(Str.trim(value), /\)$/u, "");

  const parsed = Str.endsWith(trimmed, "%")
    ? Number(Str.slice(trimmed, 0, -1)) / 100
    : Number(trimmed);

  return Number.isFinite(parsed)
    ? Num.clamp(parsed, { maximum: 1, minimum: 0 })
    : 1;
};

const colorAlpha = (style: string): number => {
  if (style === "transparent") {
    return 0;
  }

  if (Str.startsWith(style, "#")) {
    const hex = Str.slice(style, 1);

    if (hex.length === 4) {
      const alpha = Number.parseInt(
        Option.getOrElse(Str.charAt(hex, 3), () => ""),
        16
      );

      return Number.isFinite(alpha) ? (alpha * 17) / 255 : 1;
    }

    if (hex.length === 8) {
      const alpha = Number.parseInt(Str.slice(hex, 6, 8), 16);

      return Number.isFinite(alpha) ? alpha / 255 : 1;
    }

    return 1;
  }

  const slashIndex = Option.getOrUndefined(Str.lastIndexOf(style, "/"));

  if (slashIndex !== undefined) {
    return parseAlphaValue(Str.slice(style, slashIndex + 1));
  }

  const commaIndex = Option.getOrUndefined(Str.lastIndexOf(style, ","));

  return commaIndex === undefined
    ? 1
    : parseAlphaValue(Str.slice(style, commaIndex + 1));
};

const toMatrixArray = (matrix: MatrixValues): readonly number[] => [
  matrix[0],
  matrix[2],
  matrix[4],
  matrix[1],
  matrix[3],
  matrix[5],
  0,
  0,
  1,
];

const nativeAlign = (
  align: CanvasTextAlign,
  factories: NativeFactories
): Align => {
  if (align === "center") {
    return factories.alignCenter;
  }

  if (align === "end" || align === "right") {
    return factories.alignRight;
  }

  return factories.alignLeft;
};

const baselineOffset = (
  paint: NativePaintLike,
  baseline: CanvasTextBaseline
): number => {
  if (baseline === "alphabetic" || baseline === "ideographic") {
    return 0;
  }

  const metrics = paint.getFontMetrics();

  if (baseline === "bottom") {
    return -metrics.descent;
  }

  if (baseline === "central" || baseline === "middle") {
    return -(metrics.ascent + metrics.descent) / 2;
  }

  if (baseline === "hanging") {
    return -metrics.ascent * 0.8;
  }

  return -metrics.ascent;
};

const createNativePaint = (
  state: PaintState,
  factories: NativeFactories,
  stroke: boolean,
  text = false
): NativePaintLike => {
  const paint = factories.createPaint();

  paint.setAntiAlias(true);
  paint.setStyle(stroke ? factories.styleStroke : factories.styleFill);

  const style = stroke ? state.strokeStyle : state.fillStyle;

  paint.setColor(style);
  paint.setAlpha(
    Math.round(
      colorAlpha(style) *
        Num.clamp(state.globalAlpha, { maximum: 1, minimum: 0 }) *
        255
    )
  );
  paint.setStrokeWidth(state.lineWidth);
  paint.setStrokeCap(factories.parseCap(state.lineCap));
  paint.setStrokeJoin(factories.parseJoin(state.lineJoin));

  if (text) {
    paint.setTypeface(factories.createFont(state.font));
    paint.setTextAlign(nativeAlign(state.textAlign, factories));
  }

  return paint;
};

export class ChartCanvasRecorder {
  backingHeight = 0;
  backingWidth = 0;

  private readonly commands: Command[] = [];
  private readonly onChange: (() => void) | undefined;
  private state: PaintState = defaultState();
  private readonly stateStack: PaintState[] = [];

  constructor(onChange?: () => void) {
    this.onChange = onChange;
  }

  reset(): void {
    this.commands.length = 0;
    this.stateStack.length = 0;
    this.state = defaultState();
    this.onChange?.();
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set fillStyle(value: string) {
    this.state.fillStyle = value;
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set strokeStyle(value: string) {
    this.state.strokeStyle = value;
  }

  get globalAlpha(): number {
    return this.state.globalAlpha;
  }

  set globalAlpha(value: number) {
    this.state.globalAlpha = Num.clamp(value, { maximum: 1, minimum: 0 });
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set lineWidth(value: number) {
    if (Number.isFinite(value) && value >= 0) {
      this.state.lineWidth = value;
    }
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set lineCap(value: CanvasLineCap) {
    this.state.lineCap = value;
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set lineJoin(value: CanvasLineJoin) {
    this.state.lineJoin = value;
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set font(value: string) {
    this.state.font = value;
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set textAlign(value: CanvasTextAlign) {
    this.state.textAlign = value;
  }

  // oxlint-disable-next-line eslint/accessor-pairs -- Canvas.paint assigns this property and never reads it back
  set textBaseline(value: CanvasTextBaseline) {
    this.state.textBaseline = value;
  }

  save(): void {
    this.stateStack.push(cloneState(this.state));
    this.commands.push({ type: "save" });
  }

  restore(): void {
    const previous = this.stateStack.pop();

    if (previous !== undefined) {
      this.state = previous;
    }

    this.commands.push({ type: "restore" });
  }

  setTransform(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number
  ): void {
    const transform: MatrixValues = [a, b, c, d, e, f];

    this.commands.push({ transform, type: "setTransform" });
  }

  translate(x: number, y: number): void {
    this.commands.push({ type: "translate", x, y });
  }

  rotate(angle: number): void {
    this.commands.push({ angle, type: "rotate" });
  }

  scale(x: number, y: number): void {
    this.commands.push({ type: "scale", x, y });
  }

  // oxlint-disable-next-line eslint/no-empty-function, eslint/class-methods-use-this -- each draw already receives a fresh native canvas
  clearRect(): void {}

  fillRect(x: number, y: number, width: number, height: number): void {
    this.commands.push({
      height,
      state: cloneState(this.state),
      type: "fillRect",
      width,
      x,
      y,
    });
  }

  strokeRect(x: number, y: number, width: number, height: number): void {
    this.commands.push({
      height,
      state: cloneState(this.state),
      type: "strokeRect",
      width,
      x,
      y,
    });
  }

  beginPath(): void {
    this.commands.push({ type: "beginPath" });
  }

  moveTo(x: number, y: number): void {
    this.commands.push({ type: "moveTo", x, y });
  }

  lineTo(x: number, y: number): void {
    this.commands.push({ type: "lineTo", x, y });
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {
    this.commands.push({ cpx, cpy, type: "quadTo", x, y });
  }

  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ): void {
    this.commands.push({ cp1x, cp1y, cp2x, cp2y, type: "cubicTo", x, y });
  }

  closePath(): void {
    this.commands.push({ type: "close" });
  }

  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number
  ): void {
    this.commands.push({
      endAngle,
      radius,
      startAngle,
      type: "arc",
      x,
      y,
    });
  }

  fill(): void {
    this.commands.push({ state: cloneState(this.state), type: "fill" });
  }

  stroke(): void {
    this.commands.push({ state: cloneState(this.state), type: "stroke" });
  }

  fillText(text: string, x: number, y: number): void {
    this.commands.push({
      state: cloneState(this.state),
      text,
      type: "fillText",
      x,
      y,
    });
  }

  strokeText(text: string, x: number, y: number): void {
    this.commands.push({
      state: cloneState(this.state),
      text,
      type: "strokeText",
      x,
      y,
    });
  }

  setBackingSize(width: number, height: number): void {
    this.backingWidth = width;
    this.backingHeight = height;
  }

  // oxlint-disable-next-line eslint/complexity -- one dispatch pass over the closed command union
  replay(canvas: NativeCanvasLike, factories: NativeFactories): void {
    const targetWidth = canvas.getWidth();
    const targetHeight = canvas.getHeight();

    const scaleX =
      this.backingWidth > 0 && targetWidth > 0
        ? targetWidth / this.backingWidth
        : 1;

    const scaleY =
      this.backingHeight > 0 && targetHeight > 0
        ? targetHeight / this.backingHeight
        : 1;

    let current = identity();
    let path: NativePathLike | undefined;

    const transformStack: MatrixValues[] = [];

    const currentPath = (): NativePathLike => {
      path ??= factories.createPath();

      return path;
    };

    canvas.save();

    try {
      if (targetWidth > 0 && targetHeight > 0) {
        canvas.clipRect(0, 0, targetWidth, targetHeight);
      }

      if (scaleX !== 1 || scaleY !== 1) {
        canvas.scale(scaleX, scaleY);
      }

      for (const command of this.commands) {
        // oxlint-disable-next-line eslint/default-case -- the switch covers every command type
        switch (command.type) {
          case "arc": {
            const rect = factories.createRectF(
              command.x - command.radius,
              command.y - command.radius,
              command.x + command.radius,
              command.y + command.radius
            );

            const start = (command.startAngle * 180) / Math.PI;

            const sweep =
              ((command.endAngle - command.startAngle) * 180) / Math.PI;

            currentPath().addArc(rect, start, sweep);
            break;
          }

          case "beginPath": {
            path = factories.createPath();
            break;
          }

          case "close": {
            currentPath().close();
            break;
          }

          case "cubicTo": {
            currentPath().cubicTo(
              command.cp1x,
              command.cp1y,
              command.cp2x,
              command.cp2y,
              command.x,
              command.y
            );
            break;
          }

          case "fill": {
            canvas.drawPath(
              currentPath(),
              createNativePaint(command.state, factories, false)
            );
            break;
          }

          case "fillRect": {
            canvas.drawRect(
              command.x,
              command.y,
              command.x + command.width,
              command.y + command.height,
              createNativePaint(command.state, factories, false)
            );
            break;
          }

          case "fillText": {
            const paint = createNativePaint(
              command.state,
              factories,
              false,
              true
            );

            canvas.drawText(
              command.text,
              command.x,
              command.y + baselineOffset(paint, command.state.textBaseline),
              paint
            );
            break;
          }

          case "lineTo": {
            currentPath().lineTo(command.x, command.y);
            break;
          }

          case "moveTo": {
            currentPath().moveTo(command.x, command.y);
            break;
          }

          case "quadTo": {
            currentPath().quadTo(
              command.cpx,
              command.cpy,
              command.x,
              command.y
            );
            break;
          }

          case "restore": {
            canvas.restore();
            current = transformStack.pop() ?? identity();
            break;
          }

          case "rotate": {
            canvas.rotate((command.angle * 180) / Math.PI);
            const cos = Math.cos(command.angle);
            const sin = Math.sin(command.angle);

            current = multiply(current, [cos, sin, -sin, cos, 0, 0]);
            break;
          }

          case "save": {
            canvas.save();
            transformStack.push(current);
            break;
          }

          case "scale": {
            canvas.scale(command.x, command.y);
            current = multiply(current, [command.x, 0, 0, command.y, 0, 0]);
            break;
          }

          case "setTransform": {
            const inverse = invert(current);

            const delta =
              inverse === undefined
                ? command.transform
                : multiply(inverse, command.transform);

            if (!isIdentity(delta)) {
              // oxlint-disable-next-line unicorn/prefer-spread -- canvas.concat is the native matrix concat API, not Array concat
              canvas.concat(factories.createMatrix(toMatrixArray(delta)));
            }

            current = command.transform;
            break;
          }

          case "stroke": {
            canvas.drawPath(
              currentPath(),
              createNativePaint(command.state, factories, true)
            );
            break;
          }

          case "strokeRect": {
            canvas.drawRect(
              command.x,
              command.y,
              command.x + command.width,
              command.y + command.height,
              createNativePaint(command.state, factories, true)
            );
            break;
          }

          case "strokeText": {
            const paint = createNativePaint(
              command.state,
              factories,
              true,
              true
            );

            canvas.drawText(
              command.text,
              command.x,
              command.y + baselineOffset(paint, command.state.textBaseline),
              paint
            );
            break;
          }

          case "translate": {
            canvas.translate(command.x, command.y);
            current = multiply(current, [1, 0, 0, 1, command.x, command.y]);
            break;
          }
        }
      }
    } finally {
      canvas.restore();
    }
  }
}
