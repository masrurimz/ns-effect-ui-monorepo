import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { RadioGroup } from "effect/ui/kit"
import { cn } from "#lib/cn"

type RadioGroupParts = Component.Headless.Parts<typeof RadioGroup>

interface ClassOption {
  readonly class?: string | undefined
}

const sizes = {
  sm: "[&_svg]:size-4",
  default: "[&_svg]:size-5",
  lg: "[&_svg]:size-7"
} as const

export type RatingSize = keyof typeof sizes

const starPath =
  "M12 2.75l2.83 5.73 6.32.92-4.57 4.46 1.08 6.3L12 17.18l-5.66 2.98 1.08-6.3-4.57-4.46 6.32-.92L12 2.75z"

const star = <Msg>(h: Html.H<Msg>) =>
  h.el("svg")
    .attrs({
      viewBox: "0 0 24 24",
      fill: "currentColor",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    })
    .children(h.el("path").attr("d", starPath))

/** The `items` for a rating's `RadioGroup`: `"1"` up to `max`. */
export const ratingItems = (max = 5): ReadonlyArray<{ readonly value: string }> =>
  Array.from({ length: max }, (_, index) => ({ value: String(index + 1) }))

/**
 * The kit's `RadioGroup` root as a row of stars. Arrow keys move and pick,
 * and hovering previews a rating unless the group is disabled or read-only.
 */
export const RatingRoot = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly size?: RatingSize | undefined } = {}
) =>
  radioGroup.root(
    h.div.class(cn(
      "inline-flex items-center gap-0.5 data-[disabled]:opacity-50",
      "[&:not([data-disabled],[data-readonly]):has(>[role=radio]:hover)>[role=radio]]:text-brand",
      "[&:not([data-disabled],[data-readonly])>[role=radio]:hover~[role=radio]]:text-muted-foreground/25",
      sizes[options.size ?? "default"],
      options.class
    ))
  )

/**
 * One star, a radio of the group. Pass the group's current rating so the
 * stars up to it are filled: `RatingStar(h, radioGroup, { value: "3", rating: 4 })`.
 */
export const RatingStar = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly value: string; readonly rating: number | null; readonly label?: string | undefined }
) =>
  radioGroup.radio({
    element: h.button.class(cn(
      "inline-grid cursor-pointer place-items-center rounded-xs p-0.5 text-muted-foreground/25 outline-none",
      "transition-[color,scale] duration-fast focus-visible:ring-2 focus-visible:ring-ring/50",
      "data-[filled]:text-brand active:scale-90",
      "data-[disabled]:cursor-not-allowed data-[readonly]:cursor-default data-[readonly]:active:scale-100",
      options.class
    )),
    value: options.value
  })
    .attr("data-filled", options.rating !== null && Number(options.value) <= options.rating ? "" : undefined)
    .attr("aria-label", options.label ?? (options.value === "1" ? "1 star" : `${options.value} stars`))
    .children(star(h))

/**
 * A rating to look at, not to set: `value` can be fractional, and each star
 * fills to its share of it. Screen readers hear "4.5 out of 5".
 */
export const RatingDisplay = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly value: number
    readonly max?: number | undefined
    readonly size?: RatingSize | undefined
  }
) => {
  const max = options.max ?? 5
  return h.span
    .class(cn("inline-flex items-center gap-1", sizes[options.size ?? "default"], options.class))
    .attrs({ role: "img", "aria-label": `${options.value} out of ${max}` })
    .children(
      Array.from({ length: max }, (_, index) => {
        const share = Math.min(1, Math.max(0, options.value - index))
        return h.span.class("relative inline-grid text-muted-foreground/25").children(
          star(h),
          share > 0 &&
            h.span
              .class("absolute inset-y-0 left-0 grid overflow-hidden text-brand")
              .style({ width: `${share * 100}%` })
              .children(star(h))
        )
      })
    )
}

/** Text beside the stars: the value, a word for it, or a count of reviews. */
export const RatingLabel = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn("ml-1.5 text-[13px] text-muted-foreground tabular-nums", options.class))
