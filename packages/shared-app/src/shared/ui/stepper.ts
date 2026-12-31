import * as Arr from "effect/Array"
import * as Rec from "effect/Record"
import type { Html } from "effect/ui/html"
import type { IconNode } from "lucide"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

/** Where a step stands: done, the one being worked on, still ahead, or failed. */
export type StepperStatus = "complete" | "current" | "upcoming" | "error"

export type StepperOrientation = "horizontal" | "vertical"

/**
 * How the steps are drawn as one set. `default` is the plain list with a
 * line to the next step. `strip` is one joined rounded card with hairlines
 * between cells, the current cell wider than the rest. `panel` is plain
 * rows with no lines, for a side panel one shade behind the page.
 */
export type StepperLook = "default" | "strip" | "panel"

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
 * A `strip` is always horizontal; a `panel` is rows, so pass `vertical`.
 */
export const Stepper = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly look?: StepperLook | undefined
    readonly orientation?: StepperOrientation | undefined
    readonly scrollable?: boolean | undefined
  } = {}
) => {
  const look = options.look ?? "default"
  const orientation = look === "strip" ? "horizontal" : (options.orientation ?? "horizontal")
  return h.ol
    .class(cn(
      "group/stepper m-0 list-none p-0 text-[13px]",
      look === "strip"
        ? options.scrollable === true
          ? "flex h-11 w-full items-stretch overflow-x-auto rounded-action border border-border bg-card"
          : "flex h-11 w-full items-stretch overflow-hidden rounded-action border border-border bg-card"
        : orientations[orientation],
      options.class
    ))
    .attr("data-orientation", orientation)
    .attr("data-look", look === "default" ? undefined : look)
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
      // Strip: fixed cells with hairlines between them; the current cell takes the slack.
      "group-data-[look=strip]/stepper:group-data-[orientation=horizontal]/stepper:flex-none",
      "group-data-[look=strip]/stepper:group-data-[orientation=horizontal]/stepper:items-stretch",
      "group-data-[look=strip]/stepper:w-9.5 group-data-[look=strip]/stepper:gap-0",
      "group-data-[look=strip]/stepper:border-l group-data-[look=strip]/stepper:border-border",
      "first:group-data-[look=strip]/stepper:border-l-0",
      "group-data-[look=strip]/stepper:data-[status=current]:flex-[1_0_auto]",
      "group-data-[look=strip]/stepper:data-[status=current]:w-auto",
      // Panel: plain rows, no line to the next step and no gap after each row.
      "group-data-[look=panel]/stepper:group-data-[orientation=vertical]/stepper:gap-0",
      "group-data-[look=panel]/stepper:group-data-[orientation=vertical]/stepper:pb-0",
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
  options: ClassOption & { readonly current?: boolean | undefined; readonly padded?: boolean | undefined } = {}
) =>
  h.button
    .class(cn(
      header,
      "-m-1 cursor-pointer p-1 transition-colors duration-fast hover:bg-accent",
      "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
      // Strip: the trigger is the cell. Done cells are soft brand, the current one solid.
      "group-data-[look=strip]/stepper:m-0 group-data-[look=strip]/stepper:h-full group-data-[look=strip]/stepper:w-full",
      "group-data-[look=strip]/stepper:items-center group-data-[look=strip]/stepper:justify-center",
      "group-data-[look=strip]/stepper:rounded-none group-data-[look=strip]/stepper:p-0",
      "group-data-[look=strip]/stepper:gap-1.5 group-data-[look=strip]/stepper:text-muted-foreground",
      "group-data-[look=strip]/stepper:group-data-[status=complete]/step:bg-brand-soft",
      "group-data-[look=strip]/stepper:group-data-[status=complete]/step:text-brand-soft-foreground",
      "group-data-[look=strip]/stepper:group-data-[status=current]/step:bg-brand group-data-[look=strip]/stepper:group-data-[status=current]/step:px-3",
      "group-data-[look=strip]/stepper:group-data-[status=current]/step:text-brand-foreground",
      "group-data-[look=strip]/stepper:group-data-[status=error]/step:text-foreground",
      // Panel: the trigger is the row, inside the panel's own padding.
      "group-data-[look=panel]/stepper:m-0 group-data-[look=panel]/stepper:w-full",
      "group-data-[look=panel]/stepper:items-center group-data-[look=panel]/stepper:rounded-panel",
      "group-data-[look=panel]/stepper:p-0 group-data-[look=panel]/stepper:py-1.5 group-data-[look=panel]/stepper:pe-2",
      "group-data-[look=panel]/stepper:group-data-[status=current]/step:bg-nav-3",
      options.padded === true ? "px-2" : undefined,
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

const iconNode = <Msg>(h: Html.H<Msg>, icon: IconNode) =>
  h
    .el("svg")
    .attrs({
      "aria-hidden": "true",
      class: "size-4.5 shrink-0",
      fill: "none",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "2",
      viewBox: "0 0 24 24"
    })
    .children(
      Arr.map(icon, ([tag, attrs]) =>
        h.el(tag).attrs(
          Rec.fromEntries(
            Arr.map(Rec.toEntries(attrs), ([key, value]) => [key, String(value)])
          )
        )
      )
    )

/**
 * The step's mark. By default a circle with the step's number, a tick once
 * it's complete and a mark when it failed; the current step is filled with
 * the brand colour. Pass `icon` for the icon form used by the strip and
 * panel looks, and `badge` for a small mark shown only on a failed step.
 */
export const StepperIndicator = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly badge?: string | undefined
    readonly icon?: IconNode | undefined
    readonly step?: number | undefined
  }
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
      // Strip: no circle. The cell behind the icon carries the state colour.
      "group-data-[look=strip]/stepper:size-auto group-data-[look=strip]/stepper:border-0",
      "group-data-[look=strip]/stepper:bg-transparent group-data-[look=strip]/stepper:ring-0",
      "group-data-[look=strip]/stepper:group-data-[status=complete]/step:bg-transparent",
      "group-data-[look=strip]/stepper:group-data-[status=current]/step:bg-transparent",
      "group-data-[look=strip]/stepper:group-data-[status=current]/step:ring-0",
      "group-data-[look=strip]/stepper:group-data-[status=error]/step:bg-transparent",
      "group-data-[look=strip]/stepper:group-data-[status=error]/step:text-foreground",
      // Panel: a rounded tile. Done is one shade deeper, the current tile is solid brand.
      "group-data-[look=panel]/stepper:size-8 group-data-[look=panel]/stepper:rounded-[11px]",
      "group-data-[look=panel]/stepper:border-0 group-data-[look=panel]/stepper:ring-0",
      "group-data-[look=panel]/stepper:bg-transparent group-data-[look=panel]/stepper:text-muted-foreground",
      "group-data-[look=panel]/stepper:group-data-[status=complete]/step:bg-nav-2",
      "group-data-[look=panel]/stepper:group-data-[status=complete]/step:text-nav-foreground",
      "group-data-[look=panel]/stepper:group-data-[status=current]/step:bg-brand",
      "group-data-[look=panel]/stepper:group-data-[status=current]/step:text-brand-foreground",
      "group-data-[look=panel]/stepper:group-data-[status=error]/step:bg-card",
      "group-data-[look=panel]/stepper:group-data-[status=error]/step:text-foreground",
      options.class
    ))
    .attr("aria-hidden", "true")
    .children(
      ...(options.icon === undefined
        ? [
            h.span.attr("data-number", "").children(String(options.step ?? "")),
            check(h, "M5 12.5l4.5 4.5L19 7.5").attr("data-mark", "complete"),
            check(h, "M12 7v6M12 17h.01").attr("data-mark", "error")
          ]
        : [iconNode(h, options.icon)]),
      ...(options.badge === undefined
        ? []
        : [
            h.span
              .attr("data-badge", "")
              .class(
                "absolute -top-1 -end-1 hidden size-4.5 place-items-center rounded-full " +
                  "bg-destructive text-[10px] leading-none font-bold text-destructive-foreground " +
                  "shadow-[0_0_0_2px_var(--card)] group-data-[status=error]/step:grid " +
                  "group-data-[look=strip]/stepper:-top-2 group-data-[look=strip]/stepper:-end-2 group-data-[look=strip]/stepper:size-3.5"
              )
              .children(options.badge)
          ])
    )

/** The title and description beside the indicator. */
export const StepperText = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn(
    "grid min-w-0 gap-0.5 pt-1.5",
    "group-data-[look=panel]/stepper:pt-0",
    options.class
  ))

/** A step's name. It turns red on a step with an error. */
export const StepperTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn(
    "leading-5 font-medium text-foreground group-data-[status=upcoming]/step:text-muted-foreground",
    "group-data-[status=error]/step:text-destructive",
    "group-data-[look=strip]/stepper:group-data-[status=current]/step:text-brand-foreground",
    "group-data-[look=panel]/stepper:group-data-[status=current]/step:text-brand-soft-foreground",
    options.class
  ))

/** One line under the title. */
export const StepperDescription = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn(
    "text-xs leading-4 text-muted-foreground",
    "group-data-[look=panel]/stepper:group-data-[status=current]/step:text-brand-soft-foreground",
    options.class
  ))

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
