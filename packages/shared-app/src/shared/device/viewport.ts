import type * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Subscription } from "effect/ui";

export const ViewportStateSchema = Schema.Struct({
  height: Schema.Finite,
  isNative: Schema.Boolean,
  pointerCoarse: Schema.Boolean,
  width: Schema.Finite,
});

export type ViewportState = typeof ViewportStateSchema.Type;

export const nativeViewportState: ViewportState = {
  height: 0,
  isNative: true,
  pointerCoarse: true,
  width: 0,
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
    width,
  };
};

const queueListener =
  (queue: Queue.Queue<ViewportState, Cause.Done>) =>
  (state: ViewportState): void => {
    Queue.offerUnsafe(queue, state);
  };

export class Viewport extends Context.Service<Viewport, ViewportService>()(
  "app/Viewport"
) {
  static readonly layerNative: Layer.Layer<Viewport> = Layer.succeed(Viewport, {
    changes: Stream.make(nativeViewportState),
    current: Effect.succeed(nativeViewportState),
  });

  static layerTest(
    initial: ViewportState = nativeViewportState
  ): Layer.Layer<Viewport> {
    return Layer.succeed(Viewport, {
      changes: Stream.make(initial),
      current: Effect.succeed(initial),
    });
  }

  static readonly layerWeb: Layer.Layer<Viewport> = Layer.sync(Viewport, () => {
    let latest = sampleWebViewport();

    const queues = new Set<Queue.Queue<ViewportState, Cause.Done>>();

    const push = (): void => {
      const next = sampleWebViewport();

      if (
        next.width === latest.width &&
        next.height === latest.height &&
        next.pointerCoarse === latest.pointerCoarse
      ) {
        return;
      }

      latest = next;

      for (const queue of queues) {
        Queue.offerUnsafe(queue, latest);
      }
    };

    const changes = Stream.callback<ViewportState>((queue) =>
      Effect.gen(function* watch() {
        const listener = queueListener(queue);

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            queues.delete(queue);
            globalThis.removeEventListener?.("resize", push);
          })
        );

        yield* Effect.sync(() => {
          queues.add(queue);
          globalThis.addEventListener?.("resize", push);
          listener(latest);
        });
      })
    );

    return {
      changes,
      current: Effect.sync(() => latest),
    };
  });
}

export interface TestViewport {
  readonly emit: (state: ViewportState) => void;
  readonly layer: Layer.Layer<Viewport>;
}

export const makeTestViewport = (
  initial: ViewportState = nativeViewportState
): TestViewport => {
  let latest = initial;

  const listeners = new Set<(state: ViewportState) => void>();

  const emit = (state: ViewportState): void => {
    latest = state;

    for (const listener of listeners) {
      listener(state);
    }
  };

  const layer = Layer.succeed(Viewport, {
    changes: Stream.callback<ViewportState>((queue) =>
      Effect.gen(function* register() {
        const listener = queueListener(queue);

        listeners.add(listener);

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => listeners.delete(listener))
        );
      })
    ),
    current: Effect.sync(() => latest),
  });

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
