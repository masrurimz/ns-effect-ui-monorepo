import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

// Each rule also reaches a button one level down, so a menu's wrapper around its trigger joins in too.
const orientations = {
  horizontal:
    "flex-row [&>*:not(:first-child)]:rounded-l-none [&>*:not(:first-child)>button]:rounded-l-none " +
    "[&>*:not(:last-child)]:rounded-r-none [&>*:not(:last-child)>button]:rounded-r-none " +
    "[&>*:not(:first-child)]:border-l-0 [&>*:not(:first-child)>button]:border-l-0",
  vertical:
    "flex-col [&>*:not(:first-child)]:rounded-t-none [&>*:not(:first-child)>button]:rounded-t-none " +
    "[&>*:not(:last-child)]:rounded-b-none [&>*:not(:last-child)>button]:rounded-b-none " +
    "[&>*:not(:first-child)]:border-t-0 [&>*:not(:first-child)>button]:border-t-0"
} as const

export type ButtonGroupOrientation = keyof typeof orientations

export type ButtonGroupVariant = "joined" | "glass"

/**
 * Joins the buttons, inputs and text inside it into one control: only the outer
 * corners stay round, and neighbours share a border. Give it a `label`:
 * `ButtonGroup(h, { label: "Text style" }).children(Button(h, ...), Button(h, ...))`.
 * With `variant: "glass"` the buttons keep their own corners with a gap inside
 * one glass surface, for a Back and a filled submit floating over the page.
 */
export const ButtonGroup = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly orientation?: ButtonGroupOrientation | undefined
    readonly label?: string | undefined
    readonly variant?: ButtonGroupVariant | undefined
  } = {}
) =>
  h.div
    .attrs({
      role: "group",
      "aria-label": options.label,
      "data-orientation": options.orientation ?? "horizontal"
    })
    .class(cn(
      "flex w-fit *:focus-visible:relative *:focus-visible:z-10 [&>*>button:focus-visible]:relative",
      "[&>*>button:focus-visible]:z-10 [&>*:has(>button)]:flex",
      options.variant === "glass"
        ? "glass items-center gap-1 rounded-[30px] p-1 squircle"
        : cn(
            "items-stretch",
            orientations[options.orientation ?? "horizontal"]
          ),
      options.class
    ))

/**
 * A thin line between two filled buttons, which have no border to share.
 * In a vertical group pass `orientation: "vertical"` to the group and `"horizontal"` here.
 */
export const ButtonGroupSeparator = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly orientation?: "vertical" | "horizontal" | undefined } = {}
) => {
  const orientation = options.orientation ?? "vertical"
  return h.div
    .attrs({ role: "separator", "aria-orientation": orientation })
    .class(cn(
      "shrink-0 self-stretch bg-border",
      orientation === "vertical" ? "w-px" : "h-px",
      options.class
    ))
}

/** A box of muted text in the group, such as a label, a unit or a protocol. */
export const ButtonGroupText = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn(
    "inline-flex items-center gap-1.5 rounded-md border border-input bg-muted px-3 text-[13px] whitespace-nowrap",
    "text-muted-foreground shadow-sm [&_svg]:size-[15px]",
    options.class
  ))
