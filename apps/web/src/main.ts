import "./main.css";
import { layerWeb } from "@effect/ui-nativescript/Platform";
import {
  ApiBaseUrl,
  ApiClient,
  AuthClient,
  Insets,
  keyboardLayerWeb,
  decodeStoredToken,
  App,
  AppRoute,
  SharedDomainLayer,
  SidebarPreference,
  TokenStore,
  Viewport,
} from "@ns-effect-ui/shared";
import * as Effect from "effect/Effect";
import { FetchHttpClient } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

const tokenStoreLayer = Layer.sync(TokenStore, () =>
  TokenStore.of({
    get: Effect.sync(() =>
      decodeStoredToken(globalThis.localStorage.getItem("app-token"))
    ),
    getTenant: Effect.sync(() =>
      decodeStoredToken(globalThis.localStorage.getItem("app-tenant"))
    ),
    set: (token) =>
      Effect.sync(() => {
        if (Option.isSome(token)) {
          globalThis.localStorage.setItem(
            "app-token",
            Redacted.value(token.value)
          );
        } else {
          globalThis.localStorage.removeItem("app-token");
        }
      }),
    setTenant: (tenant) =>
      Effect.sync(() => {
        if (Option.isSome(tenant)) {
          globalThis.localStorage.setItem(
            "app-tenant",
            Redacted.value(tenant.value)
          );
        } else {
          globalThis.localStorage.removeItem("app-tenant");
        }
      }),
  })
);

const apiBaseUrlValue: unknown = import.meta.env.VITE_API_BASE_URL;

const apiBaseUrl =
  Option.getOrUndefined(
    Schema.decodeUnknownOption(Schema.optional(Schema.String))(apiBaseUrlValue)
  ) ?? "";

const clientSupport = Layer.mergeAll(
  tokenStoreLayer,
  FetchHttpClient.layer,
  Layer.succeed(ApiBaseUrl, apiBaseUrl)
);

const apiClientLayer = ApiClient.layer.pipe(Layer.provideMerge(clientSupport));

const authClientLayer = AuthClient.layer.pipe(
  Layer.provideMerge(clientSupport)
);

const readSidebarClosed = (): boolean => {
  try {
    return globalThis.localStorage.getItem("app-sidebar-closed") === "true";
  } catch {
    return false;
  }
};

const writeSidebarClosed = (closed: boolean): void => {
  Effect.runSync(
    Effect.sync(() => {
      if (closed) {
        globalThis.localStorage.setItem("app-sidebar-closed", "true");
      } else {
        globalThis.localStorage.removeItem("app-sidebar-closed");
      }
    }).pipe(Effect.ignore)
  );
};

const sidebarPreferenceLayer = SidebarPreference.layerWith(
  readSidebarClosed(),
  writeSidebarClosed
);

const AppLayer = SharedDomainLayer.pipe(
  Layer.provideMerge(apiClientLayer),
  Layer.provideMerge(authClientLayer),
  Layer.provideMerge(layerWeb),
  Layer.provideMerge(keyboardLayerWeb),
  Layer.provideMerge(Insets.layerWeb),
  Layer.provideMerge(Viewport.layerWeb),
  Layer.provideMerge(sidebarPreferenceLayer),
  Layer.provideMerge(BrowserRouter.layer({ routes: AppRoute }))
);

const darkScheme = globalThis.matchMedia("(prefers-color-scheme: dark)");

const applyColorScheme = () => {
  document.documentElement.classList.toggle("dark", darkScheme.matches);
};

applyColorScheme();

darkScheme.addEventListener("change", applyColorScheme);

const appElement = document.querySelector("#app");

const Main =
  appElement === null
    ? Effect.die(new Error("Missing #app element"))
    : BrowserHost.mount(App, Router.props(AppRoute), appElement).pipe(
        Layer.provide(AppLayer),
        Layer.launch
      );

Effect.runFork(Main);
