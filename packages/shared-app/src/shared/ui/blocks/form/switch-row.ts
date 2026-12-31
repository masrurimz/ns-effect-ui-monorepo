import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Switch } from "#ui/switch";

import { RowText } from "../page.ts";

export interface SwitchRowOptions<Msg> {
  readonly checked: boolean;
  /** The second line under the label, when the setting needs one. */
  readonly description?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly label: string;
  readonly leading?: View.Content<Msg> | undefined;
  readonly name?: string | undefined;
  readonly onToggle: (checked: boolean) => Msg;
}

/**
 * A setting row: label and optional second line, the switch at the end, and
 * the whole row toggles because the row is the switch's label. This is the
 * row the look, alerts and account settings draw by hand today.
 */
export const SwitchRow = <Msg>(
  h: Html.H<Msg>,
  options: SwitchRowOptions<Msg>
) => {
  const name = options.name ?? options.id;

  const control = Switch(h, {
    onToggle: ({ checked }) => options.onToggle(checked),
    props: {
      checked: options.checked,
      disabled: options.disabled,
      name,
    },
  }).attr("aria-label", options.label);

  return h.label
    .class(
      "flex min-h-15 min-w-0 flex-row flex-wrap items-center gap-3 px-4 py-2 select-none " +
        "has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:opacity-60"
    )
    .children(
      options.leading ?? null,
      RowText(h, {
        detail: options.description ?? null,
        title: options.label,
      }),
      h.div
        .class("flex min-h-11 shrink-0 items-center")
        .children(options.id === undefined ? control : control.id(options.id))
    );
};
