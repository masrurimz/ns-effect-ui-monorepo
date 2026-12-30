import {
  MasonHost,
  NativeScriptCrash,
  NativeScriptDevTools,
  NativeScriptKeyboard,
  NativeScriptMotion,
  NativeScriptPlatform,
  Platform,
} from "@effect/ui-nativescript";
import { DeviceInfo } from "@effect/ui-nativescript/Platform";
import {
  ApplicationSettings,
  Frame,
  View as NSView,
  Page,
  TouchManager,
  Utils,
  View,
  isAndroid,
  isIOS,
} from "@nativescript/core";
import type {
  AndroidActivityBackPressedEventData,
  AndroidOverflowInsetData,
  EventData,
  ViewBase,
} from "@nativescript/core";
import {
  APP_TITLE,
  ApiBaseUrl,
  ApiClient,
  AuthClient,
  Keyboard,
  Insets,
  decodeStoredToken,
  App,
  AppRoute,
  Preferences,
  SharedDomainLayer,
  TokenStore,
  Viewport,
} from "@ns-effect-ui/shared";
import type {
  KeyboardState as SharedKeyboardState,
  WindowInsetsState,
} from "@ns-effect-ui/shared";
import {
  Scroll as MasonScroll,
  View as MasonView,
} from "@triniwiz/nativescript-masonkit";
import * as Effect from "effect/Effect";
import {
  FetchHttpClient,
  HttpBody,
  HttpClient,
  HttpClientRequest,
} from "effect/http";
import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import * as Predicate from "effect/Predicate";
import * as PubSub from "effect/PubSub";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { Router, RouterStack } from "effect/ui";

import { parseBenchMode, runBenchMount } from "./bench.ts";
import type { BenchMode } from "./bench.ts";
import { ChartCanvasView, runsChartMounts } from "./chart-canvas/index.ts";
import { withVirtualListMounts } from "./virtual-list/virtual-list-mounts.ts";

declare const __API_BASE_URL__: string;

MasonView.preflight = true;

TouchManager.enableGlobalTapAnimations = true;

const devTools = NativeScriptDevTools.layer({
  server: NativeScriptDevTools.defaultServer(4774),
  size: 500,
});

const KeyboardLayer = Layer.mergeAll(
  NativeScriptKeyboard.layer,
  NativeScriptKeyboard.DismissKeyboard.layer.pipe(
    Layer.provide(NativeScriptKeyboard.layer)
  )
);

const iosSafeBottom = (): number => {
  try {
    // oxlint-disable-next-line typescript/no-deprecated -- keyWindow is the only synchronous window accessor available here; iOS is unverified on this host
    const window = UIApplication.sharedApplication.keyWindow;

    return window === null || window === undefined
      ? 0
      : Math.max(0, window.safeAreaInsets.bottom);
  } catch {
    return 0;
  }
};

const sharedKeyboardLayer = Layer.effect(
  Keyboard,
  Effect.gen(function* build() {
    const keyboard = yield* NativeScriptKeyboard.Keyboard;

    const { info } = yield* DeviceInfo;

    const toShared = (
      state: NativeScriptKeyboard.KeyboardState
    ): SharedKeyboardState => {
      if (!state.visible) {
        return { height: 0, visible: false };
      }

      const rounded = Math.max(0, Math.round(state.height));

      const height =
        info.platform === "ios"
          ? Math.max(0, rounded - iosSafeBottom())
          : rounded;

      return { height, visible: height > 0 };
    };

    return Keyboard.of({
      changes: keyboard.changes.pipe(Stream.map(toShared)),
      current: keyboard.current.pipe(Effect.map(toShared)),
    });
  })
).pipe(
  Layer.provide(
    Layer.mergeAll(NativeScriptKeyboard.layer, NativeScriptPlatform.layer)
  )
);

const readNativeInsets = (): WindowInsetsState => {
  try {
    if (typeof UIApplication !== "undefined") {
      // oxlint-disable-next-line typescript/no-deprecated -- keyWindow is the only synchronous window accessor available here; iOS is unverified on this host
      const window = UIApplication.sharedApplication.keyWindow;

      return window === null || window === undefined
        ? { bottom: 0, top: 0 }
        : {
            bottom: Math.max(0, window.safeAreaInsets.bottom),
            top: Math.max(0, window.safeAreaInsets.top),
          };
    }

    const activity = Utils.android.getCurrentActivity();

    if (activity !== null && activity !== undefined) {
      const raw = activity
        .getWindowManager()
        .getCurrentWindowMetrics()
        .getWindowInsets();

      const bars = raw.getInsets(android.view.WindowInsets.Type.statusBars());

      const nav = raw.getInsets(
        android.view.WindowInsets.Type.navigationBars()
      );

      return {
        bottom: Utils.layout.toDeviceIndependentPixels(nav.bottom),
        top: Utils.layout.toDeviceIndependentPixels(bars.top),
      };
    }
  } catch {
    return { bottom: 0, top: 0 };
  }

  return { bottom: 0, top: 0 };
};

