import { layerWeb } from "@effect/ui-nativescript/Platform";
import {
  App,
  AppFeaturesLayer,
  AppRoute,
  Insets,
  keyboardLayerWeb,
  Preferences,
  Viewport,
} from "@ns-effect-ui/shared";
import { sampleAppLayer } from "@ns-effect-ui/shared/sample";
import type { SampleScene } from "@ns-effect-ui/shared/sample";
import * as Layer from "effect/Layer";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

/**
 * The real app on sample data. The router reads the address, so the frame takes the address of the
 * page it shows before the app starts.
 */
export const mountSampleApp = (
  element: Element,
  options: {
    readonly path: string;
    readonly scene: SampleScene;
    readonly signedIn: boolean;
  }
) => {
  globalThis.history.replaceState(null, "", options.path);

  return BrowserHost.mount(App, Router.props(AppRoute), element).pipe(
    Layer.provide(
      AppFeaturesLayer.pipe(
        Layer.provideMerge(sampleAppLayer(options)),
        Layer.provideMerge(layerWeb),
        Layer.provideMerge(keyboardLayerWeb),
        Layer.provideMerge(Insets.layerWeb),
        Layer.provideMerge(Viewport.layerWeb),
        Layer.provideMerge(Preferences.layerMemory),
        Layer.provideMerge(BrowserRouter.layer({ routes: AppRoute }))
      )
    )
  );
};
