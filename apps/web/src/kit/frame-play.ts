import * as Arr from "effect/Array";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

import type { PlayStep } from "./kit-page.ts";

export class PlayTargetNotFoundError extends Schema.TaggedError<
  PlayTargetNotFoundError,
  { readonly brand: unique symbol }
>()("PlayTargetNotFoundError", { step: Schema.String }) {}

const collapse = (text: string): string =>
  Str.trim(Str.replace(Str.replaceAll(text, "\u00A0", " "), /\s+/gu, " "));

const accessibleName = (element: Element): string => {
  const labelledBy = element.getAttribute("aria-labelledby");

  if (labelledBy !== null && labelledBy !== "") {
    const parts: string[] = [];

    for (const id of Str.split(labelledBy, /\s+/u)) {
      const label = element.ownerDocument.querySelector(`#${CSS.escape(id)}`);

      if (label !== null) {
        parts.push(collapse(label.textContent ?? ""));
      }
    }

    if (parts.length > 0) {
      return collapse(Arr.join(parts, " "));
    }
  }

  const labelled = element.getAttribute("aria-label");

  if (labelled !== null && labelled !== "") {
    return collapse(labelled);
  }

  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  ) {
    const { id } = element;

    if (id !== "") {
      const label = element.ownerDocument.querySelector(
        `label[for="${CSS.escape(id)}"]`
      );

      if (label !== null) {
        return collapse(label.textContent ?? "");
      }
    }

    if (element instanceof HTMLInputElement && element.placeholder !== "") {
      return collapse(element.placeholder);
    }
  }

  return collapse(element.textContent ?? "");
};

const isVisible = (element: Element): boolean => {
  let current: Element | null = element;

  while (current !== null) {
    if (!(current instanceof HTMLElement)) {
      return false;
    }

    const style = getComputedStyle(current);

    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse"
    ) {
      return false;
    }

    current = current.parentElement;
  }

  if (element instanceof HTMLElement) {
    return element.getClientRects().length > 0;
  }

  return false;
};

const isEnabled = (element: Element): boolean => {
  if (element.getAttribute("aria-disabled") === "true") {
    return false;
  }

  if (
    element instanceof HTMLButtonElement ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLOptionElement
  ) {
    return !element.disabled;
  }

  return true;
};

const isEditable = (element: Element): boolean =>
  element instanceof HTMLInputElement ||
  element instanceof HTMLTextAreaElement ||
  element instanceof HTMLSelectElement ||
  (element instanceof HTMLElement && element.isContentEditable);

const clickableRoles = {
  button: true,
  checkbox: true,
  link: true,
  menuitem: true,
  menuitemcheckbox: true,
  menuitemradio: true,
  option: true,
  radio: true,
  switch: true,
  tab: true,
  treeitem: true,
} as const;

const isClickable = (element: HTMLElement): boolean => {
  if (
    element instanceof HTMLButtonElement ||
    element instanceof HTMLAnchorElement ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  ) {
    return true;
  }

  const role = element.getAttribute("role");

  return role !== null && role in clickableRoles;
};

const matches = (name: string, wanted: string, exact: boolean): boolean =>
  exact
    ? name === wanted
    : Str.includes(Str.toLowerCase(name), Str.toLowerCase(wanted));

const findLabelled = (
  root: ParentNode,
  wanted: string,
  exact: boolean
): HTMLElement | null => {
  for (const label of root.querySelectorAll("label")) {
    if (
      !(label instanceof HTMLElement) ||
      !isVisible(label) ||
      !isEnabled(label)
    ) {
      continue;
    }

    if (!matches(collapse(label.textContent ?? ""), wanted, exact)) {
      continue;
    }

    const targetId = label.getAttribute("for");

    if (targetId !== null && targetId !== "") {
      const control = label.ownerDocument.querySelector(
        `#${CSS.escape(targetId)}`
      );

      if (
        control instanceof HTMLElement &&
        isEditable(control) &&
        isVisible(control) &&
        isEnabled(control)
      ) {
        return control;
      }
    }

    const control = label.querySelector("input, textarea, select");

    if (
      control instanceof HTMLElement &&
      isVisible(control) &&
      isEnabled(control)
    ) {
      return control;
    }
  }

  return null;
};

const findCandidate = (
  root: ParentNode,
  wanted: string,
  exact: boolean,
  fill: boolean
): HTMLElement | null => {
  for (const candidate of Arr.reverse(root.querySelectorAll("*"))) {
    if (!(candidate instanceof HTMLElement)) {
      continue;
    }

    if (fill ? !isEditable(candidate) : !isClickable(candidate)) {
      continue;
    }

    if (!isVisible(candidate) || !isEnabled(candidate)) {
      continue;
    }

    if (matches(accessibleName(candidate), wanted, exact)) {
      return candidate;
    }
  }

  return fill ? findLabelled(root, wanted, exact) : null;
};

const findTarget = (
  root: ParentNode,
  wanted: string,
  fill: boolean
): HTMLElement | null =>
  findCandidate(root, wanted, true, fill) ??
  findCandidate(root, wanted, false, fill);

const setValue = (element: HTMLElement, value: string): void => {
  if (element instanceof HTMLInputElement) {
    element.focus();
    element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));

    return;
  }

  if (element instanceof HTMLTextAreaElement) {
    element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));

    return;
  }

  if (element instanceof HTMLSelectElement) {
    element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));

    return;
  }

  if (element.isContentEditable) {
    element.focus();
    element.textContent = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }
};

const describe = (step: PlayStep): string =>
  "click" in step ? `click "${step.click}"` : `fill "${step.fill}"`;

const markFailed = (text: string): void => {
  document.documentElement.dataset.kitPlay = "failed";
  document.documentElement.dataset.kitPlayStep = text;
};

const markDone = (): void => {
  document.documentElement.dataset.kitPlay = "done";
  delete document.documentElement.dataset.kitPlayStep;
};

const failedText = (cause: Cause.Cause<PlayTargetNotFoundError>): string =>
  Option.match(Cause.findErrorOption(cause), {
    onNone: () => "step failed",
    onSome: (error) => error.step,
  });

/** Runs play steps against a live frame, waiting up to 5 seconds per step. */
export const runPlaySteps = Effect.fn("runPlaySteps")(
  function* playSteps(
    steps: readonly PlayStep[],
    root: ParentNode = document
  ): Effect.fn.Return<void, PlayTargetNotFoundError> {
    for (const [index, step] of steps.entries()) {
      const text = `step ${index + 1} (${describe(step)}) not found after 5 seconds`;
      const wanted = "click" in step ? step.click : step.fill;
      const fill = "fill" in step;

      const attempt = Effect.sync(() => findTarget(root, wanted, fill)).pipe(
        Effect.filterOrFail(
          (target): target is HTMLElement => target !== null,
          () => new PlayTargetNotFoundError({ step: text })
        )
      );

      const target = yield* attempt.pipe(
        Effect.retry(
          Schedule.max([
            Schedule.spaced("50 millis"),
            Schedule.during("5 seconds"),
          ])
        ),
        Effect.timeoutOrElse({
          duration: "5 seconds",
          orElse: () =>
            Effect.fail(new PlayTargetNotFoundError({ step: text })),
        })
      );

      if ("click" in step) {
        target.click();
      } else {
        setValue(target, step.value);
      }
    }

    yield* Effect.sync(markDone);
  },
  Effect.onError((cause) => {
    const text = failedText(cause);

    return Effect.sync(() => {
      markFailed(text);
    }).pipe(Effect.andThen(Effect.logError(`kit frame play: ${text}`)));
  })
);
