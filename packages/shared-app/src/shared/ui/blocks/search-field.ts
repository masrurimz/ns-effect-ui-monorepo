import type { Html } from "effect/ui/html";
import { Search, X } from "lucide";

import { Button } from "#ui/button";
import { Input, InputGroup, InputIcon } from "#ui/input";

import { LucideIcon } from "./lucide-icon.ts";

const ignorePointerEvent = (_payload: Html.PointerPayload): undefined =>
  undefined;

export interface SearchFieldOptions<Msg> {
  readonly id?: string | undefined;
  readonly label: string;
  readonly onInput: (value: string) => Msg;
  readonly value: string;
}

export const SearchField = <Msg>(
  h: Html.H<Msg>,
  options: SearchFieldOptions<Msg>
) => {
  const input = Input(h, {
    onUpdate: ({ value }) => options.onInput(value),
    props: { value: options.value },
    size: "grouped",
  }).attrs({
    "aria-label": options.label,
    placeholder: options.label,
  });

  const clear =
    options.value === ""
      ? null
      : Button(h, {
          onPress: options.onInput(""),
          size: "touch-icon",
          variant: "ghost",
        })
          .attr("aria-label", "Clear search")
          .on("mousedown", ignorePointerEvent, { preventDefault: "always" })
          .children(LucideIcon(h, { class: "size-4 shrink-0", icon: X }));

  return InputGroup(h, { size: "touch" }).children(
    InputIcon(h).children(
      LucideIcon(h, { class: "size-4 shrink-0", icon: Search })
    ),
    options.id === undefined ? input : input.id(options.id),
    clear
  );
};
