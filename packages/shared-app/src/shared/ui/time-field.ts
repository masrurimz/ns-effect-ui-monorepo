import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { TimeField } from "effect/ui/kit"
import { cn } from "#lib/cn"

/** What the kit's `TimeField` passes to its `view` closure. */
export type TimeFieldParts = Pick<Component.Headless.Parts<typeof TimeField>, "input" | "pattern">

const base = "h-9.5 w-32 min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground " +
  "tabular-nums outline-none transition-[border-color,box-shadow] duration-fast " +
  "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 " +
  "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20 data-[invalid]:border-destructive data-[invalid]:focus-visible:ring-destructive/20 " +
  "data-[readonly]:bg-muted data-[readonly]:shadow-none " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:bg-muted data-[disabled]:opacity-60"

const sizes = {
  default: "",
  sm: "h-8 w-26 px-2 text-xs",
  lg: "h-11 w-38 px-3.5 text-sm",
  touch: "h-13 w-full bg-card px-4 text-base",
  pill: "h-13 w-full rounded-full border-transparent bg-secondary px-3 text-center text-sm font-semibold shadow-none"
} as const

export type TimeFieldSize = keyof typeof sizes

/** The input's classes, for an `<input>` that goes through another part first, such as `field.control`. */
export const timeFieldVariants = (
  options: { readonly size?: TimeFieldSize | undefined; readonly class?: string | undefined } = {}
): string => cn(base, sizes[options.size ?? "default"], options.class)

/**
 * The typed time. Its placeholder is the locale's pattern, such as `hh:mm am`.
 * Inside a `Field`, pass the decorated input as `element`:
 * `TimeFieldInput(h, timeField, { element: field.control(h.input) })`.
 */
export const TimeFieldInput = <Msg>(
  h: Html.H<Msg>,
  timeField: TimeFieldParts,
  options: {
    readonly size?: TimeFieldSize | undefined
    readonly class?: string | undefined
    readonly element?: Html.H<Msg>["input"] | undefined
  } = {}
) =>
  timeField.input((options.element ?? h.input).class(timeFieldVariants(options))).attr(
    "placeholder",
    timeField.pattern
  )
