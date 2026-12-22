import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Drawer, DrawerProvider } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type DrawerParts = Component.Headless.Parts<typeof Drawer>;

export type DrawerProviderParts = Component.Headless.Parts<
  typeof DrawerProvider
>;

interface ClassOption {
  readonly class?: string | undefined;
}

interface LayerOptions extends ClassOption {
  readonly contained?: boolean | undefined;
}

const viewports = {
  down: "items-end justify-center",
  up: "items-start justify-center",
  left: "items-stretch justify-start",
  right: "items-stretch justify-end",
} as const;

const edges = {
  down:
    "w-full max-h-[calc(100%-3rem)] rounded-t-xl border-t " +
    "data-[ending-style]:translate-y-full data-[starting-style]:translate-y-full " +
    "after:inset-x-0 after:top-full after:h-[50vh] " +
    "data-[nested-drawer-open]:translate-y-[calc(var(--nested-drawers)*-14px)]",
  up:
    "w-full max-h-[calc(100%-3rem)] rounded-b-xl border-b " +
    "data-[ending-style]:-translate-y-full data-[starting-style]:-translate-y-full " +
    "after:inset-x-0 after:bottom-full after:h-[50vh]",
  left:
    "h-full w-[min(24rem,85%)] border-r " +
    "data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full " +
    "after:inset-y-0 after:right-full after:w-[50vw]",
  right:
    "h-full w-[min(24rem,85%)] border-l " +
    "data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full " +
    "after:inset-y-0 after:left-full after:w-[50vw]",
} as const;

export const DrawerBackdrop = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: LayerOptions = {}
) =>
  drawer.backdrop(
    h.div.class(
      cn(
        options.contained === true ? "absolute" : "fixed",
        "inset-0 bg-[color-mix(in_oklab,var(--shadow-color)_45%,transparent)]",
        "opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-300",
        "data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 data-[swiping]:duration-0",
        options.class
      )
    )
  );

export const DrawerViewport = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: LayerOptions = {}
) =>
  drawer.viewport(
    h.div.class(
      cn(
        options.contained === true ? "absolute" : "fixed",
        "pointer-events-none inset-0 flex",
        viewports[drawer.swipeDirection],
        options.class
      )
    )
  );

export const DrawerPopup = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: ClassOption & { readonly size?: "auto" | "full" | undefined } = {}
) =>
  drawer.popup(
    h.div.class(
      cn(
        "bg-popover text-foreground shadow-float pointer-events-auto relative flex touch-none flex-col text-sm outline-none",
        "translate-x-[var(--drawer-swipe-movement-x)]",
        "translate-y-[calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y))]",
        "scale-[calc(1-0.04*var(--nested-drawers))] data-[nested-drawer-open]:brightness-95",
        "transition-[translate,scale,filter] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
        "data-[ending-style]:duration-[calc(var(--drawer-swipe-strength)*300ms)]",
        "after:pointer-events-none after:absolute after:bg-inherit",
        edges[drawer.swipeDirection],
        options.size === "full" && "h-[calc(100%-3rem)]",
        options.class
      )
    )
  );

export const DrawerHandle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn("bg-border mx-auto mt-3 h-1 w-10 shrink-0 rounded-full", options.class)
  );

export const DrawerSnapHandle = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: ClassOption = {}
) =>
  drawer.snapTrigger(
    h.button.class(
      cn(
        "mx-auto mt-1 flex h-7 w-16 shrink-0 items-center justify-center rounded-sm",
        "after:bg-border hover:after:bg-muted-foreground after:h-1 after:w-10 after:rounded-full after:transition-colors",
        options.class
      )
    )
  );

export const DrawerSnapStatus = <Msg>(h: Html.H<Msg>, drawer: DrawerParts) =>
  drawer.snapStatus(h.div.class("sr-only"));

export const DrawerContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn(
      "mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col gap-4 p-5",
      options.class
    )
  );

export const DrawerHeader = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("flex flex-col gap-1.5", options.class));

export const DrawerTitle = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: ClassOption = {}
) =>
  drawer.title(
    h.h2.class(
      cn(
        "m-0 border-0 p-0 text-[16px] leading-snug font-semibold tracking-tight",
        options.class
      )
    )
  );

export const DrawerDescription = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: ClassOption = {}
) =>
  drawer.description(
    h.p.class(
      cn("text-muted-foreground m-0 text-[13px] leading-normal", options.class)
    )
  );

export const DrawerScrollArea = <Msg>(
  h: Html.H<Msg>,
  drawer: DrawerParts,
  options: ClassOption = {}
) =>
  drawer.content(
    h.div.class(
      cn(
        "-mx-5 min-h-0 flex-1 touch-pan-y overflow-y-auto border-t px-5 py-3",
        options.class
      )
    )
  );

export const DrawerFooter = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn("mt-auto flex flex-wrap items-center justify-end gap-2", options.class)
  );

export const DrawerIndent = <Msg>(
  h: Html.H<Msg>,
  drawerProvider: DrawerProviderParts,
  options: ClassOption = {}
) =>
  drawerProvider.indent(
    h.div.class(
      cn(
        "bg-background relative h-full origin-top",
        "transition-[scale,translate,border-radius] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
        "data-[active]:translate-y-[calc(10px*(1-var(--drawer-swipe-progress)))]",
        "data-[active]:scale-[calc(0.94+0.06*var(--drawer-swipe-progress))] data-[active]:rounded-xl",
        options.class
      )
    )
  );

export const DrawerIndentBackground = <Msg>(
  h: Html.H<Msg>,
  drawerProvider: DrawerProviderParts,
  options: ClassOption = {}
) =>
  drawerProvider.indentBackground(
    h.div.class(cn("absolute inset-0 bg-[var(--shadow-color)]", options.class))
  );
