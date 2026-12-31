import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { RadioGroup } from "effect/ui/kit"
import { cn } from "#lib/cn"

type RadioGroupParts = Component.Headless.Parts<typeof RadioGroup>

interface ClassOption {
  readonly class?: string | undefined
}

const orientations = {
  vertical: "grid gap-2.5",
  horizontal: "flex flex-wrap items-center gap-x-5 gap-y-2",
  tiles: "grid grid-cols-3 gap-1.5 sm:grid-cols-6",
  hues: "flex flex-row items-center gap-1.5",
  segments: "flex min-w-0 rounded-[12px] bg-track p-[3px]"
} as const

/** The group. The arrow keys move and pick in both layouts. */
export const RadioGroupRoot = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly orientation?: keyof typeof orientations | undefined } = {}
) =>
  radioGroup.root(
    h.div.class(cn("group/radio-group min-w-0", orientations[options.orientation ?? "vertical"], options.class))
  )

const radioVariants = {
  dot: "inline-grid size-4 shrink-0 place-items-center rounded-full border border-input bg-background p-0 shadow-sm " +
    "transition-colors duration-fast hover:border-muted-foreground data-[checked]:border-brand",
  tile: "flex min-h-19 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border-2 " +
    "border-transparent bg-transparent p-2 text-xs font-semibold text-foreground transition-colors duration-fast " +
    "hover:bg-accent data-[checked]:border-brand",
  hue: "grid size-9 shrink-0 cursor-pointer place-items-center rounded-[12px] bg-transparent p-[5px] transition-colors duration-fast hover:bg-accent focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 data-[checked]:bg-brand-soft",
  segment:
    "flex min-h-[34px] min-w-0 flex-1 items-center justify-center rounded-[9px] px-1 py-[7px] text-center text-sm leading-5 font-medium text-muted-foreground transition-colors duration-fast hover:text-foreground focus-visible:outline-none data-[checked]:bg-brand-soft data-[checked]:font-semibold data-[checked]:text-brand-soft-foreground"
} as const

/**
 * One radio, for the `value` of an entry in the group's `items` prop. Put its
 * indicator in it: `RadioGroupRadio(h, radioGroup, { value }).children(RadioGroupIndicator(h, radioGroup, { value }))`.
 */
export const RadioGroupRadio = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly value: string; readonly variant?: keyof typeof radioVariants | undefined }
) =>
  radioGroup.radio({
    element: h.button.class(cn(
      radioVariants[options.variant ?? "dot"],
      "data-[readonly]:cursor-default data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 " +
        "group-aria-[invalid=true]/radio-group:border-destructive",
      options.class
    )),
    value: options.value
  })

/** The dot. The kit keeps it mounted for one transition after its radio is unchecked, so it scales out. */
export const RadioGroupIndicator = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly value: string }
) =>
  radioGroup.indicator({
    element: h.span.class(cn(
      "size-2 rounded-full bg-brand transition-[scale] duration-fast " +
        "data-[starting-style]:scale-0 data-[ending-style]:scale-0",
      options.class
    )),
    value: options.value
  })

/** The group's name. Give it an `id` and point the root's `aria-labelledby` at it. */
export const RadioGroupLegend = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("text-[13px] leading-5 font-medium", options.class))

/** A label for one radio: around it, or beside it with `for`. It dims with a disabled radio inside it. */
export const RadioGroupLabel = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.label.class(cn(
    "inline-flex cursor-pointer items-center gap-2 text-[13px] leading-4 select-none " +
      "has-[[data-disabled]]:cursor-not-allowed has-[[data-disabled]]:text-muted-foreground",
    options.class
  ))
