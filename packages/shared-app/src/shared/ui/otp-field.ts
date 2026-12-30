import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { InputElement, OTPField } from "effect/ui/kit"
import { cn } from "#lib/cn"

/** What the kit's `OTPField` hands its `view` closure. */
export type OTPFieldParts = Component.Headless.Parts<typeof OTPField>

interface ClassOption {
  readonly class?: string | undefined
}

const sizes = {
  default: "h-10 w-9 text-base",
  lg: "h-12 w-11 text-lg",
  code: "h-13 min-w-0 flex-1 text-xl font-bold"
} as const

export type OTPFieldSize = keyof typeof sizes

/**
 * The row of slots. Name it with `aria-label`, or with a `<label for>` that
 * points at the kit's `id` prop. In a `Field`, pass `element: field.group(h.div)`.
 */
export const OTPFieldRoot = <Msg>(
  h: Html.H<Msg>,
  otpField: OTPFieldParts,
  options: ClassOption & { readonly element?: ReturnType<Html.H<Msg>["div"]["attr"]> | undefined } = {}
) => otpField.root((options.element ?? h.div).class(cn("group flex w-full items-center gap-2", options.class)))

/** A few slots that belong together, with an `OTPFieldSeparator` between two groups. */
export const OTPFieldGroup = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("flex flex-1 items-center gap-2", options.class))

/** One slot. `index` is its place in the code, from 0. In a `Field`, pass `element: field.member(h.input)`. Pass `length` to name the slot, such as "Digit 1 of 6". */
export const OTPFieldInput = <Msg>(
  h: Html.H<Msg>,
  otpField: OTPFieldParts,
  options: ClassOption & {
    readonly index: number
    readonly length?: number | undefined
    readonly size?: OTPFieldSize | undefined
    readonly element?: InputElement<Msg> | undefined
  }
) => {
  const styled = (options.element ?? h.input).class(cn(
      "rounded-md border border-input bg-card p-0 text-center font-medium text-foreground caret-brand tabular-nums outline-none",
      "transition-[border-color,box-shadow,background-color] duration-fast focus:border-ring focus:ring-3 focus:ring-ring/20",
      "data-[filled]:border-transparent data-[filled]:bg-brand-soft data-[filled]:text-brand-soft-foreground",
      "aria-invalid:border-destructive aria-invalid:bg-destructive/10 aria-invalid:text-destructive aria-invalid:focus:ring-destructive/20",
      "data-[invalid]:border-destructive data-[invalid]:bg-destructive/10 data-[invalid]:text-destructive",
      "group-aria-[invalid=true]:border-destructive group-aria-[invalid=true]:bg-destructive/10 group-aria-[invalid=true]:text-destructive",
      "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[readonly]:bg-muted",
      sizes[options.size ?? "default"],
      options.class
  ))
  const element =
    options.length === undefined
      ? styled
      : styled.attr("aria-label", `Digit ${options.index + 1} of ${options.length}`)
  return otpField.input({ element, index: options.index })
}

/** A dash between two groups of slots. */
export const OTPFieldSeparator = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn("h-0.5 w-3 rounded-full bg-input", options.class)).attr("aria-hidden", "true")
