import type * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as Str from "effect/String";
import { Subscription } from "effect/ui";

export const KeyboardStateSchema = Schema.Struct({
  height: Schema.Finite,
  visible: Schema.Boolean,
});

export type KeyboardState = typeof KeyboardStateSchema.Type;

export const hiddenKeyboardState: KeyboardState = {
  height: 0,
  visible: false,
};

export interface KeyboardService {
  readonly changes: Stream.Stream<KeyboardState>;
  readonly current: Effect.Effect<KeyboardState>;
}

const queueListener =
  (queue: Queue.Queue<KeyboardState, Cause.Done>) =>
  (state: KeyboardState): void => {
    Queue.offerUnsafe(queue, state);
  };

const sampleWebKeyboard = (): KeyboardState => {
  const viewport = globalThis.visualViewport;

  if (viewport === null || viewport === undefined) {
    return hiddenKeyboardState;
  }

  const inset = Math.max(
    0,
    Math.round(globalThis.innerHeight - viewport.height - viewport.offsetTop)
  );

  return { height: inset, visible: inset > 0 };
};

export class Keyboard extends Context.Service<Keyboard, KeyboardService>()(
  "app/Keyboard"
) {
  static layerTest(
    initial: KeyboardState = hiddenKeyboardState
  ): Layer.Layer<Keyboard> {
    return Layer.succeed(Keyboard, {
      changes: Stream.make(initial),
      current: Effect.succeed(initial),
    });
  }
}

export interface TestKeyboard {
  readonly emit: (state: KeyboardState) => void;
  readonly layer: Layer.Layer<Keyboard>;
}

export const makeTestKeyboard = (
  initial: KeyboardState = hiddenKeyboardState
): TestKeyboard => {
  let latest = initial;

  const listeners = new Set<(state: KeyboardState) => void>();

  const emit = (state: KeyboardState): void => {
    latest = state;

    for (const listener of listeners) {
      listener(state);
    }
  };

  const layer = Layer.succeed(Keyboard, {
    changes: Stream.callback<KeyboardState>((queue) =>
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

export const keyboardLayerWeb: Layer.Layer<Keyboard> = Layer.sync(
  Keyboard,
  () => {
    let latest = hiddenKeyboardState;

    const queues = new Set<Queue.Queue<KeyboardState, Cause.Done>>();

    const push = (): void => {
      latest = sampleWebKeyboard();

      for (const queue of queues) {
        Queue.offerUnsafe(queue, latest);
      }
    };

    const changes = Stream.callback<KeyboardState>((queue) =>
      Effect.gen(function* watch() {
        const viewport = globalThis.visualViewport;

        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            queues.delete(queue);
            viewport?.removeEventListener("resize", push);
            viewport?.removeEventListener("scroll", push);
            globalThis.removeEventListener?.("resize", push);
          })
        );

        yield* Effect.sync(() => {
          queues.add(queue);
          viewport?.addEventListener("resize", push);
          viewport?.addEventListener("scroll", push);
          globalThis.addEventListener?.("resize", push);
          push();
        });
      })
    );

    return {
      changes,
      current: Effect.sync(() => latest),
    };
  }
);

export type KeyboardShortcut = "b" | "k";

const shortcutListener =
  (queue: Queue.Queue<KeyboardShortcut, Cause.Done>) =>
  (event: KeyboardEvent): void => {
    if (
      event.isComposing ||
      event.repeat ||
      event.defaultPrevented ||
      (!event.ctrlKey && !event.metaKey)
    ) {
      return;
    }

    const key = Str.toLowerCase(event.key);

    if (key === "b") {
      event.preventDefault();
      Queue.offerUnsafe(queue, "b");
    } else if (key === "k") {
      event.preventDefault();
      Queue.offerUnsafe(queue, "k");
    }
  };

export const watchKeyboardShortcuts = <Msg>(
  toMessage: (key: KeyboardShortcut) => Msg
): Subscription.Subscription<Msg> =>
  Subscription.make(
    "app/Keyboard/watchKeyboardShortcuts",
    Stream.callback<KeyboardShortcut>((queue) => {
      const onKeydown = shortcutListener(queue);

      return Effect.gen(function* watch() {
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            globalThis.removeEventListener?.("keydown", onKeydown);
          })
        );

        yield* Effect.sync(() => {
          globalThis.addEventListener?.("keydown", onKeydown);
        });
      });
    }).pipe(Stream.map(toMessage))
  );

export const watchKeyboard = <Msg>(
  toMessage: (state: KeyboardState) => Msg
): Subscription.Subscription<Msg, Keyboard> =>
  Subscription.make(
    "app/Keyboard/watchKeyboard",
    Stream.unwrap(
      Effect.gen(function* build() {
        const keyboard = yield* Keyboard;
        const current = yield* keyboard.current;

        return keyboard.changes.pipe(
          Stream.prepend([current]),
          Stream.map(toMessage)
        );
      })
    )
  );
