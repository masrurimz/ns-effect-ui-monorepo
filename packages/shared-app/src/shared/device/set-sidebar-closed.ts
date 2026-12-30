import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

import { SidebarPreference } from "./sidebar-preference.ts";

export class SetSidebarClosed extends Command.Service<SetSidebarClosed>()(
  "app/SetSidebarClosed",
  {
    args: { closed: Schema.Boolean },
    error: Schema.Never,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const preference = yield* SidebarPreference;

      return ({ closed }: { readonly closed: boolean }) =>
        preference.set(closed);
    })
  );
}
