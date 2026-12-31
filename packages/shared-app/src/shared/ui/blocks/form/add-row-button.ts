import type { Html } from "effect/ui/html";
import { Plus } from "lucide";

import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";

export interface AddRowButtonOptions<Msg> {
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly label: string;
  readonly onPress: Msg;
}

/** A quiet "+ label" affordance under a card: plus icon and brand text, 44px tall, no card of its own. */
export const AddRowButton = <Msg>(
  h: Html.H<Msg>,
  options: AddRowButtonOptions<Msg>
) => {
  const button = Button(h, {
    onPress: options.onPress,
    props: { disabled: options.disabled ?? false },
    size: "add-row",
    variant: "brand-text",
  }).children(
    LucideIcon(h, { class: "size-4 shrink-0", icon: Plus }),
    options.label
  );

  return options.id === undefined ? button : button.id(options.id);
};
