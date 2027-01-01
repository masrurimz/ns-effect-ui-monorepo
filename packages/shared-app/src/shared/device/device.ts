import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
import { HtmlSubscription } from "effect/ui/html";

import { watchInsets } from "./insets.ts";
import { hiddenKeyboardState, watchKeyboard } from "./keyboard.ts";
import { nativeViewportState, watchViewport } from "./viewport.ts";

export const DeviceModelSchema = Schema.Struct({
  insetBottom: Schema.Finite,
  insetTop: Schema.Finite,
  keyboardHeight: Schema.Finite,
  keyboardVisible: Schema.Boolean,
  locale: Schema.String,
  reducedMotion: Schema.Boolean,
  timeZone: Schema.String,
  tracksScroll: Schema.Boolean,
  viewportCoarse: Schema.Boolean,
  viewportHeight: Schema.Finite,
  viewportNative: Schema.Boolean,
  viewportWidth: Schema.Finite,
});

export type DeviceModel = typeof DeviceModelSchema.Type;

export const isPhoneDevice = (
  device: Pick<DeviceModel, "viewportNative" | "viewportWidth">
): boolean => device.viewportNative || device.viewportWidth < 600;

export const DeviceMessageSchema = UiSchema.TaggedEnum({
  InsetsChanged: { bottom: Schema.Finite, top: Schema.Finite },
  KeyboardChanged: { height: Schema.Finite, visible: Schema.Boolean },
  ReducedMotionChanged: { reduced: Schema.Boolean },
  ViewportChanged: {
    height: Schema.Finite,
    isNative: Schema.Boolean,
    pointerCoarse: Schema.Boolean,
    tracksScroll: Schema.Boolean,
    width: Schema.Finite,
  },
});

export const Device = Component.define({
  message: DeviceMessageSchema,
  model: DeviceModelSchema,
  name: "Device",
  shares: {
    receives: [
      "InsetsChanged",
      "KeyboardChanged",
      "ReducedMotionChanged",
      "ViewportChanged",
    ],
    value: ({ model }) => model,
  },
}).make({
  init: () => {
    const { locale, timeZone } = new Intl.DateTimeFormat().resolvedOptions();

    return {
      insetBottom: 0,
      insetTop: 0,
      keyboardHeight: hiddenKeyboardState.height,
      keyboardVisible: hiddenKeyboardState.visible,
      locale,
      reducedMotion: false,
      timeZone,
      tracksScroll: nativeViewportState.tracksScroll,
      viewportCoarse: nativeViewportState.pointerCoarse,
      viewportHeight: nativeViewportState.height,
      viewportNative: nativeViewportState.isNative,
      viewportWidth: nativeViewportState.width,
    };
  },
  subscriptions: () => [
    watchInsets((state) =>
      DeviceMessageSchema.InsetsChanged({
        bottom: state.bottom,
        top: state.top,
      })
    ),
    watchViewport((state) =>
      DeviceMessageSchema.ViewportChanged({
        height: state.height,
        isNative: state.isNative,
        pointerCoarse: state.pointerCoarse,
        tracksScroll: state.tracksScroll,
        width: state.width,
      })
    ),
    watchKeyboard((state) =>
      DeviceMessageSchema.KeyboardChanged({
        height: state.height,
        visible: state.visible,
      })
    ),
    HtmlSubscription.onMediaQuery(
      "(prefers-reduced-motion: reduce)",
      (reduced) => DeviceMessageSchema.ReducedMotionChanged({ reduced })
    ),
  ],
  update: {
    InsetsChanged: ($, { bottom, top }) =>
      $.evolve({ insetBottom: bottom, insetTop: top }),
    KeyboardChanged: ($, { height, visible }) =>
      $.evolve({ keyboardHeight: height, keyboardVisible: visible }),
    ReducedMotionChanged: ($, { reduced }) =>
      $.evolve({ reducedMotion: reduced }),
    ViewportChanged: (
      $,
      { height, isNative, pointerCoarse, tracksScroll, width }
    ) =>
      $.evolve({
        tracksScroll,
        viewportCoarse: pointerCoarse,
        viewportHeight: height,
        viewportNative: isNative,
        viewportWidth: width,
      }),
  },
});