const insetState = { value: readNativeInsets() };

interface InsetsRefHolder {
  value: SubscriptionRef.SubscriptionRef<WindowInsetsState> | undefined;
}

const insetsRefHolder: InsetsRefHolder = { value: undefined };

const publishInsets = (state: WindowInsetsState): void => {
  insetState.value = state;

  const ref = insetsRefHolder.value;

  if (ref !== undefined) {
    ref.value = state;
    PubSub.publishUnsafe(ref.pubsub, state);
  }
};

const insetsLayer = Layer.effect(
  Insets,
  Effect.gen(function* build() {
    const ref = yield* SubscriptionRef.make(insetState.value);

    insetsRefHolder.value = ref;

    return {
      changes: SubscriptionRef.changes(ref),
      current: SubscriptionRef.get(ref),
    };
  })
);

const tokenStoreLayer = Layer.sync(TokenStore, () =>
  TokenStore.of({
    get: Effect.sync(() =>
      decodeStoredToken(
        ApplicationSettings.hasKey("app-token")
          ? ApplicationSettings.getString("app-token")
          : null
      )
    ),
    getTenant: Effect.sync(() =>
      decodeStoredToken(
        ApplicationSettings.hasKey("app-tenant")
          ? ApplicationSettings.getString("app-tenant")
          : null
      )
    ),
    set: (token) =>
      Effect.sync(() => {
        if (Option.isSome(token)) {
          ApplicationSettings.setString(
            "app-token",
            Redacted.value(token.value)
          );
        } else {
          ApplicationSettings.remove("app-token");
        }
      }),
    setTenant: (tenant) =>
      Effect.sync(() => {
        if (Option.isSome(tenant)) {
          ApplicationSettings.setString(
            "app-tenant",
            Redacted.value(tenant.value)
          );
        } else {
          ApplicationSettings.remove("app-tenant");
        }
      }),
  })
);

const toNativeBody = (request: HttpClientRequest.HttpClientRequest) =>
  Match.value(request.body).pipe(
    Match.tag("Uint8Array", (body) => {
      const bytes = body.body;

      const value =
        body.text ??
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        );

      return HttpClientRequest.setBody(
        request,
        HttpBody.raw(value, {
          contentLength: body.contentLength,
          contentType: body.contentType,
        })
      );
    }),
    Match.orElse(() => request)
  );

const httpClientLayer = Layer.effect(
  HttpClient.HttpClient,
  Effect.gen(function* build() {
    const client = yield* HttpClient.HttpClient;

    return HttpClient.mapRequest(client, toNativeBody);
  })
).pipe(Layer.provide(FetchHttpClient.layer));

const clientSupport = Layer.mergeAll(
  tokenStoreLayer,
  httpClientLayer,
  Layer.succeed(ApiBaseUrl, __API_BASE_URL__)
);

const apiClientLayer = ApiClient.layer.pipe(Layer.provideMerge(clientSupport));

const authClientLayer = AuthClient.layer.pipe(
  Layer.provideMerge(clientSupport)
);

const armedPages = new Set<Page>();

const handleOverflowInset = (args: AndroidOverflowInsetData): void => {
  const { inset } = args;

  if (inset === undefined) {
    return;
  }

  const dip = Utils.layout.toDeviceIndependentPixels;

  const state: WindowInsetsState = {
    bottom: dip(inset.bottom),
    top: dip(inset.top),
  };

  publishInsets(state);
  inset.top = 0;
  inset.right = 0;
  inset.bottom = 0;
  inset.left = 0;
  inset.imeBottom = 0;
  inset.topConsumed = true;
  inset.rightConsumed = true;
  inset.bottomConsumed = true;
  inset.leftConsumed = true;
  inset.imeBottomConsumed = true;
};

const isBackPressedArgs = (
  args: EventData
): args is AndroidActivityBackPressedEventData =>
  "cancel" in args &&
  Option.isSome(Schema.decodeUnknownOption(Schema.Boolean)(args.cancel));

const handleActivityBackPressed = (
  router: Router.Router,
  args: EventData
): void => {
  if (!isBackPressedArgs(args) || args.cancel) {
    return;
  }

  const location = router.location();

  if (location.index === 0 || Predicate.isTagged("Home")(location.route)) {
    return;
  }

  args.cancel = true;
  Effect.runFork(router.back);
};

interface NativeCallbacks {
  copy: (text: string) => void;
  handleBackPressed: ((args: EventData) => void) | undefined;
}

const nativeCallbacks: NativeCallbacks = {
  copy: (text: string): void => {
    Effect.runFork(
      Platform.Clipboard.use((clipboard) => clipboard.copy(text)).pipe(
        Effect.provide(NativeScriptPlatform.layerClipboard)
      )
    );
  },
  handleBackPressed: undefined,
};

const backHandledRoots = new WeakSet<ViewBase>();

const handleRootBackPressed = (args: EventData): void => {
  nativeCallbacks.handleBackPressed?.(args);
};

