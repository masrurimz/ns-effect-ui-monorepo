import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

export type TimelineOrientation = "vertical" | "horizontal"

/** `start` puts every entry on one side of the line; `alternate` switches sides, vertical only. */
export type TimelineAlign = "start" | "alternate"

/**
 * The list of entries, newest or oldest first as you like:
 * `Timeline(h).attr("aria-label", "Activity").children(TimelineItem(h).children(...))`.
 */
export const Timeline = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly orientation?: TimelineOrientation | undefined
    readonly align?: TimelineAlign | undefined
  } = {}
) =>
  h.ol
    .class(cn(
      "group/timeline m-0 flex list-none p-0 text-[13px]",
      "data-[orientation=vertical]:flex-col data-[orientation=horizontal]:w-full data-[orientation=horizontal]:items-start",
      options.class
    ))
    .attrs({ "data-orientation": options.orientation ?? "vertical", "data-align": options.align ?? "start" })

/** One entry: a `TimelineSeparator` with its dot, then a `TimelineContent`. */
export const TimelineItem = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.li.class(cn(
    "group/item flex min-w-0 gap-3",
    "group-data-[orientation=horizontal]/timeline:flex-1 group-data-[orientation=horizontal]/timeline:flex-col",
    "group-data-[orientation=horizontal]/timeline:gap-2.5 group-data-[orientation=horizontal]/timeline:last:flex-none",
    "group-data-[align=alternate]/timeline:grid group-data-[align=alternate]/timeline:grid-cols-[1fr_auto_1fr]",
    options.class
  ))

/** The column, or row, that holds an entry's dot and the line to the next entry. */
export const TimelineSeparator = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn(
    "flex shrink-0 flex-col items-center",
    "group-data-[orientation=horizontal]/timeline:flex-row",
    "group-data-[align=alternate]/timeline:col-start-2 group-data-[align=alternate]/timeline:row-start-1",
    options.class
  ))

const tones = {
  dot: {
    default: "bg-muted-foreground/45",
    brand: "bg-brand",
    success: "bg-success",
    warning: "bg-warning",
    destructive: "bg-destructive"
  },
  icon: {
    default: "border-border bg-background text-muted-foreground",
    brand: "border-transparent bg-brand-soft text-brand-soft-foreground",
    success: "border-success/30 bg-success/10 text-success",
    warning: "border-warning/30 bg-warning/10 text-warning",
    destructive: "border-destructive/30 bg-destructive/10 text-destructive"
  }
} as const

const shapes = {
  dot: "my-[5px] size-2.5 rounded-full ring-4 ring-background",
  icon: "-mt-1 grid size-7 place-items-center rounded-full border [&_svg]:size-3.5",
  avatar: "-mt-1 grid size-7 place-items-center overflow-hidden rounded-full ring-4 ring-background [&>*]:size-full"
} as const

export type TimelineDotVariant = keyof typeof shapes
export type TimelineTone = keyof typeof tones.dot

/**
 * The marker on the line: a small `dot`, an `icon` in a circle (draw an SVG
 * inside), or an `avatar` (put an image or the kit's Avatar inside). `tone`
 * colours a dot or an icon by what happened.
 */
export const TimelineDot = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly variant?: TimelineDotVariant | undefined
    readonly tone?: TimelineTone | undefined
  } = {}
) => {
  const variant = options.variant ?? "dot"
  const tone = options.tone ?? "default"
  return h.span
    .class(cn(
      "relative z-10 shrink-0",
      shapes[variant],
      variant === "dot" ? tones.dot[tone] : variant === "icon" ? tones.icon[tone] : "",
      "group-data-[orientation=horizontal]/timeline:my-0 group-data-[orientation=horizontal]/timeline:mt-0",
      options.class
    ))
    .attr("aria-hidden", variant === "avatar" ? undefined : "true")
}

/** The line to the next entry. The last entry's is hidden, so every entry can have one. */
export const TimelineConnector = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span
    .class(cn(
      "my-1.5 block min-h-4 w-px flex-1 bg-border group-last/item:hidden",
      "group-data-[orientation=horizontal]/timeline:mx-2 group-data-[orientation=horizontal]/timeline:my-0",
      "group-data-[orientation=horizontal]/timeline:h-px group-data-[orientation=horizontal]/timeline:min-h-0",
      "group-data-[orientation=horizontal]/timeline:w-auto group-data-[orientation=horizontal]/timeline:min-w-6",
      options.class
    ))
    .attr("aria-hidden", "true")

/** An entry's text. With `alternate`, every second entry's text sits on the other side. */
export const TimelineContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn(
    "grid min-w-0 flex-1 content-start gap-1 pb-6 group-last/item:pb-0",
    "group-data-[orientation=horizontal]/timeline:pr-4 group-data-[orientation=horizontal]/timeline:pb-0",
    "group-data-[align=alternate]/timeline:col-start-3 group-data-[align=alternate]/timeline:row-start-1",
    "group-data-[align=alternate]/timeline:group-even/item:col-start-1",
    "group-data-[align=alternate]/timeline:group-even/item:text-end",
    options.class
  ))

/** With `alternate`: what sits across the line from an entry's text, such as its date. */
export const TimelineOpposite = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn(
    "hidden pt-px text-xs leading-5 text-muted-foreground tabular-nums",
    "group-data-[align=alternate]/timeline:col-start-1 group-data-[align=alternate]/timeline:row-start-1",
    "group-data-[align=alternate]/timeline:block group-data-[align=alternate]/timeline:text-end",
    "group-data-[align=alternate]/timeline:group-even/item:col-start-3",
    "group-data-[align=alternate]/timeline:group-even/item:text-start",
    options.class
  ))

/** The line with the title and, at its end, the time. */
export const TimelineHeader = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn(
    "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5",
    "group-data-[align=alternate]/timeline:group-even/item:flex-row-reverse",
    options.class
  ))

/** What happened. */
export const TimelineTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(cn("leading-5 font-medium text-foreground", options.class))

/** When it happened. Chain `.attr("datetime", "2026-03-14T09:30")` with a machine-readable time. */
export const TimelineTime = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.time.class(cn("text-xs whitespace-nowrap text-muted-foreground tabular-nums", options.class))

/** More about it: a sentence, a quote, a list. */
export const TimelineBody = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("leading-5 text-muted-foreground", options.class))
