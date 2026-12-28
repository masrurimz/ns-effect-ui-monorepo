import type { Component } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { VirtualGrid } from "effect/ui/kit"
import { cn } from "#lib/cn"

/** What the `view` closure of the kit's `VirtualGrid` receives. */
export type VirtualGridParts = Component.Headless.Parts<typeof VirtualGrid>

type ClassOption = { readonly class?: string | undefined }

type IndexOptions = ClassOption & {
  /** The row's or column's index, from `virtualGrid.rows` or `virtualGrid.columns`. */
  readonly index: number
  /** A key for the element, the index when omitted. */
  readonly key?: string | undefined
}

/**
 * The element that scrolls on both axes. It needs a bounded height: `h-80`
 * unless `class` says otherwise. It takes the focus while its content
 * overflows, so the arrow keys scroll it.
 */
export const VirtualGridViewport = <Msg>(h: Html.H<Msg>, virtualGrid: VirtualGridParts, options: ClassOption = {}) =>
  virtualGrid.viewport(
    h.div.class(cn(
      "h-80 w-full overflow-auto overscroll-contain rounded-md border bg-background text-[13px] " +
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      options.class
    ))
  )

/** The table. The kit writes its width, the sum of every column. Put an optional header and the body inside. */
export const VirtualGridTable = <Msg>(h: Html.H<Msg>, virtualGrid: VirtualGridParts, options: ClassOption = {}) =>
  virtualGrid.grid(h.div.class(cn("relative min-w-full", options.class)))

/**
 * A header row that stays at the top of the viewport. It is row 1, so pass
 * `firstPosition: 2` on the rows. Fill it with `VirtualGridHeaderCell`s.
 */
export const VirtualGridHeader = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div
    .class(cn(
      "sticky top-0 z-10 flex h-9 border-b bg-muted text-xs font-medium text-muted-foreground",
      options.class
    ))
    .attrs({ role: "row", "aria-rowindex": "1" })

/** A column header. Draw one for each index in `virtualGrid.columns`, so it lines up with the cells below. */
export const VirtualGridHeaderCell = <Msg>(h: Html.H<Msg>, virtualGrid: VirtualGridParts, options: IndexOptions) =>
  virtualGrid.cell({
    element: h.div
      .key(options.key ?? String(options.index))
      .class(cn("flex items-center truncate border-e border-border/60 px-3 whitespace-nowrap", options.class))
      .attr("role", "columnheader"),
    index: options.index
  })

/** The rows. The kit pads it for the rows left out. */
export const VirtualGridBody = <Msg>(h: Html.H<Msg>, virtualGrid: VirtualGridParts, options: ClassOption = {}) =>
  virtualGrid.body(h.div.class(cn(options.class)))

/** One row, `rows.size` tall. Draw one for each index in `virtualGrid.rows`, in order. */
export const VirtualGridRow = <Msg>(h: Html.H<Msg>, virtualGrid: VirtualGridParts, options: IndexOptions) =>
  virtualGrid.row({
    element: h.div
      .key(options.key ?? String(options.index))
      .class(cn("border-b border-border/60 transition-colors duration-fast hover:bg-accent/60", options.class)),
    index: options.index
  })

/** One cell, `columns.size` wide. Draw one for each index in `virtualGrid.columns`, in order. */
export const VirtualGridCell = <Msg>(h: Html.H<Msg>, virtualGrid: VirtualGridParts, options: IndexOptions) =>
  virtualGrid.cell({
    element: h.div
      .key(options.key ?? String(options.index))
      .class(cn("flex items-center truncate border-e border-border/60 px-3 whitespace-nowrap", options.class)),
    index: options.index
  })
