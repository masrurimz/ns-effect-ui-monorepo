import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Combobox } from "effect/ui/kit";
import { ChevronDown, ChevronsUpDown, Search, X } from "lucide";

import { LucideIcon } from "../lucide-icon.ts";
import { cn } from "./cn.ts";

export type ComboboxParts = Component.Headless.Parts<typeof Combobox>;

interface ClassOption {
  readonly class?: string | undefined;
}

const iconButton =
  "grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground transition-colors duration-150 " +
  "hover:bg-accent hover:text-foreground data-[disabled]:pointer-events-none [&_svg]:size-3.5";

export const ComboboxLabel = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.label(
    h.div.class(
      cn(
        "mb-1.5 cursor-default text-[13px] leading-snug font-medium",
        options.class
      )
    )
  );

export const ComboboxInputGroup = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.inputGroup(
    h.div.class(
      cn(
        "border-input bg-background flex min-h-8.5 w-60 items-center rounded-md border pr-1 shadow-sm",
        "transition-[border-color,box-shadow] duration-150",
        "focus-within:border-ring focus-within:ring-ring/15 focus-within:ring-[3px]",
        "data-[readonly]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        options.class
      )
    )
  );

export const ComboboxInput = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.input(
    h.input.class(
      cn(
        "text-foreground h-8 min-w-0 flex-1 bg-transparent px-3 text-[13px] outline-none",
        "placeholder:text-muted-foreground disabled:cursor-not-allowed",
        "group-data-[slot=combobox-chips]/chips:h-6 group-data-[slot=combobox-chips]/chips:min-w-16",
        "group-data-[slot=combobox-chips]/chips:px-1",
        options.class
      )
    )
  );

export const ComboboxClear = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox
    .clear({ element: h.button.class(cn(iconButton, options.class)) })
    ?.children(LucideIcon(h, X));

export const ComboboxTrigger = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox
    .trigger(h.button.class(cn(iconButton, options.class)))
    .children(
      combobox
        .icon(h.span.class("grid place-items-center"))
        .children(LucideIcon(h, ChevronDown))
    );

export const ComboboxButton = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox
    .trigger(
      h.button.class(
        cn(
          "border-input bg-background inline-flex h-8.5 w-56 items-center justify-between gap-2 rounded-md border",
          "text-foreground pr-2 pl-3 text-start text-[13px] whitespace-nowrap shadow-sm select-none",
          "hover:bg-accent data-[popup-open]:bg-accent transition-colors duration-150",
          "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&_svg]:size-3.5",
          options.class
        )
      )
    )
    .children(
      combobox.value(
        h.span.class(
          "min-w-0 truncate data-[placeholder]:text-muted-foreground"
        )
      ),
      combobox
        .icon(
          h.span.class("grid shrink-0 place-items-center text-muted-foreground")
        )
        .children(LucideIcon(h, ChevronsUpDown))
    );

export const ComboboxChips = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.chips(
    h.div
      .attr("data-slot", "combobox-chips")
      .class(
        cn(
          "group/chips flex min-w-0 flex-1 flex-wrap items-center gap-1 py-1 pl-1",
          options.class
        )
      )
  );

export const ComboboxChip = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly value: string }
) =>
  combobox.chip({
    element: h.div.class(
      cn(
        "bg-secondary inline-flex h-6 cursor-default items-center gap-0.5 rounded-sm pr-0.5 pl-2 text-xs font-medium",
        "text-secondary-foreground focus:bg-brand focus:text-brand-foreground outline-none select-none",
        "data-[disabled]:opacity-60",
        options.class
      )
    ),
    value: options.value,
  });

export const ComboboxChipRemove = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & {
    readonly value: string;
    readonly label?: string | undefined;
  }
) =>
  combobox
    .chipRemove({
      element: h.button
        .attr("aria-label", options.label)
        .class(
          cn(
            "grid size-5 place-items-center rounded-xs text-current opacity-60 transition-opacity duration-150",
            "hover:opacity-100 [&_svg]:size-3",
            options.class
          )
        ),
      value: options.value,
    })
    .children(LucideIcon(h, X));

export const ComboboxPositioner = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) => combobox.positioner(h.div.class(cn("outline-none", options.class)));

export const ComboboxPopup = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.popup(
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

export const ComboboxSearchInput = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly placeholder?: string | undefined } = {}
) =>
  h.div
    .class(
      cn(
        "text-muted-foreground flex shrink-0 items-center border-b pl-3 [&_svg]:size-3.5",
        options.class
      )
    )
    .children(
      LucideIcon(h, Search),
      combobox.input(
        h.input
          .attrs({
            placeholder: options.placeholder,
            "aria-label": options.placeholder,
          })
          .class(
            "h-9 min-w-0 flex-1 bg-transparent px-2 text-[13px] text-foreground outline-none " +
              "placeholder:text-muted-foreground"
          )
      )
    );

export const ComboboxList = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.list(
    h.div.class(
      cn(
        "min-h-0 flex-1 scroll-py-1 overflow-y-auto p-1 outline-none data-[empty]:p-0",
        options.class
      )
    )
  );

export const ComboboxItem = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly value: string }
) =>
  combobox.item({
    element: h.div.class(
      cn(
        "flex min-h-7.5 cursor-default items-center justify-between gap-2 rounded-sm px-2 py-1 leading-snug",
        "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground select-none",
        "data-[disabled]:text-muted-foreground data-[disabled]:opacity-60 data-[selected]:font-medium",
        options.class
      )
    ),
    value: options.value,
  });

export const ComboboxItemIndicator = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly value: string }
) =>
  combobox.itemIndicator({
    element: h.span.class(
      cn(
        "border-brand mr-1.5 mb-0.5 ml-2.5 h-[9px] w-[5px] shrink-0 rotate-45 border-r-[1.5px] border-b-[1.5px]",
        options.class
      )
    ),
    value: options.value,
  });

export const ComboboxGroup = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly group: string }
) =>
  combobox.group({
    element: h.div.key(options.group).class(cn(options.class)),
    group: options.group,
  });

export const ComboboxGroupLabel = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly group: string }
) =>
  combobox.groupLabel({
    element: h.div.class(
      cn(
        "text-muted-foreground px-2 pt-1.5 pb-1 text-xs font-medium",
        options.class
      )
    ),
    group: options.group,
  });

export const ComboboxSeparator = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.separator(
    h.div.class(cn("bg-border -mx-1 my-1 h-px", options.class))
  );

export const ComboboxEmpty = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.empty(
    h.div.class(
      cn(
        "text-muted-foreground px-3 py-5 text-center empty:hidden",
        options.class
      )
    )
  );

export const ComboboxStatus = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption = {}
) =>
  combobox.status(
    h.div.class(
      cn("text-muted-foreground px-3 py-2.5 empty:hidden", options.class)
    )
  );

export const ComboboxSpinner = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.span
    .attr("aria-hidden", "true")
    .class(
      cn(
        "border-muted-foreground mx-1.5 size-3.5 shrink-0 animate-spin rounded-full border-2 border-r-transparent",
        options.class
      )
    );
