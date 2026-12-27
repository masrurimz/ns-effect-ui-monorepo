import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

const base = "group/empty flex w-full min-w-0 flex-col items-center justify-center text-center text-balance"

const variants = {
  default: "",
  outline: "rounded-lg border border-dashed"
} as const

const sizes = {
  default: "gap-5 px-6 py-12",
  sm: "gap-3 px-4 py-6"
} as const

export type EmptyVariant = keyof typeof variants
export type EmptySize = keyof typeof sizes

interface ClassOption {
  readonly class?: string | undefined
}

interface EmptyOptions extends ClassOption {
  readonly variant?: EmptyVariant | undefined
  readonly size?: EmptySize | undefined
}

/** The empty state's classes, for an element that should hold one. */
export const emptyVariants = (options: EmptyOptions = {}): string =>
  cn(base, variants[options.variant ?? "default"], sizes[options.size ?? "default"], options.class)

/**
 * What a list, table or page shows when it has nothing in it. Put an
 * `EmptyHeader` (media, title, description) and then `EmptyContent` (actions) inside.
 */
export const Empty = <Msg>(h: Html.H<Msg>, options: EmptyOptions = {}) =>
  h.div.class(emptyVariants(options)).attr("data-size", options.size ?? "default")

/** Holds the media, the title and the description. */
export const EmptyHeader = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("flex max-w-sm flex-col items-center gap-1.5", options.class))

const media = {
  default: "mb-1 [&_svg]:size-8 [&_svg]:text-muted-foreground group-data-[size=sm]/empty:mb-0 group-data-[size=sm]/empty:[&_svg]:size-6",
  icon:
    "mb-2 size-10 rounded-lg border bg-muted text-foreground shadow-sm [&_svg]:size-5 " +
    "group-data-[size=sm]/empty:mb-1 group-data-[size=sm]/empty:size-8 group-data-[size=sm]/empty:[&_svg]:size-4"
} as const

export type EmptyMediaVariant = keyof typeof media

/** An icon or picture above the title. `variant: "icon"` sets an icon on a small tile. */
export const EmptyMedia = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly variant?: EmptyMediaVariant | undefined } = {}
) =>
  h.div
    .class(cn("flex shrink-0 items-center justify-center", media[options.variant ?? "default"], options.class))
    .attr("aria-hidden", "true")

/** The one-line headline. */
export const EmptyTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.p.class(cn("text-sm font-medium text-foreground group-data-[size=sm]/empty:text-[13px]", options.class))

/** A sentence or two on why it's empty and what to do. */
export const EmptyDescription = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.p.class(cn(
    "text-[13px] leading-5 text-muted-foreground group-data-[size=sm]/empty:text-xs " +
      "[&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-3",
    options.class
  ))

/** The actions: a button or two, a link. */
export const EmptyContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("flex w-full max-w-sm flex-wrap items-center justify-center gap-2", options.class))
