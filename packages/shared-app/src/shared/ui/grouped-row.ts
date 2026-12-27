import type { Html } from "effect/ui/html";

import { Separator } from "./effectcn/index.ts";

export const groupedRowClass =
  "mx-1.5 flex min-w-0 flex-row items-center justify-between gap-3 rounded-[8px] px-[14px] hover:bg-accent/60 active:bg-accent";

export const groupedSeparatorInsetPx = 20;

export const sheetCardClass =
  "flex flex-col overflow-hidden rounded-lg bg-card text-card-foreground";

export const popoverOptionRowClass =
  "min-h-9 h-9 px-2 py-0 text-sm rounded-md data-[selected]:font-semibold";

export const GroupedSeparator = <Msg>(h: Html.H<Msg>) =>
  h.div
    .attr("data-row-separator", "")
    .style({ marginLeft: `${groupedSeparatorInsetPx}px` })
    .children(Separator(h));

export interface SheetOptionRowOptions<Msg> {
  readonly ariaLabel: string;
  readonly class?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly id?: string | undefined;
  readonly onPicked?: Msg | undefined;
  readonly selected: boolean;
}

export const SheetOptionRow = <Msg>(
  h: Html.H<Msg>,
  options: SheetOptionRowOptions<Msg>
) => {
  let rowClass =
    "flex min-h-[52px] w-full min-w-0 flex-row items-center gap-3 rounded-[14px] px-4 text-left text-base text-foreground transition-colors duration-150 hover:bg-accent active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

  if (options.disabled === true) {
    rowClass = `${rowClass} opacity-50`;
  } else if (options.selected) {
    rowClass = `${rowClass} bg-secondary font-semibold`;
  }

  if (options.class !== undefined) {
    rowClass = `${rowClass} ${options.class}`;
  }

  const row = h.button
    .attr("type", "button")
    .attr("role", "option")
    .attr("aria-selected", options.selected ? "true" : "false")
    .attr("aria-label", options.ariaLabel);

  if (options.disabled === true) {
    row.attr("aria-disabled", "true");
  }

  const picked =
    options.disabled === true || options.onPicked === undefined
      ? row.class(rowClass)
      : row.class(rowClass).on("click", options.onPicked);

  return options.id === undefined ? picked : picked.id(options.id);
};
