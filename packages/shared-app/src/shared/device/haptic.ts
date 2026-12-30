import { Haptics } from "@effect/ui-nativescript/Platform";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { Preferences } from "./preferences.ts";

export class TriggerHaptic extends Command.Service<TriggerHaptic>()(
  "app/TriggerHaptic",
  {
    args: {
      style: Schema.Literals([
        "tick",
        "tap",
        "thud",
        "success",
        "warning",
        "error",
      ]),
    },
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const haptics = yield* Haptics;
      const preferences = yield* Preferences;

      return Effect.fnUntraced(function* trigger({ style }) {
        const { haptics: enabled } = yield* preferences.current;

        if (enabled) {
          yield* haptics.trigger(style);
        }
      });
    })
  );
}
