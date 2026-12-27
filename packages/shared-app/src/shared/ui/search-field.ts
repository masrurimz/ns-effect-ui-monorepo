import type { Html } from "effect/ui/html";
import { Search, X } from "lucide";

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
  const input = h.input
    .attr("placeholder", options.label)
    .attr("aria-label", options.label)
    .class(
      "col-start-1 col-span-3 row-start-1 h-12 w-full min-w-0 rounded-[14px] border-0 bg-secondary pl-11 pr-11 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
    )
    .value(options.value)
    .on("input", ({ value }) => options.onInput(value));

  const before = h.div
    .class(
      "pointer-events-none col-start-1 row-start-1 flex h-12 flex-row items-center pl-4"
    )
    .children(LucideIcon(h, Search, "text-muted-foreground size-4 shrink-0"));

  const after =
    options.value === ""
      ? null
      : h.button
          .attr("type", "button")
          .attr("aria-label", "Clear search")
          .class(
            "col-start-3 row-start-1 flex size-12 items-center justify-center rounded-[14px] text-muted-foreground"
          )
          .on("mousedown", ignorePointerEvent, { preventDefault: "always" })
          .on("click", options.onInput(""))
          .children(LucideIcon(h, X, "text-muted-foreground size-4 shrink-0"));

  return h.div
    .class("grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center")
    .children(
      options.id === undefined ? input : input.id(options.id),
      before,
      after
    );
};
