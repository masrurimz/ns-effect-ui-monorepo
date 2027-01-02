import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Combobox } from "effect/ui/kit"
import { ChevronDown, ChevronsUpDown, Search, X } from "lucide"
import { cn } from "#lib/cn"
import { LucideIcon } from "./blocks/lucide-icon.ts"

/** What the `view` closure of the kit's `Combobox` receives. */
export type ComboboxParts = Component.Headless.Parts<typeof Combobox>

interface ClassOption {
  readonly class?: string | undefined
}

const iconButton =
  "grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground transition-colors duration-fast " +
  "hover:bg-accent hover:text-foreground data-[disabled]:pointer-events-none [&_svg]:size-3.5"

const labelSizes = {
  hero: "text-[12.5px] leading-4 font-medium text-muted-foreground group-focus-within/row:text-brand",
  row: "mb-0 text-[12.5px] leading-4 font-medium text-muted-foreground group-focus-within/row:text-brand"
} as const

export type ComboboxLabelSize = keyof typeof labelSizes

/** The text above the input, or above the trigger with `inputInPopup`. */
export const ComboboxLabel = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption & { readonly size?: ComboboxLabelSize | undefined } = {}) =>
  combobox.label(h.div.class(cn("mb-1.5 cursor-default text-sm leading-snug font-semibold", options.size === undefined ? undefined : labelSizes[options.size], options.class)))

const touchGroup = "h-13 min-h-13 w-full rounded-md border-input bg-card px-0 pe-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20"

const touchInput = "h-full px-3 text-base"

const touchItem = "h-auto min-h-9 rounded-sm px-2 py-1.5 text-sm data-[selected]:font-semibold"

const bareGroup = "h-auto min-h-0 w-full border-0 bg-transparent px-0 shadow-none focus-within:border-transparent focus-within:ring-0"

const bareInput = "h-auto min-h-0 px-0 py-0 text-base leading-[22px] font-semibold placeholder:font-normal"

/** The bordered box around the input and its buttons. The popup is placed against it. */
export const ComboboxInputGroup = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption & { readonly size?: "touch" | "bare" | "sheet-search" | undefined } = {}) =>
  combobox.inputGroup(
    h.div.class(cn(
      "flex min-h-9.5 w-60 items-center rounded-md border border-input bg-card pr-1",
      "transition-[border-color,box-shadow] duration-fast",
      "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20",
      "has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:focus-within:ring-destructive/20",
      "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[readonly]:bg-muted",
      options.size === "touch" ? touchGroup : options.size === "bare" ? bareGroup : options.size === "sheet-search" ? "h-11.5 min-h-11.5 w-full rounded-search border-transparent bg-background pe-3.5 shadow-none focus-within:border-transparent focus-within:ring-1 focus-within:ring-ring/60" : undefined,
      options.class
    ))
  )

/** The text input. Chain `.attr("placeholder", ...)` and an `aria-label` when there is no label. */
export const ComboboxInput = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption & { readonly size?: "touch" | "bare" | "sheet-search" | undefined } = {}) =>
  combobox.input(
    h.input.class(cn(
      "h-9 min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none",
      "placeholder:text-muted-foreground disabled:cursor-not-allowed",
      "group-data-[slot=combobox-chips]/chips:h-6 group-data-[slot=combobox-chips]/chips:min-w-16",
      "group-data-[slot=combobox-chips]/chips:px-1",
      options.size === "touch" ? touchInput : options.size === "bare" ? bareInput : options.size === "sheet-search" ? "h-full rounded-none border-0 border-transparent px-0 text-base leading-5" : undefined,
      options.class
    ))
  )

/** The button that clears the text and the value. `undefined` while there is nothing to clear. */
export const ComboboxClear = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.clear({ element: h.button.class(cn(iconButton, options.class)) })?.children(
    LucideIcon(h, { icon: X })
  )

/** The chevron button at the end of the input group. */
export const ComboboxTrigger = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.trigger(h.button.class(cn(iconButton, options.class))).children(
    combobox.icon(h.span.class("grid place-items-center")).children(LucideIcon(h, { icon: ChevronDown }))
  )

/** With `inputInPopup`: the button that is the combobox. It shows the selected label and a chevron. */
export const ComboboxButton = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.trigger(
    h.button.class(cn(
      "inline-flex h-9.5 w-56 items-center justify-between gap-2 rounded-md border border-input bg-card",
      "pr-2 pl-3 text-start text-sm whitespace-nowrap text-foreground select-none",
      "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 aria-invalid:border-destructive data-[invalid]:border-destructive",
      "transition-colors duration-fast hover:bg-accent data-[popup-open]:bg-accent",
      "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&_svg]:size-3.5",
      options.class
    ))
  ).children(
    combobox.value(h.span.class("min-w-0 truncate data-[placeholder]:text-muted-foreground")),
    combobox.icon(h.span.class("grid shrink-0 place-items-center text-muted-foreground")).children(
      LucideIcon(h, { icon: ChevronsUpDown })
    )
  )

/** With `multiple`: the row of chips, with the input as its last child. Goes inside the input group. */
export const ComboboxChips = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.chips(
    h.div.attr("data-slot", "combobox-chips").class(
      cn("group/chips flex min-w-0 flex-1 flex-wrap items-center gap-1 py-1 pl-1", options.class)
    )
  )

