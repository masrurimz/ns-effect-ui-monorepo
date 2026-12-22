import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { ScrollArea, ScrollAreaOrientation } from "effect/ui/kit";

import { cn } from "./cn.ts";

type ScrollAreaParts = Component.Headless.Parts<typeof ScrollArea>;

const fades = {
  none: "",
  y: "[mask-image:linear-gradient(to_bottom,transparent,black_min(40px,var(--scroll-area-overflow-y-start,0px)),black_calc(100%_-_min(40px,var(--scroll-area-overflow-y-end,0px))),transparent)]",
  x: "[mask-image:linear-gradient(to_right,transparent,black_min(40px,var(--scroll-area-overflow-x-start,0px)),black_calc(100%_-_min(40px,var(--scroll-area-overflow-x-end,0px))),transparent)]",
} as const;

const visibilities = {
  hover: "opacity-0 data-[hovering]:opacity-100 data-[scrolling]:opacity-100",
  always: "opacity-100",
} as const;

export type ScrollAreaFade = keyof typeof fades;

export type ScrollAreaScrollbarVisibility = keyof typeof visibilities;

interface ClassOption {
  readonly class?: string | undefined;
}

export const ScrollAreaRoot = <Msg>(
  h: Html.H<Msg>,
  scrollArea: ScrollAreaParts,
  options: ClassOption = {}
) =>
  scrollArea.root(
    h.div.class(
      cn("bg-background overflow-hidden rounded-md border", options.class)
    )
  );

export const ScrollAreaViewport = <Msg>(
  h: Html.H<Msg>,
  scrollArea: ScrollAreaParts,
  options: ClassOption & { readonly fade?: ScrollAreaFade | undefined } = {}
) =>
  scrollArea.viewport(
    h.div.class(
      cn(
        "size-full overscroll-contain rounded-[inherit] -outline-offset-2 [&::-webkit-scrollbar]:hidden",
        fades[options.fade ?? "none"],
        options.class
      )
    )
  );

export const ScrollAreaContent = <Msg>(
  h: Html.H<Msg>,
  scrollArea: ScrollAreaParts,
  options: ClassOption = {}
) => scrollArea.content(h.div.class(cn(options.class)));

export const ScrollAreaScrollbar = <Msg>(
  h: Html.H<Msg>,
  scrollArea: ScrollAreaParts,
  options: ClassOption & {
    readonly orientation?: ScrollAreaOrientation | undefined;
    readonly keepMounted?: boolean | undefined;
    readonly visibility?: ScrollAreaScrollbarVisibility | undefined;
  } = {}
) =>
  scrollArea.scrollbar({
    orientation: options.orientation,
    keepMounted: options.keepMounted,
    element: h.div.class(
      cn(
        "z-10 flex touch-none p-0.5 transition-opacity duration-150 select-none " +
          "data-[orientation=horizontal]:h-2.5 data-[orientation=horizontal]:flex-col " +
          "data-[orientation=vertical]:w-2.5",
        visibilities[options.visibility ?? "hover"],
        options.class
      )
    ),
    thumb: h.div.class(
      "flex-1 rounded-full bg-foreground/25 transition-colors duration-150 hover:bg-foreground/40 " +
        "data-[scrolling]:bg-foreground/40"
    ),
  });

export const ScrollAreaCorner = <Msg>(
  h: Html.H<Msg>,
  scrollArea: ScrollAreaParts,
  options: ClassOption = {}
) => scrollArea.corner(h.div.class(cn("bg-transparent", options.class)));
