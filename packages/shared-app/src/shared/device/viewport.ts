import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { Subscription } from "effect/ui";

export const ViewportStateSchema = Schema.Struct({
  height: Schema.Finite,
  isNative: Schema.Boolean,
  pointerCoarse: Schema.Boolean,
  tracksScroll: Schema.Boolean,
  width: Schema.Finite,
});

export type ViewportState = typeof ViewportStateSchema.Type;

export const nativeViewportState: ViewportState = {
  height: 0,
  isNative: true,
  pointerCoarse: true,
  tracksScroll: true,
  width: 0,
};

const desktopViewportState: ViewportState = {
  ...nativeViewportState,
  tracksScroll: false,
};

export interface ViewportService {
  readonly changes: Stream.Stream<ViewportState>;
  readonly current: Effect.Effect<ViewportState>;
}

const sampleWebViewport = (): ViewportState => {
  const width = globalThis.innerWidth || 0;

  return {
    height: globalThis.innerHeight || 0,
    isNative: false,
    pointerCoarse:
      width > 0 && globalThis.matchMedia("(pointer: coarse)").matches,
    tracksScroll: true,
    width,
  };
};

export class Viewport extends Context.Service<Viewport, ViewportService>()(
  "app/Viewport"
) {
  static readonly layerNative: Layer.Layer<Viewport> = Layer.succeed(Viewport, {
    changes: Stream.make(nativeViewportState),
    current: Effect.succeed(nativeViewportState),
  });

  static readonly layerDesktop: Layer.Layer<Viewport> = Layer.succeed(
    Viewport,
    {
      changes: Stream.make(desktopViewportState),
      current: Effect.succeed(desktopViewportState),
    }
  );

  static layerTest(
    initial: ViewportState = nativeViewportState
  ): Layer.Layer<Viewport> {
    return Layer.succeed(Viewport, {
      changes: Stream.make(initial),
      current: Effect.succeed(initial),
    });
  }

  static readonly layerWeb: Layer.Layer<Viewport> = Layer.effect(
    Viewport,
    Effect.gen(function* build() {
      const context = yield* Effect.context();
      const runFork = Effect.runForkWith(context);
      const ref = yield* SubscriptionRef.make(sampleWebViewport());
      const coarseQuery = globalThis.matchMedia("(pointer: coarse)");

      const push = (): void => {
        const next = sampleWebViewport();
        const latest = SubscriptionRef.getUnsafe(ref);

        if (
          next.width === latest.width &&
          next.height === latest.height &&
          next.pointerCoarse === latest.pointerCoarse
        ) {
          return;
        }

        runFork(SubscriptionRef.set(ref, next));
      };

      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          globalThis.removeEventListener?.("resize", push);
          coarseQuery.removeEventListener("change", push);
        })
      );

      yield* Effect.sync(() => {
        globalThis.addEventListener?.("resize", push);
        coarseQuery.addEventListener("change", push);
      });

      return {
        changes: SubscriptionRef.changes(ref),
        current: SubscriptionRef.get(ref),
      };
    })
  );
}

export interface TestViewport {
  readonly emit: (state: ViewportState) => void;
  readonly layer: Layer.Layer<Viewport>;
}

export const testViewport = (
  initial: ViewportState = nativeViewportState
): TestViewport => {
  let latest = initial;
  let ref: SubscriptionRef.SubscriptionRef<ViewportState> | undefined;

  const emit = (state: ViewportState): void => {
    latest = state;

    if (ref !== undefined) {
      Effect.runFork(SubscriptionRef.set(ref, state));
    }
  };

  const layer = Layer.effect(
    Viewport,
    Effect.gen(function* build() {
      ref = yield* SubscriptionRef.make(latest);

      return {
        changes: SubscriptionRef.changes(ref),
        current: SubscriptionRef.get(ref),
      };
    })
  );

  return { emit, layer };
};

export const watchViewport = <Msg>(
  toMessage: (state: ViewportState) => Msg
): Subscription.Subscription<Msg, Viewport> =>
  Subscription.make(
    "app/Viewport/watchViewport",
    Stream.unwrap(
      Effect.gen(function* build() {
        const viewport = yield* Viewport;
        const current = yield* viewport.current;

        return viewport.changes.pipe(
          Stream.prepend([current]),
          Stream.map(toMessage)
        );
      })
    )
  );
