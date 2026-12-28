import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

/** Where a step stands: done, the one being worked on, still ahead, or failed. */
export type StepperStatus = "complete" | "current" | "upcoming" | "error"

export type StepperOrientation = "horizontal" | "vertical"

/** The status of the step at `index` (from 0) when `current` is the step being worked on. */
export const stepperStatus = (index: number, current: number): StepperStatus =>
  index < current ? "complete" : index === current ? "current" : "upcoming"

const orientations = {
  horizontal: "flex w-full items-start",
  vertical: "flex flex-col"
} as const

/**
 * The list of steps. Put a `StepperItem` per step in it:
 * `Stepper(h, { orientation: "vertical" }).attr("aria-label", "Checkout").children(...)`.
 */
export const Stepper = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly orientation?: StepperOrientation | undefined } = {}
) => {
  const orientation = options.orientation ?? "horizontal"
  return h.ol
    .class(cn("group/stepper m-0 list-none p-0 text-[13px]", orientations[orientation], options.class))
    .attr("data-orientation", orientation)
}

/** One step. Its status colours the indicator and the line after it. */
export const StepperItem = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly status: StepperStatus }
) =>
  h.li
    .class(cn(
      "group/step relative flex min-w-0 gap-3",
      "group-data-[orientation=horizontal]/stepper:flex-1 group-data-[orientation=horizontal]/stepper:items-start",
      "group-data-[orientation=horizontal]/stepper:last:flex-none",
      "group-data-[orientation=vertical]/stepper:flex-col group-data-[orientation=vertical]/stepper:gap-0",
      "group-data-[orientation=vertical]/stepper:pb-6 group-data-[orientation=vertical]/stepper:last:pb-0",
      options.class
    ))
    .attr("data-status", options.status)

const header =
  "flex min-w-0 shrink-0 items-start gap-2.5 rounded-md text-start outline-none " +
  "focus-visible:ring-3 focus-visible:ring-ring/30"

/** A step's indicator and text, when the step isn't a button. */
export const StepperHeader = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn(header, options.class))

/**
 * A step's indicator and text as a button, for steps people can jump to.
 * Pass `current` so it gets `aria-current="step"`; disable steps that can't be reached yet.
 */
export const StepperTrigger = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly current?: boolean | undefined } = {}
) =>
  h.button
    .class(cn(
      header,
      "-m-1 cursor-pointer p-1 transition-colors duration-fast hover:bg-accent",
      "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
      options.class
    ))
    .attr("type", "button")
    .attr("aria-current", options.current === true ? "step" : undefined)

const check = <Msg>(h: Html.H<Msg>, path: string) =>
  h.el("svg")
    .attrs({
      class: "size-3.5",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "3",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    })
    .children(h.el("path").attr("d", path))

/**
 * The circle: the step's number, a tick once it's complete, a mark when it failed.
 * The current step is filled with the brand colour.
 */
export const StepperIndicator = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly step: number }
) =>
  h.span
    .class(cn(
      "relative grid size-8 shrink-0 place-items-center rounded-full border text-xs font-medium tabular-nums",
      "transition-[background-color,border-color,color,box-shadow] duration-fast",
      "border-border bg-background text-muted-foreground",
      "group-data-[status=complete]/step:border-brand group-data-[status=complete]/step:text-brand",
      "group-data-[status=current]/step:border-brand group-data-[status=current]/step:bg-brand",
      "group-data-[status=current]/step:text-brand-foreground group-data-[status=current]/step:ring-4",
      "group-data-[status=current]/step:ring-brand/15",
      "group-data-[status=error]/step:border-destructive group-data-[status=error]/step:bg-destructive",
      "group-data-[status=error]/step:text-destructive-foreground",
      "[&>[data-mark]]:hidden",
      "group-data-[status=complete]/step:[&>[data-number]]:hidden group-data-[status=complete]/step:[&>[data-mark=complete]]:block",
      "group-data-[status=error]/step:[&>[data-number]]:hidden group-data-[status=error]/step:[&>[data-mark=error]]:block",
      options.class
    ))
    .attr("aria-hidden", "true")
    .children(
      h.span.attr("data-number", "").children(String(options.step)),
      check(h, "M5 12.5l4.5 4.5L19 7.5").attr("data-mark", "complete"),
      check(h, "M12 7v6M12 17h.01").attr("data-mark", "error")
    )

/** The title and description beside the indicator. */
export const StepperText = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn("grid min-w-0 gap-0.5 pt-1.5", options.class))

/** A step's name. It turns red on a step with an error. */
export const StepperTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn(
    "leading-5 font-medium text-foreground group-data-[status=upcoming]/step:text-muted-foreground",
    "group-data-[status=error]/step:text-destructive",
    options.class
  ))

/** One line under the title. */
export const StepperDescription = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn("text-xs leading-4 text-muted-foreground", options.class))

/**
 * The line to the next step, filled once this step is complete. The last
 * step's line is hidden, so every step can have one.
 */
export const StepperSeparator = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span
    .class(cn(
      "block bg-border transition-colors duration-fast group-last/step:hidden",
      "group-data-[status=complete]/step:bg-brand",
      "group-data-[orientation=horizontal]/stepper:mt-4 group-data-[orientation=horizontal]/stepper:h-px",
      "group-data-[orientation=horizontal]/stepper:min-w-6 group-data-[orientation=horizontal]/stepper:flex-1",
      "group-data-[orientation=vertical]/stepper:absolute group-data-[orientation=vertical]/stepper:top-10",
      "group-data-[orientation=vertical]/stepper:bottom-2 group-data-[orientation=vertical]/stepper:left-4",
      "group-data-[orientation=vertical]/stepper:w-px group-data-[orientation=vertical]/stepper:-translate-x-1/2",
      options.class
    ))
    .attr("aria-hidden", "true")

/** In a vertical stepper: what sits under a step's header, lined up with its text. */
export const StepperContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("mt-2 ml-[2.625rem] text-[13px] text-muted-foreground", options.class))