/** One selected value. Put its label and a `ComboboxChipRemove` inside. */
export const ComboboxChip = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly value: string }
) =>
  combobox.chip({
    element: h.div.class(cn(
      "inline-flex h-6 cursor-default items-center gap-0.5 rounded-sm bg-secondary pr-0.5 pl-2 text-xs font-medium",
      "text-secondary-foreground outline-none select-none focus:bg-brand focus:text-brand-foreground",
      "data-[disabled]:opacity-60",
      options.class
    )),
    value: options.value
  })

export const ComboboxChipRemove = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly value: string; readonly label?: string | undefined }
) =>
  combobox.chipRemove({
    element: h.button
      .attr("aria-label", options.label)
      .class(cn(
        "grid size-5 place-items-center rounded-xs text-current opacity-60 transition-opacity duration-fast",
        "hover:opacity-100 [&_svg]:size-3",
        options.class
      )),
    value: options.value
  }).children(LucideIcon(h, { icon: X }))

/** The element the kit places, in the top layer. Put `ComboboxPopup` inside. */
export const ComboboxPositioner = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.positioner(h.div.class(cn("outline-none", options.class)))

/** The box under the input: as wide as the input group, at most 20rem tall. */
export const ComboboxPopup = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.popup(
    h.div.class(cn(
      "box-border flex max-h-[min(var(--available-height),20rem)] w-[var(--anchor-width)] min-w-48 flex-col",
      "max-w-[var(--available-width)] overflow-hidden rounded-xl border bg-popover text-sm text-foreground",
      "shadow-float ring-1 ring-border/60 outline-none",
      "origin-[var(--transform-origin)] transition-[opacity,scale] duration-grow ease-grow",
      "data-[starting-style]:scale-90 data-[starting-style]:opacity-0",
      "data-[ending-style]:scale-90 data-[ending-style]:opacity-0 data-[ending-style]:duration-fast",
      options.class
    ))
  )

/** With `inputInPopup`: the search row at the top of the popup, holding the input. */
export const ComboboxSearchInput = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly placeholder?: string | undefined } = {}
) =>
  h.div.class(cn("flex shrink-0 items-center border-b pl-3 text-muted-foreground [&_svg]:size-3.5", options.class))
    .children(
      LucideIcon(h, { icon: Search }),
      combobox.input(
        h.input
          .attrs({ placeholder: options.placeholder, "aria-label": options.placeholder })
          .class(
            "h-9 min-w-0 flex-1 bg-transparent px-2 text-sm text-foreground outline-none " +
              "placeholder:text-muted-foreground"
          )
      )
    )

/** The scrolling list of options. */
export const ComboboxList = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption & { readonly size?: "sheet" | undefined } = {}) =>
  combobox.list(
    h.div.class(cn("min-h-0 flex-1 scroll-py-1.5 overflow-y-auto p-1.5 outline-none data-[empty]:p-0", options.size === "sheet" ? "p-0" : undefined, options.class))
  )

/** One option. Put its label and a `ComboboxItemIndicator` inside. */
export const ComboboxItem = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly size?: "touch" | "sheet" | undefined; readonly value: string }
) =>
  combobox.item({
    element: h.div.class(cn(
      "flex min-h-7.5 cursor-default items-center justify-between gap-2 rounded-sm px-2 py-1 leading-snug",
      "select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
      "data-[selected]:font-medium data-[disabled]:text-muted-foreground data-[disabled]:opacity-60",
      options.size === "touch" ? touchItem : options.size === "sheet" ? "min-h-14 gap-3 rounded-option-row px-3 py-[9px] text-option-title data-[selected]:bg-brand-soft data-[selected]:text-brand-soft-foreground" : undefined,
      options.class
    )),
    value: options.value
  })

/** The tick of a selected option. `undefined` for the others. */
export const ComboboxItemIndicator = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly value: string }
) =>
  combobox.itemIndicator({
    element: h.span.class(cn(
      "mr-1.5 mb-0.5 ml-2.5 h-[9px] w-[5px] shrink-0 rotate-45 border-r-[1.5px] border-b-[1.5px] border-brand",
      options.class
    )),
    value: options.value
  })

/** A run of options under a `ComboboxGroupLabel`. `group` is the `group` of the items inside. */
export const ComboboxGroup = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly group: string }
) => combobox.group({ element: h.div.key(options.group).class(cn(options.class)), group: options.group })

export const ComboboxGroupLabel = <Msg>(
  h: Html.H<Msg>,
  combobox: ComboboxParts,
  options: ClassOption & { readonly group: string; readonly size?: "sheet" | undefined }
) =>
  combobox.groupLabel({
    element: h.div.class(cn("px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground", options.size === "sheet" ? "px-3 pt-3 pb-1 text-label" : undefined, options.class)),
    group: options.group
  })

export const ComboboxSeparator = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.separator(h.div.class(cn("-mx-1 my-1 h-px bg-border", options.class)))

/** The message shown while no option matches. Its children are dropped while there are options. */
export const ComboboxEmpty = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.empty(h.div.class(cn("px-3 py-5 text-center text-muted-foreground empty:hidden", options.class)))

/** A live region above the list, for a message such as "Searching…". */
export const ComboboxStatus = <Msg>(h: Html.H<Msg>, combobox: ComboboxParts, options: ClassOption = {}) =>
  combobox.status(h.div.class(cn("px-3 py-2.5 text-muted-foreground empty:hidden", options.class)))

/** A spinner for the input group while results load. */
export const ComboboxSpinner = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.attr("aria-hidden", "true").class(cn(
    "mx-1.5 size-3.5 shrink-0 animate-spin rounded-full border-2 border-muted-foreground border-r-transparent",
    options.class
  ))
