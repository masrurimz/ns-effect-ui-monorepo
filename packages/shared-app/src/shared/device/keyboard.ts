import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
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

export const testKeyboard = (
  initial: KeyboardState = hiddenKeyboardState
): TestKeyboard => {
  let latest = initial;
  let ref: SubscriptionRef.SubscriptionRef<KeyboardState> | undefined;

  const emit = (state: KeyboardState): void => {
    latest = state;

    if (ref !== undefined) {
      Effect.runFork(SubscriptionRef.set(ref, state));
    }
  };

  const layer = Layer.effect(
    Keyboard,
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

export const keyboardLayerWeb: Layer.Layer<Keyboard> = Layer.effect(
  Keyboard,
  Effect.gen(function* build() {
    const context = yield* Effect.context();
    const runFork = Effect.runForkWith(context);
    const ref = yield* SubscriptionRef.make(sampleWebKeyboard());
    const viewport = globalThis.visualViewport;

    const push = (): void => {
      runFork(SubscriptionRef.set(ref, sampleWebKeyboard()));
    };

    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        viewport?.removeEventListener("resize", push);
        viewport?.removeEventListener("scroll", push);
        globalThis.removeEventListener?.("resize", push);
      })
    );

    yield* Effect.sync(() => {
      viewport?.addEventListener("resize", push);
      viewport?.addEventListener("scroll", push);
      globalThis.addEventListener?.("resize", push);
    });

    return {
      changes: SubscriptionRef.changes(ref),
      current: SubscriptionRef.get(ref),
    };
  })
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
