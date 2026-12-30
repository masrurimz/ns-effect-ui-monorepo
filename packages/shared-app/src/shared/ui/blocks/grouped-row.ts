import type { Html } from "effect/ui/html";

import { Button } from "#ui/button";
import { Separator } from "#ui/separator";

export const GroupedSeparator = <Msg>(h: Html.H<Msg>) =>
  h.div.attr("data-row-separator", "").class("ms-5").children(Separator(h));

export interface SheetOptionRowOptions<Msg> {
  readonly ariaLabel: string;
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly onPicked?: Msg | undefined;
  readonly selected: boolean;
}

export const SheetOptionRow = <Msg>(
  h: Html.H<Msg>,
  options: SheetOptionRowOptions<Msg>
) => {
  const disabled = options.disabled === true;

  const row = Button(h, {
    onPress:
      disabled || options.onPicked === undefined ? undefined : options.onPicked,
    props: disabled ? { disabled: true } : undefined,
    size: "touch-option",
    variant: "option",
  })
    .attr("role", "option")
    .attr("aria-selected", options.selected ? "true" : "false")
    .attr("aria-label", options.ariaLabel)
    .attr("data-selected", options.selected ? "" : undefined)
    .attr("aria-disabled", disabled ? "true" : undefined);

  return options.id === undefined ? row : row.id(options.id);
};
