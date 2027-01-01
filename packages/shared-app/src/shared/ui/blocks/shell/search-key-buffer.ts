import { constVoid } from "effect/Function";
import * as Str from "effect/String";
import { Subscription } from "effect/ui";

const searchInputId = "shell-search-input";

const windowMs = 1000;

/**
 * Keeps the letters typed between Ctrl+K and the search box taking focus.
 *
 * The dialog moves focus a frame after it opens, so those keys would be lost.
 * The shortcut opens a window of at most one second. Outside it, no key is
 * touched.
 */
export const searchKeyBuffer: Subscription.Subscription<never> =
  Subscription.direct<undefined, never>(
    "app/SearchKeyBuffer",
    undefined,
    undefined,
    () => {
      const { document } = globalThis;

      if (document === undefined) {
        return constVoid;
      }

      let early: { readonly since: number; readonly text: string } | null =
        null;

      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.ctrlKey || event.metaKey) {
          if (
            Str.toLowerCase(event.key) === "k" &&
            document.activeElement?.id !== searchInputId
          ) {
            early = { since: event.timeStamp, text: "" };
          }

          return;
        }

        if (early === null || event.altKey || event.isComposing) {
          return;
        }

        if (
          event.key === "Escape" ||
          event.timeStamp - early.since > windowMs
        ) {
          early = null;
        } else if (event.key === "Backspace") {
          early = { ...early, text: Str.slice(early.text, 0, -1) };
          event.preventDefault();
        } else if (event.key.length === 1) {
          early = { ...early, text: early.text + event.key };
          event.preventDefault();
        }
      };

      const onFocusIn = ({ target }: FocusEvent): void => {
        if (
          early === null ||
          !(target instanceof HTMLInputElement) ||
          target.id !== searchInputId
        ) {
          return;
        }

        const { text } = early;
        early = null;

        if (text !== "") {
          target.value += text;
          target.dispatchEvent(new InputEvent("input", { bubbles: true }));
        }
      };

      document.addEventListener("keydown", onKeyDown, true);
      document.addEventListener("focusin", onFocusIn, true);

      return () => {
        document.removeEventListener("keydown", onKeyDown, true);
        document.removeEventListener("focusin", onFocusIn, true);
      };
    }
  );