const armBackNavigation = (page: Page): void => {
  let root: ViewBase = page;

  while (root.parent !== undefined) {
    root = root.parent;
  }

  if (backHandledRoots.has(root)) {
    return;
  }

  backHandledRoots.add(root);
  root.on("activityBackPressed", handleRootBackPressed);
};

const systemName = (): string => {
  if (isIOS) {
    return "apple";
  }

  if (isAndroid) {
    return "android";
  }

  return "linux";
};

const keyValueStoreLayer = Layer.succeed(
  KeyValueStore.KeyValueStore,
  KeyValueStore.makeStringOnly({
    clear: Effect.sync(() => {
      ApplicationSettings.clear();
    }),
    get: (key) =>
      Effect.sync(() =>
        ApplicationSettings.hasKey(key)
          ? ApplicationSettings.getString(key, "")
          : undefined
      ),
    keys: Effect.sync(() => ApplicationSettings.getAllKeys()),
    remove: (key) =>
      Effect.sync(() => {
        ApplicationSettings.remove(key);
      }),
    set: (key, value) =>
      Effect.sync(() => {
        ApplicationSettings.setString(key, value);
      }),
    size: Effect.sync(() => ApplicationSettings.getAllKeys().length),
  })
);

const preferencesLayer = Preferences.layer.pipe(
  Layer.provide(keyValueStoreLayer)
);

const armPage = (page: Page): void => {
  if (armedPages.has(page)) {
    return;
  }

  Object.assign(page, {
    className: page.className
      ? `${page.className} ${systemName()}`
      : systemName(),
  });

  armedPages.add(page);
  page.on(View.androidOverflowInsetEvent, handleOverflowInset);
  page.on("loaded", () => {
    armBackNavigation(page);
    publishInsets(readNativeInsets());
  });
  Object.assign(page, { androidOverflowEdge: "dont-apply" });
  publishInsets(readNativeInsets());
};

const readBenchMode = (): BenchMode | null => {
  try {
    return parseBenchMode(
      Utils.android
        .getCurrentActivity()
        ?.getIntent()
        ?.getStringExtra("benchMode")
    );
  } catch {
    return null;
  }
};

const isNativeView = (view: MasonScroll): view is MasonScroll & NSView =>
  view instanceof NSView;

const benchRoot = (mode: BenchMode): Frame => {
  const frame = new Frame();

  frame.navigate({
    animated: false,
    create: () => {
      const page = new Page();
      armPage(page);
      const scroll = new MasonScroll();

      if (!isNativeView(scroll)) {
        throw new TypeError("Mason Scroll is not a NativeScript view");
      }

      const container: NSView = scroll;
      container.className = "mason-root";
      container.width = { unit: "%", value: 1 };
      container.height = { unit: "%", value: 1 };
      page.content = container;
      runBenchMount(mode, container);

      return page;
    },
  });

  return frame;
};

const callbacksLayer = Layer.effectDiscard(
  Effect.gen(function* registerCallbacks() {
    const router = yield* Router.Router;
    const clipboard = yield* Platform.Clipboard;
    const context = yield* Effect.context<Platform.Clipboard>();
    const runCopy = Effect.runForkWith(context);

    const onBack = (args: EventData): void => {
      handleActivityBackPressed(router, args);
    };

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        nativeCallbacks.copy = (text) => {
          runCopy(clipboard.copy(text));
        };

        nativeCallbacks.handleBackPressed = onBack;
      }),
      () =>
        Effect.sync(() => {
          nativeCallbacks.handleBackPressed = undefined;
        })
    );
  })
);

const platformLayer = NativeScriptPlatform.layer;

const routerLayer = RouterStack.layer({ routes: AppRoute });

const AppLayer = Layer.mergeAll(
  SharedDomainLayer.pipe(
    Layer.provideMerge(apiClientLayer),
    Layer.provideMerge(authClientLayer),
    Layer.provideMerge(platformLayer)
  ),
  NativeScriptMotion.layer,
  KeyboardLayer,
  sharedKeyboardLayer,
  insetsLayer,
  devTools,
  routerLayer,
  callbacksLayer.pipe(
    Layer.provideMerge(routerLayer),
    Layer.provideMerge(platformLayer)
  )
).pipe(
  Layer.provideMerge(Viewport.layerNative),
  Layer.provideMerge(preferencesLayer)
);

MasonHost.run(App, Router.props(AppRoute), {
  actionBarHidden: true,
  get createRoot() {
    const mode = readBenchMode();

    return mode === null ? undefined : () => benchRoot(mode);
  },
  fallback: NativeScriptCrash.makeHtmlCrashFallback({
    componentName: APP_TITLE,
    onCopy: (text: string): void => {
      nativeCallbacks.copy(text);
    },
  }),
  host: {
    elements: { canvas: ChartCanvasView },
    runsMounts: withVirtualListMounts(runsChartMounts),
  },
  layer: AppLayer,
  onPage: armPage,
  title: APP_TITLE,
});
