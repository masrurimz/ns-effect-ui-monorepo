import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { Subscription } from "effect/ui";

export const AppearanceSchema = Schema.Literals(["dark", "light", "system"]);

export type Appearance = typeof AppearanceSchema.Type;

const storedFlag = (fallback: boolean) =>
  Schema.Boolean.pipe(
    Schema.catchDecoding(() => Effect.succeedSome(fallback)),
    Schema.withDecodingDefaultKey(Effect.succeed(fallback))
  );

export const PreferencesSchema = Schema.Struct({
  appearance: AppearanceSchema.pipe(
    Schema.catchDecoding(() => Effect.succeedSome("system" as const)),
    Schema.withDecodingDefaultKey(Effect.succeed("system" as const))
  ),
  compactList: storedFlag(false),
  haptics: storedFlag(true),
  sidebarClosed: storedFlag(false),
});

export type PreferencesModel = typeof PreferencesSchema.Type;

export const defaultPreferences: PreferencesModel = {
  appearance: "system",
  compactList: false,
  haptics: true,
  sidebarClosed: false,
};

export const preferencesStorageKey = "app-preferences";

export interface PreferencesService {
  readonly changes: Stream.Stream<PreferencesModel>;
  readonly current: Effect.Effect<PreferencesModel>;
  readonly update: (patch: Partial<PreferencesModel>) => Effect.Effect<void>;
}

export class Preferences extends Context.Service<
  Preferences,
  PreferencesService
>()("shared-app/device/Preferences") {
  static readonly layer = Layer.effect(
    Preferences,
    Effect.gen(function* build() {
      const store = KeyValueStore.toSchemaStore(
        yield* KeyValueStore.KeyValueStore,
        PreferencesSchema
      );

      const stored = yield* store
        .get(preferencesStorageKey)
        .pipe(
          Effect.catch((error) =>
            Effect.logWarning("Could not read preferences", error).pipe(
              Effect.as(Option.none<PreferencesModel>())
            )
          )
        );

      const ref = yield* SubscriptionRef.make(
        Option.getOrElse(stored, () => defaultPreferences)
      );

      const update = Effect.fn("Preferences.update")(function* update(
        patch: Partial<PreferencesModel>
      ) {
        const next = yield* SubscriptionRef.updateAndGet(ref, (current) => ({
          ...current,
          ...patch,
        }));

        yield* store
          .set(preferencesStorageKey, next)
          .pipe(
            Effect.catch((error) =>
              Effect.logWarning("Could not save preferences", error)
            )
          );
      });

      return Preferences.of({
        changes: SubscriptionRef.changes(ref),
        current: SubscriptionRef.get(ref),
        update,
      });
    })
  );

  static readonly layerMemory = this.layer.pipe(
    Layer.provide(KeyValueStore.layerMemory)
  );

  static layerTest(initial: Partial<PreferencesModel> = {}) {
    return Layer.effectDiscard(
      Effect.gen(function* seed() {
        const preferences = yield* Preferences;

        yield* preferences.update(initial);
      })
    ).pipe(Layer.provideMerge(this.layerMemory));
  }
}

export const watchPreferences = <Msg>(
  toMessage: (preferences: PreferencesModel) => Msg
): Subscription.Subscription<Msg, Preferences> =>
  Subscription.make(
    "shared-app/device/Preferences/watch",
    Stream.unwrap(
      Effect.gen(function* build() {
        const { changes } = yield* Preferences;

        return Stream.map(changes, toMessage);
      })
    )
  );
