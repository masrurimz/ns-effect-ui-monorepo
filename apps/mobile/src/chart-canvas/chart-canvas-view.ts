import { CanvasView } from "@nativescript-community/ui-canvas";
import type { Canvas as NativeCanvas } from "@nativescript-community/ui-canvas";
import { Screen } from "@nativescript/core";
import type { EventData, TouchGestureEventData } from "@nativescript/core";

import { ChartCanvasContext } from "./chart-canvas-context.ts";

export type ChartPointerType =
  | "pointercancel"
  | "pointerdown"
  | "pointermove"
  | "pointerup";

export interface ChartPointerEvent {
  readonly altKey: boolean;
  readonly button: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly pointerId: number;
  readonly pointerType: string;
  readonly shiftKey: boolean;
}

export type ChartPointerListener = (event: ChartPointerEvent) => void;

interface PointerEntry {
  readonly listener: ChartPointerListener;
  readonly onAbort: () => void;
  readonly signal: AbortSignal | undefined;
  readonly type: ChartPointerType;
}

export interface ChartCanvasRect {
  readonly bottom: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

export interface ChartCanvasDocument {
  readonly defaultView: { readonly devicePixelRatio: number };
}

export interface ChartCanvasFacade {
  addEventListener: (
    type: ChartPointerType,
    listener: ChartPointerListener,
    options?: { readonly signal?: AbortSignal | undefined }
  ) => void;
  getBoundingClientRect: () => ChartCanvasRect;
  getContext: (type: "2d") => ChartCanvasContext;
  height: number;
  isConnected: boolean;
  ownerDocument: ChartCanvasDocument;
  releasePointerCapture: (pointerId: number) => void;
  removeEventListener: (
    type: ChartPointerType,
    listener: ChartPointerListener
  ) => void;
  setPointerCapture: (pointerId: number) => void;
  width: number;
}

const ignorePointerCapture = (_pointerId: number): void => undefined;

const pointerTypeForAction = (
  action: TouchGestureEventData["action"]
): ChartPointerType | undefined => {
  switch (action) {
    case "cancel": {
      return "pointercancel";
    }

    case "down": {
      return "pointerdown";
    }

    case "move": {
      return "pointermove";
    }

    case "up": {
      return "pointerup";
    }

    default: {
      return undefined;
    }
  }
};

export class ChartCanvasView extends CanvasView {
  readonly canvas: ChartCanvasFacade;

  private readonly context = new ChartCanvasContext(() => {
    this.invalidate();
  });
  private readonly pointerListeners = new Set<PointerEntry>();
  private readonly touchHandler = (event: EventData): void => {
    // SAFETY: this handler is registered only for NativeScript "touch" gestures, which carry TouchGestureEventData, and @nativescript/core exports that class as a type only so instanceof narrowing is not available.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unsafe-class-instance-assignment -- NativeScript types the generic event channel as EventData
    const touchEvent = event as TouchGestureEventData;
    const type = pointerTypeForAction(touchEvent.action);

    if (type === undefined) {
      return;
    }

    const pointerEvent: ChartPointerEvent = {
      altKey: false,
      button: 0,
      clientX: touchEvent.getX(),
      clientY: touchEvent.getY(),
      ctrlKey: false,
      metaKey: false,
      pointerId: 1,
      pointerType: "touch",
      shiftKey: false,
    };

    for (const entry of this.pointerListeners) {
      if (entry.type === type) {
        entry.listener(pointerEvent);
      }
    }
  };

  constructor() {
    super();
    const { context } = this;

    this.canvas = {
      addEventListener: (type, listener, options) => {
        this.addPointerListener(type, listener, options?.signal);
      },
      getBoundingClientRect: () => {
        const size = this.getActualSize();

        return {
          bottom: size.height,
          height: size.height,
          left: 0,
          right: size.width,
          top: 0,
          width: size.width,
          x: 0,
          y: 0,
        };
      },
      getContext: () => {
        context.reset();

        return context;
      },
      get height() {
        return context.backingHeight;
      },
      set height(value: number) {
        context.setBackingSize(context.backingWidth, value);
      },
      isConnected: true,
      ownerDocument: {
        defaultView: {
          devicePixelRatio: Screen.mainScreen.scale,
        },
      },
      releasePointerCapture: ignorePointerCapture,
      removeEventListener: (type, listener) => {
        this.removePointerListener(type, listener);
      },
      setPointerCapture: ignorePointerCapture,
      get width() {
        return context.backingWidth;
      },
      set width(value: number) {
        context.setBackingSize(value, context.backingHeight);
      },
    };
  }

  override onDraw(canvas: NativeCanvas): void {
    this.context.replayNative(canvas);
  }

  override onSizeChanged(
    width: number,
    height: number,
    oldWidth: number,
    oldHeight: number
  ): void {
    super.onSizeChanged(width, height, oldWidth, oldHeight);

    if (
      width > 0 &&
      height > 0 &&
      (width !== oldWidth || height !== oldHeight)
    ) {
      this.invalidate();
    }
  }

  private addPointerListener(
    type: ChartPointerType,
    listener: ChartPointerListener,
    signal: AbortSignal | undefined
  ): void {
    if (signal !== undefined && signal.aborted) {
      return;
    }

    // oxlint-disable-next-line eslint/prefer-const -- entry is assigned after onAbort closes over it
    let entry: PointerEntry;

    const onAbort = (): void => {
      this.removePointerEntry(entry);
    };

    entry = { listener, onAbort, signal, type };

    if (this.pointerListeners.size === 0) {
      this.on("touch", this.touchHandler);
    }

    this.pointerListeners.add(entry);
    signal?.addEventListener("abort", entry.onAbort, { once: true });
  }

  private removePointerEntry(entry: PointerEntry): void {
    if (!this.pointerListeners.delete(entry)) {
      return;
    }

    entry.signal?.removeEventListener("abort", entry.onAbort);

    if (this.pointerListeners.size === 0) {
      this.off("touch", this.touchHandler);
    }
  }

  private removePointerListener(
    type: ChartPointerType,
    listener: ChartPointerListener
  ): void {
    for (const entry of this.pointerListeners) {
      if (entry.type === type && entry.listener === listener) {
        this.removePointerEntry(entry);
      }
    }
  }
}
