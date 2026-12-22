import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { VirtualGrid } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type VirtualGridParts = Component.Headless.Parts<typeof VirtualGrid>;

interface ClassOption {
  readonly class?: string | undefined;
}

type IndexOptions = ClassOption & {
  readonly index: number;

  readonly key?: string | undefined;
};

export const VirtualGridViewport = <Msg>(
  h: Html.H<Msg>,
  virtualGrid: VirtualGridParts,
  options: ClassOption = {}
) =>
  virtualGrid.viewport(
    h.div.class(
      cn(
        "bg-background h-80 w-full overflow-auto overscroll-contain rounded-md border text-[13px] " +
          "focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2",
        options.class
      )
    )
  );

export const VirtualGridTable = <Msg>(
  h: Html.H<Msg>,
  virtualGrid: VirtualGridParts,
  options: ClassOption = {}
) => virtualGrid.grid(h.div.class(cn("relative min-w-full", options.class)));

export const VirtualGridHeader = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.div
    .class(
      cn(
        "bg-muted text-muted-foreground sticky top-0 z-10 flex h-9 border-b text-xs font-medium",
        options.class
      )
    )
    .attrs({ role: "row", "aria-rowindex": "1" });

export const VirtualGridHeaderCell = <Msg>(
  h: Html.H<Msg>,
  virtualGrid: VirtualGridParts,
  options: IndexOptions
) =>
  virtualGrid.cell({
    element: h.div
      .key(options.key ?? String(options.index))
      .class(
        cn(
          "border-border/60 flex items-center truncate border-e px-3 whitespace-nowrap",
          options.class
        )
      )
      .attr("role", "columnheader"),
    index: options.index,
  });

export const VirtualGridBody = <Msg>(
  h: Html.H<Msg>,
  virtualGrid: VirtualGridParts,
  options: ClassOption = {}
) => virtualGrid.body(h.div.class(cn(options.class)));

export const VirtualGridRow = <Msg>(
  h: Html.H<Msg>,
  virtualGrid: VirtualGridParts,
  options: IndexOptions
) =>
  virtualGrid.row({
    element: h.div
      .key(options.key ?? String(options.index))
      .class(
        cn(
          "border-border/60 hover:bg-accent/60 border-b transition-colors duration-150",
          options.class
        )
      ),
    index: options.index,
  });

export const VirtualGridCell = <Msg>(
  h: Html.H<Msg>,
  virtualGrid: VirtualGridParts,
  options: IndexOptions
) =>
  virtualGrid.cell({
    element: h.div
      .key(options.key ?? String(options.index))
      .class(
        cn(
          "border-border/60 flex items-center truncate border-e px-3 whitespace-nowrap",
          options.class
        )
      ),
    index: options.index,
  });
