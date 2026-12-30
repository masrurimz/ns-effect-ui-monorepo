import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/ui";

export class ScrollShellTop extends Command.Service<ScrollShellTop>()(
  "app/ScrollShellTop",
  {
    args: {},
    error: Schema.Never,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      yield* Effect.void;

      return () =>
        Effect.sync(() => {
          const panel = globalThis.document?.getElementById("shell-panel");

          if (panel === null || panel === undefined) {
            return;
          }

          panel.scrollTop = 0;

          let current: HTMLElement | null =
            globalThis.document?.getElementById("main-content")
              ?.parentElement ?? null;

          while (current !== null && current !== panel) {
            if (current.scrollHeight > current.clientHeight) {
              current.scrollTop = 0;
            }

            current = current.parentElement;
          }
        });
    })
  );
}
