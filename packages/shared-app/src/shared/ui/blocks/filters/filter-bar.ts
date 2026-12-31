import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { X } from "lucide";

import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import type { FilterDefinition, FilterValue } from "./filter-model.ts";
import { appliedTokens, clearFilter } from "./filter-model.ts";

export interface FilterBarOptions<Msg> {
  readonly definitions: readonly FilterDefinition[];
  readonly value: FilterValue;
  readonly onChange: (value: FilterValue) => Msg;
}

/** The applied filters as removable tokens. Put it beside the `Filters` button. */
export const FilterBar = <Msg>(
  h: Html.H<Msg>,
  options: FilterBarOptions<Msg>
) => {
  const tokens = appliedTokens(options.definitions, options.value);

  return h.div
    .class("flex min-w-0 flex-row items-center gap-2 overflow-x-auto py-0.5")
    .children(
      Arr.map(tokens, (token) =>
        h.span
          .key(token.filterId)
          .class(
            "inline-flex shrink-0 flex-row items-center gap-1 rounded-full bg-brand-soft py-1 pe-1 ps-3 text-sm text-brand-soft-foreground"
          )
          .children(
            token.text,
            Button(h, {
              onPress: options.onChange(
                clearFilter(options.definitions, options.value, token.filterId)
              ),
              size: "icon-sm",
              variant: "ghost",
            })
              .attr("aria-label", `Remove ${token.text}`)
              .children(LucideIcon(h, { class: "size-3.5 shrink-0", icon: X }))
          )
      )
    );
};
