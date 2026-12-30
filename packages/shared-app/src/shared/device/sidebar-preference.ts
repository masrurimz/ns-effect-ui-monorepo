import type * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import { Subscription } from "effect/ui";

export interface SidebarPreferenceService {
  readonly changes: Stream.Stream<boolean>;
  readonly current: Effect.Effect<boolean>;
  readonly set: (closed: boolean) => Effect.Effect<void>;
}

const makeSidebarPreferenceService = (
  initial: boolean,
  onChange?: (closed: boolean) => void
): SidebarPreferenceService => {
  let latest = initial;

  const queues = new Set<Queue.Queue<boolean, Cause.Done>>();

  const set = (closed: boolean): Effect.Effect<void> =>
    Effect.sync(() => {
      if (latest === closed) {
        return;
      }

      latest = closed;
      onChange?.(closed);

      for (const queue of queues) {
        Queue.offerUnsafe(queue, latest);
      }
    });

  const changes = Stream.callback<boolean>((queue) =>
    Effect.gen(function* watch() {
      yield* Effect.addFinalizer(() => Effect.sync(() => queues.delete(queue)));

      yield* Effect.sync(() => {
        queues.add(queue);
        Queue.offerUnsafe(queue, latest);
      });
    })
  );

  return {
    changes,
    current: Effect.sync(() => latest),
    set,
  };
};

export class SidebarPreference extends Context.Service<
  SidebarPreference,
  SidebarPreferenceService
>()("app/SidebarPreference") {
  static readonly layer: Layer.Layer<SidebarPreference> = Layer.succeed(
    SidebarPreference,
    makeSidebarPreferenceService(false)
  );

  static layerTest(initial: boolean): Layer.Layer<SidebarPreference> {
    return Layer.succeed(
      SidebarPreference,
      makeSidebarPreferenceService(initial)
    );
  }

  static layerWith(
    initial: boolean,
    onChange?: (closed: boolean) => void
  ): Layer.Layer<SidebarPreference> {
    return Layer.succeed(
      SidebarPreference,
      makeSidebarPreferenceService(initial, onChange)
    );
  }
}

export const watchSidebarPreference = <Msg>(
  toMessage: (closed: boolean) => Msg
): Subscription.Subscription<Msg, SidebarPreference> =>
  Subscription.make(
    "app/SidebarPreference/watch",
    Stream.unwrap(
      Effect.gen(function* build() {
        const preference = yield* SidebarPreference;
        const current = yield* preference.current;

        return preference.changes.pipe(
          Stream.prepend([current]),
          Stream.map(toMessage)
        );
      })
    )
  );
