import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

export class FocusById extends Command.Service<FocusById>()("app/FocusById", {
  args: { id: Schema.String },
  error: Schema.Never,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      yield* Effect.void;

      return ({ id }: { readonly id: string }) =>
        Effect.sync(() => {
          const focus = () => {
            globalThis.document?.getElementById(id)?.focus();
          };

          if (globalThis.requestAnimationFrame) {
            globalThis.requestAnimationFrame(focus);
          } else {
            focus();
          }
        });
    })
  );
}
