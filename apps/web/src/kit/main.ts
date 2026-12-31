import "../main.css";
import { Haptics } from "@effect/ui-nativescript/Platform";
import {
  Insets,
  keyboardLayerWeb,
  Preferences,
  TriggerHaptic,
  Viewport,
} from "@ns-effect-ui/shared";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { BrowserHost } from "effect/ui/html";

import { Gallery } from "./gallery.ts";

const hapticsLayer = TriggerHaptic.layer.pipe(
  Layer.provideMerge(Layer.merge(Haptics.layerWeb, Preferences.layerMemory))
);

const KitLayer = Layer.mergeAll(
  Viewport.layerWeb,
  keyboardLayerWeb,
  Insets.layerWeb,
  Preferences.layerMemory,
  hapticsLayer
);

const appElement = document.querySelector("#app");

const Main =
  appElement === null
    ? Effect.die(new Error("Missing #app element"))
    : BrowserHost.mount(Gallery, {}, appElement).pipe(
        Layer.provide(KitLayer),
        Layer.launch
      );

Effect.runFork(Main);
