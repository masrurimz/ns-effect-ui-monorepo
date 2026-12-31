import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { SlidersHorizontal, X } from "lucide";

import { Button } from "#ui/button";

import { LucideIcon } from "../lucide-icon.ts";
import type { FilterDefinition, FilterValue } from "./filter-model.ts";
import { activeCount, appliedTokens, clearFilter } from "./filter-model.ts";

export interface FilterBarOptions<Msg> {
  readonly definitions: readonly FilterDefinition[];
  readonly value: FilterValue;
  readonly label?: string | undefined;
  readonly onOpen: Msg;
  readonly onChange: (value: FilterValue) => Msg;
}

export const FilterBar = <Msg>(
  h: Html.H<Msg>,
  options: FilterBarOptions<Msg>
) => {
  const label = options.label ?? "Filters";
  const count = activeCount(options.definitions, options.value);
  const tokens = appliedTokens(options.definitions, options.value);

  return h.div
    .class("flex min-w-0 flex-row items-center gap-2 overflow-x-auto py-0.5")
    .children(
      Button(h, {
        onPress: options.onOpen,
        size: "pill-sm",
        variant: "outline",
      })
        .attr("aria-label", count === 0 ? label : `${label}, ${count} active`)
        .children(
          LucideIcon(h, { class: "size-4 shrink-0", icon: SlidersHorizontal }),
          h.span.children(label),
          count === 0
            ? null
            : h.span
                .class(
                  "inline-flex min-w-5 items-center justify-center rounded-full bg-brand-soft px-1.5 text-xs text-brand-soft-foreground"
                )
                .children(String(count))
        ),
      ...Arr.map(tokens, (token) =>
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
