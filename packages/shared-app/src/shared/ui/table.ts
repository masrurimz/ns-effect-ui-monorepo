import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

interface ClassOption {
  readonly class?: string | undefined
}

const sizes = {
  default: "[&_td]:px-3 [&_td]:py-2.5 [&_th]:h-9 [&_th]:px-3",
  sm: "text-xs [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:h-8 [&_th]:px-2.5"
} as const

export type TableSize = keyof typeof sizes

/**
 * The box around a `Table` that scrolls it when it's wider, or taller, than the box.
 * Give it a `max-h-*` class for a table with a `sticky` header.
 */
export const TableContainer = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("relative w-full overflow-auto", options.class))

/**
 * The `<table>`. `striped` shades every other body row, and `size: "sm"` tightens the cells:
 * `TableContainer(h).children(Table(h).children(TableHeader(h).children(...), TableBody(h).children(...)))`.
 */
export const Table = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly size?: TableSize | undefined; readonly striped?: boolean | undefined } = {}
) =>
  h.table.class(cn(
    "w-full caption-bottom border-collapse text-[13px] text-foreground",
    sizes[options.size ?? "default"],
    options.striped === true && "[&_tbody_tr:nth-child(even)]:bg-muted/60",
    options.class
  ))

/** The `<thead>`. `sticky` keeps it at the top of a scrolling `TableContainer`. */
export const TableHeader = <Msg>(h: Html.H<Msg>, options: ClassOption & { readonly sticky?: boolean | undefined } = {}) =>
  h.thead.class(cn(
    "[&_tr]:border-b [&_tr]:hover:bg-transparent",
    options.sticky === true && "sticky top-0 z-10 bg-background shadow-[inset_0_-1px_0_var(--border)]",
    options.class
  ))

export const TableBody = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.tbody.class(cn("[&_tr:last-child]:border-0", options.class))

/** The `<tfoot>`, for totals. */
export const TableFooter = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.tfoot.class(cn("border-t bg-muted/50 font-medium [&_tr]:hover:bg-transparent", options.class))

/** A row. Set `data-selected` on it, with `selected: true`, and it takes the brand's wash. */
export const TableRow = <Msg>(h: Html.H<Msg>, options: ClassOption & { readonly selected?: boolean | undefined } = {}) =>
  h.tr
    .class(cn(
      "border-b transition-colors duration-fast hover:bg-muted/50 data-[selected]:bg-brand-wash",
      options.class
    ))
    .attr("data-selected", options.selected === true ? "" : undefined)

/** A header cell. Right-align a figure's column with `class: "text-right"`. */
export const TableHead = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.th.class(cn(
    "text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground",
    "has-[[role=checkbox]]:w-px has-[[role=checkbox]]:pr-0",
    options.class
  ))

/** A cell. */
export const TableCell = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.td.class(cn("align-middle whitespace-nowrap has-[[role=checkbox]]:w-px has-[[role=checkbox]]:pr-0", options.class))

/** A line under the table that says what it holds. */
export const TableCaption = <Msg>(h: Html.H<Msg>, options: ClassOption & { readonly variant?: "default" | "hidden" | undefined } = {}) =>
  h.caption.class(options.variant === "hidden" ? "sr-only" : cn("mt-3 text-xs text-muted-foreground", options.class))

/**
 * A header cell's button that sorts by its column. Put it in a `TableHead` that has `aria-sort`,
 * and pass the same direction here: it draws the arrow.
 */
export const TableSortButton = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & { readonly direction?: "ascending" | "descending" | "none" | undefined } = {}
) =>
  h.button
    .attr("type", "button")
    .attr("data-direction", options.direction ?? "none")
    .class(cn(
      "-mx-1.5 inline-flex h-7 items-center gap-1.5 rounded-sm px-1.5 font-medium text-muted-foreground outline-none",
      "transition-colors duration-fast hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40",
      "data-[direction=ascending]:text-foreground data-[direction=descending]:text-foreground",
      "after:size-1.5 after:border-r-[1.5px] after:border-b-[1.5px] after:border-current after:opacity-40 after:content-['']",
      "after:rotate-45 after:-translate-y-0.5 after:transition-[rotate,translate] after:duration-fast",
      "data-[direction=ascending]:after:rotate-[225deg] data-[direction=ascending]:after:translate-y-0.5",
      "data-[direction=ascending]:after:opacity-100 data-[direction=descending]:after:opacity-100",
      options.class
    ))
