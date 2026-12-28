import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

const base =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent font-medium " +
  "whitespace-nowrap text-foreground no-underline tabular-nums outline-none select-none " +
  "transition-[background-color,border-color,color,opacity] duration-fast hover:bg-accent " +
  "focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:border-ring " +
  "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 " +
  "aria-[current=page]:bg-brand aria-[current=page]:text-brand-foreground aria-[current=page]:hover:bg-brand/90 " +
  "[&_svg]:size-[15px] [&_svg]:shrink-0"

const sizes = {
  default: "h-8 min-w-8 px-2 text-[13px]",
  sm: "h-7 min-w-7 rounded-sm px-1.5 text-xs"
} as const

const variants = {
  ghost: "",
  outline: "border-input bg-background shadow-sm"
} as const

export type PaginationSize = keyof typeof sizes
export type PaginationVariant = keyof typeof variants

type ItemOptions = ClassOption & {
  readonly size?: PaginationSize | undefined
  readonly variant?: PaginationVariant | undefined
}

/** The classes of a page button or link. The current page, `aria-current="page"`, takes the brand fill. */
export const paginationItemVariants = (options: ItemOptions = {}): string =>
  cn(base, variants[options.variant ?? "ghost"], sizes[options.size ?? "default"], options.class)

const chevronBefore =
  "before:size-1.5 before:translate-x-px before:rotate-45 before:border-b-[1.5px] before:border-l-[1.5px] " +
  "before:border-current before:content-['']"

const chevronAfter =
  "after:size-1.5 after:-translate-x-px after:rotate-45 after:border-t-[1.5px] after:border-r-[1.5px] " +
  "after:border-current after:content-['']"

/** The `<nav>` landmark. Put a `PaginationContent` inside. */
export const Pagination = <Msg>(h: Html.H<Msg>, options: ClassOption & { readonly label?: string | undefined } = {}) =>
  h.nav.class(cn("flex justify-center", options.class)).attr("aria-label", options.label ?? "Pagination")

/** The list of items. */
export const PaginationContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.ul.class(cn("m-0 flex list-none flex-row items-center gap-1 p-0", options.class))

export const PaginationItem = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.li.class(cn("inline-flex", options.class))

/** A page as a button, for a page held in the Model. `active` marks the current one. */
export const PaginationButton = <Msg>(h: Html.H<Msg>, options: ItemOptions & { readonly active?: boolean | undefined } = {}) =>
  h.button
    .attr("type", "button")
    .attr("aria-current", options.active === true ? "page" : undefined)
    .class(paginationItemVariants(options))

/** A page as a link, for pages with their own URL. `disabled` takes it out of the tab order. */
export const PaginationLink = <Msg>(
  h: Html.H<Msg>,
  options: ItemOptions & {
    readonly href: string
    readonly active?: boolean | undefined
    readonly disabled?: boolean | undefined
  }
) =>
  h.a
    .attrs({
      href: options.disabled === true ? undefined : options.href,
      "aria-current": options.active === true ? "page" : undefined,
      "aria-disabled": options.disabled === true ? "true" : undefined,
      role: options.disabled === true ? "link" : undefined
    })
    .class(paginationItemVariants(options))

/** "Previous" with a chevron, as a button. Chain `.disabled(true)` on the first page. */
export const PaginationPrevious = <Msg>(h: Html.H<Msg>, options: ItemOptions & { readonly iconOnly?: boolean | undefined } = {}) =>
  h.button
    .attrs({ type: "button", "aria-label": options.iconOnly === true ? "Previous page" : undefined })
    .class(paginationItemVariants({ ...options, class: cn(chevronBefore, options.iconOnly !== true && "pr-2.5 pl-2", options.class) }))

/** "Next" with a chevron, as a button. Chain `.disabled(true)` on the last page. */
export const PaginationNext = <Msg>(h: Html.H<Msg>, options: ItemOptions & { readonly iconOnly?: boolean | undefined } = {}) =>
  h.button
    .attrs({ type: "button", "aria-label": options.iconOnly === true ? "Next page" : undefined })
    .class(paginationItemVariants({ ...options, class: cn(chevronAfter, options.iconOnly !== true && "pr-2 pl-2.5", options.class) }))

/** Stands for the pages left out between two numbers. */
export const PaginationEllipsis = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span
    .attr("aria-hidden", "true")
    .class(cn("inline-flex size-8 items-end justify-center pb-2 text-muted-foreground select-none", options.class))
    .children("…")

/**
 * The pages to draw around `page`, 1-based: the first, the last, `siblings` on
 * each side of the current one, and an ellipsis for each gap of two or more pages.
 */
export const paginationRange = (
  page: number,
  total: number,
  siblings = 1
): ReadonlyArray<number | "ellipsis-start" | "ellipsis-end"> => {
  const window = siblings * 2 + 5
  if (total <= window) return Array.from({ length: total }, (_, index) => index + 1)
  const start = Math.max(2, Math.min(page - siblings, total - siblings * 2 - 2))
  const end = Math.min(total - 1, Math.max(page + siblings, siblings * 2 + 3))
  return [
    1,
    ...(start === 3 ? [2] : start > 3 ? ["ellipsis-start" as const] : []),
    ...Array.from({ length: end - start + 1 }, (_, index) => start + index),
    ...(end === total - 2 ? [total - 1] : end < total - 2 ? ["ellipsis-end" as const] : []),
    total
  ]
}
