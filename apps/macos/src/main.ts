import { MacosHost, MacosPlatform } from "@effect/ui-nativescript-desktop";
import {
  APP_TITLE,
  ApiBaseUrl,
  ApiClient,
  AuthClient,
  App,
  AppRoute,
  Keyboard,
  Insets,
  SharedDomainLayer,
  SidebarPreference,
  TokenStore,
  Viewport,
} from "@ns-effect-ui/shared";
import * as Arr from "effect/Array";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import { FetchHttpClient } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Router, RouterStack } from "effect/ui";

const clientSupport = Layer.mergeAll(
  TokenStore.layerMemory,
  FetchHttpClient.layer,
  Layer.effect(
    ApiBaseUrl,
    Config.String("API_BASE_URL").pipe(
      Config.withDefault("http://127.0.0.1:3000"),
      Effect.orDie
    )
  )
);

const apiClientLayer = ApiClient.layer.pipe(Layer.provideMerge(clientSupport));

const authClientLayer = AuthClient.layer.pipe(
  Layer.provideMerge(clientSupport)
);

const AppLayer = SharedDomainLayer.pipe(
  Layer.provideMerge(apiClientLayer),
  Layer.provideMerge(authClientLayer),
  Layer.provideMerge(MacosPlatform.layer),
  Layer.provideMerge(Keyboard.layerTest()),
  Layer.provideMerge(Insets.layerTest),
  Layer.provideMerge(Viewport.layerNative),
  Layer.provideMerge(SidebarPreference.layer),
  Layer.provideMerge(RouterStack.layer({ routes: AppRoute }))
);

const captureArg = Option.getOrUndefined(
  Arr.findFirst(process.argv, (a) => Str.startsWith(a, "--capture="))
);

const capturePath =
  captureArg === undefined
    ? undefined
    : Str.slice(captureArg, "--capture=".length);

const darkArg = process.argv.includes("--dark");

await MacosHost.run(App, Router.props(AppRoute), {
  appearance: darkArg ? "dark" : "light",
  height: 820,
  layer: AppLayer,
  onReady:
    capturePath === undefined
      ? undefined
      : (context) => {
          void Effect.runPromise(
            Effect.sleep("900 millis").pipe(
              Effect.andThen(
                Effect.sync(() => {
                  context.capture(capturePath);
                  context.exit();
                })
              )
            )
          );
        },
  title: APP_TITLE,
  width: 460,
});
