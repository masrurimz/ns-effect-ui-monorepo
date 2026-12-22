import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Autocomplete } from "effect/ui/kit";
import { ChevronDown, Search, X } from "lucide";

import { LucideIcon } from "../lucide-icon.ts";
import { cn } from "./cn.ts";

export type AutocompleteParts = Component.Headless.Parts<typeof Autocomplete>;

interface ClassOption {
  readonly class?: string | undefined;
}

const iconButton =
  "grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground transition-colors duration-150 " +
  "hover:bg-accent hover:text-foreground data-[disabled]:pointer-events-none [&_svg]:size-3.5";

const inputGroups = {
  default:
    "min-h-8.5 w-64 rounded-md border border-input bg-background pr-1 shadow-sm " +
    "transition-[border-color,box-shadow] duration-150 " +
    "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/15",
  command: "h-10 w-full border-b pr-2",
} as const;

export const AutocompleteLabel = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete.label(
    h.div.class(
      cn(
        "mb-1.5 cursor-default text-[13px] leading-snug font-medium",
        options.class
      )
    )
  );

export const AutocompleteInputGroup = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption & {
    readonly variant?: keyof typeof inputGroups | undefined;
  } = {}
) =>
  autocomplete.inputGroup(
    h.div.class(
      cn(
        "data-[readonly]:bg-muted flex items-center data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        inputGroups[options.variant ?? "default"],
        options.class
      )
    )
  );

export const AutocompleteSearchIcon = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.span
    .attrs({ "aria-hidden": "true", "data-slot": "autocomplete-search-icon" })
    .class(
      cn(
        "text-muted-foreground ml-3 grid shrink-0 place-items-center [&_svg]:size-3.5",
        options.class
      )
    )
    .children(LucideIcon(h, Search));

export const AutocompleteInput = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete.input(
    h.input.class(
      cn(
        "text-foreground h-8 min-w-0 flex-1 bg-transparent px-3 text-[13px] outline-none",
        "placeholder:text-muted-foreground disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden",
        "[[data-slot=autocomplete-search-icon]+&]:pl-2",
        options.class
      )
    )
  );

export const AutocompleteClear = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete
    .clear({ element: h.button.class(cn(iconButton, options.class)) })
    ?.children(LucideIcon(h, X));

export const AutocompleteTrigger = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete
    .trigger(h.button.class(cn(iconButton, options.class)))
    .children(
      autocomplete
        .icon(h.span.class("grid place-items-center"))
        .children(LucideIcon(h, ChevronDown))
    );

export const AutocompletePositioner = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) => autocomplete.positioner(h.div.class(cn("outline-none", options.class)));

export const AutocompletePopup = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete.popup(
    h.div.class(
      cn(
        "box-border flex max-h-[min(var(--available-height),20rem)] w-[var(--anchor-width)] min-w-48 flex-col",
        "bg-popover text-foreground max-w-[var(--available-width)] overflow-hidden rounded-lg border text-[13px]",
        "shadow-float outline-none",
        "origin-[var(--transform-origin)] transition-[opacity,scale] duration-150",
        "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
        "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        options.class
      )
    )
  );

export const AutocompleteList = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete.list(
    h.div.class(
      cn(
        "min-h-0 flex-1 scroll-py-1 overflow-y-auto p-1 text-[13px] outline-none data-[empty]:p-0",
        options.class
      )
    )
  );

export const AutocompleteItem = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption & { readonly value: string }
) =>
  autocomplete.item({
    element: h.div.class(
      cn(
        "flex min-h-7.5 cursor-default items-center justify-between gap-2 rounded-sm px-2 py-1 leading-snug",
        "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground select-none",
        "data-[disabled]:text-muted-foreground data-[disabled]:opacity-60",
        options.class
      )
    ),
    value: options.value,
  });

export const AutocompleteGroup = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption & { readonly group: string }
) =>
  autocomplete.group({
    element: h.div.key(options.group).class(cn(options.class)),
    group: options.group,
  });

export const AutocompleteGroupLabel = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption & { readonly group: string }
) =>
  autocomplete.groupLabel({
    element: h.div.class(
      cn(
        "text-muted-foreground px-2 pt-1.5 pb-1 text-xs font-medium",
        options.class
      )
    ),
    group: options.group,
  });

export const AutocompleteSeparator = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption & { readonly key?: string | undefined } = {}
) => {
  const element = h.div.class(cn("bg-border -mx-1 my-1 h-px", options.class));

  return autocomplete.separator(
    options.key === undefined ? element : element.key(options.key)
  );
};

export const AutocompleteEmpty = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete.empty(
    h.div.class(
      cn(
        "text-muted-foreground px-3 py-5 text-center text-[13px] empty:hidden",
        options.class
      )
    )
  );

export const AutocompleteStatus = <Msg>(
  h: Html.H<Msg>,
  autocomplete: AutocompleteParts,
  options: ClassOption = {}
) =>
  autocomplete.status(
    h.div.class(
      cn(
        "text-muted-foreground px-3 py-2.5 text-[13px] empty:hidden",
        options.class
      )
    )
  );

export const AutocompletePanel = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div.class(
    cn(
      "bg-popover text-foreground flex max-h-80 w-88 max-w-full flex-col overflow-hidden rounded-lg border shadow-sm",
      options.class
    )
  );

export const AutocompleteShortcut = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.kbd.class(
    cn("text-muted-foreground font-sans text-xs tracking-widest", options.class)
  );
