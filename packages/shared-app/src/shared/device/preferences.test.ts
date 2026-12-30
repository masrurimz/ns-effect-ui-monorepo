import { assert, it, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as KeyValueStore from "effect/persistence/KeyValueStore";

import {
  defaultPreferences,
  Preferences,
  preferencesStorageKey,
} from "./preferences.ts";

const readFresh = Effect.gen(function* read() {
  const preferences = yield* Preferences;

  return yield* preferences.current;
}).pipe(Effect.provide(Preferences.layer, { local: true }));

layer(KeyValueStore.layerMemory, { buildPerTest: true })(
  "Preferences",
  (test) => {
    test.effect("keeps a change after the app restarts", () =>
      Effect.gen(function* restart() {
        yield* Effect.gen(function* change() {
          const preferences = yield* Preferences;

          yield* preferences.update({ appearance: "dark" });
          yield* preferences.update({ sidebarClosed: true });
        }).pipe(Effect.provide(Preferences.layer, { local: true }));

        assert.deepStrictEqual(yield* readFresh, {
          ...defaultPreferences,
          appearance: "dark",
          sidebarClosed: true,
        });
      })
    );

    test.effect("resets only the stored field that is bad or missing", () =>
      Effect.gen(function* badField() {
        const store = yield* KeyValueStore.KeyValueStore;

        yield* store.set(
          preferencesStorageKey,
          '{"appearance":"dark","compactList":"yes","haptics":false}'
        );

        assert.deepStrictEqual(yield* readFresh, {
          ...defaultPreferences,
          appearance: "dark",
          haptics: false,
        });
      })
    );

    test.effect("starts at the defaults when the stored text is broken", () =>
      Effect.gen(function* broken() {
        const store = yield* KeyValueStore.KeyValueStore;

        yield* store.set(preferencesStorageKey, "{broken");

        assert.deepStrictEqual(yield* readFresh, defaultPreferences);
      })
    );
  }
);

it.effect("applies a change even when saving fails", () =>
  Effect.gen(function* fullDisk() {
    const preferences = yield* Preferences;

    yield* preferences.update({ compactList: true });

    assert.isTrue((yield* preferences.current).compactList);
  }).pipe(
    Effect.provide(
      Preferences.layer.pipe(
        Layer.provide(
          KeyValueStore.layerStorage(() => ({
            clear: () => {},
            getItem: () => null,
            key: () => null,
            length: 0,
            removeItem: () => {},
            setItem: () => {
              throw new Error("quota exceeded");
            },
          }))
        )
      )
    )
  )
);
