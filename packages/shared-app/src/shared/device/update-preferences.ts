import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { AppearanceSchema, Preferences } from "./preferences.ts";

export class UpdatePreferences extends Command.Service<UpdatePreferences>()(
  "app/UpdatePreferences",
  {
    args: {
      appearance: Schema.optionalKey(AppearanceSchema),
      compactList: Schema.optionalKey(Schema.Boolean),
      haptics: Schema.optionalKey(Schema.Boolean),
      sidebarClosed: Schema.optionalKey(Schema.Boolean),
    },
    error: Schema.Never,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const { update } = yield* Preferences;

      return (patch) => update(patch);
    })
  );
}
