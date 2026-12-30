import { LinuxHost, LinuxPlatform } from "@effect/ui-nativescript-desktop";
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
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Router, RouterStack } from "effect/ui";

const apiBaseUrlConfig = Config.String("API_BASE_URL").pipe(
  Config.withDefault("http://127.0.0.1:3000"),
  Effect.orDie
);

const httpClientLayer = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* build() {
    const client = yield* HttpClient.HttpClient;
    const apiBaseUrl = yield* apiBaseUrlConfig;
    const apiOrigin = new URL(apiBaseUrl).origin;

    return HttpClient.mapRequest(client, (request) =>
      HttpClientRequest.setHeader(request, "origin", apiOrigin)
    );
  })
).pipe(Layer.provide(FetchHttpClient.layer));

const clientSupport = Layer.mergeAll(
  TokenStore.layerMemory,
  httpClientLayer,
  Layer.effect(ApiBaseUrl, apiBaseUrlConfig)
);

const apiClientLayer = ApiClient.layer.pipe(Layer.provideMerge(clientSupport));

const authClientLayer = AuthClient.layer.pipe(
  Layer.provideMerge(clientSupport)
);

const AppLayer = SharedDomainLayer.pipe(
  Layer.provideMerge(apiClientLayer),
  Layer.provideMerge(authClientLayer),
  Layer.provideMerge(LinuxPlatform.layer),
  Layer.provideMerge(Keyboard.layerTest()),
  Layer.provideMerge(Insets.layerTest),
  Layer.provideMerge(Viewport.layerNative),
  Layer.provideMerge(SidebarPreference.layer),
  Layer.provideMerge(RouterStack.layer({ routes: AppRoute }))
);

const darkArg = process.argv.includes("--dark");

const closeArg = Option.getOrUndefined(
  Arr.findFirst(process.argv, (a) => Str.startsWith(a, "--auto-close="))
);

const autoCloseMs =
  closeArg === undefined
    ? undefined
    : Number(Str.slice(closeArg, "--auto-close=".length));

await LinuxHost.run(App, Router.props(AppRoute), {
  appearance: darkArg ? "dark" : "light",
  autoCloseMs:
    autoCloseMs !== undefined && !Number.isNaN(autoCloseMs)
      ? autoCloseMs
      : undefined,
  height: 820,
  layer: AppLayer,
  title: APP_TITLE,
  width: 460,
});
