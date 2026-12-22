import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Popover } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type PopoverParts = Component.Headless.Parts<typeof Popover>;

interface ClassOption {
  readonly class?: string | undefined;
}

const sizes = {
  sm: "w-56",
  default: "w-72",
  auto: "w-auto",
} as const;

export type PopoverSize = keyof typeof sizes;

export const PopoverPositioner = <Msg>(
  h: Html.H<Msg>,
  popover: PopoverParts,
  options: ClassOption = {}
) => popover.positioner(h.div.class(cn("z-50 outline-none", options.class)));

export const PopoverPopup = <Msg>(
  h: Html.H<Msg>,
  popover: PopoverParts,
  options: ClassOption & { readonly size?: PopoverSize | undefined } = {}
) =>
  popover.popup(
    h.div.class(
      cn(
        "bg-popover relative flex origin-[var(--transform-origin)] flex-col gap-2 rounded-lg border p-4 text-[13px]",
        "text-foreground shadow-float outline-none",
        "h-[var(--popup-height,auto)] transition-[opacity,scale,height] duration-150 ease-out",
        "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
        "data-[instant]:duration-0",
        sizes[options.size ?? "default"],
        options.class
      )
    )
  );

export const PopoverArrow = <Msg>(
  h: Html.H<Msg>,
  popover: PopoverParts,
  options: ClassOption = {}
) =>
  popover.arrow(
    h.div.class(
      cn(
        "bg-popover size-[10px] rotate-45",
        "data-[side=bottom]:-top-[5.5px] data-[side=bottom]:border-t data-[side=bottom]:border-l",
        "data-[side=top]:-bottom-[5.5px] data-[side=top]:border-r data-[side=top]:border-b",
        "data-[side=right]:-left-[5.5px] data-[side=right]:border-b data-[side=right]:border-l",
        "data-[side=left]:-right-[5.5px] data-[side=left]:border-t data-[side=left]:border-r",
        options.class
      )
    )
  );

export const PopoverViewport = <Msg>(
  h: Html.H<Msg>,
  popover: PopoverParts,
  options: ClassOption = {}
) =>
  popover.viewport(
    h.div.class(
      cn(
        "relative",
        "[&>[data-current]]:flex [&>[data-current]]:flex-col [&>[data-current]]:gap-2",
        "[&>[data-previous]]:flex [&>[data-previous]]:flex-col [&>[data-previous]]:gap-2",
        "[&>[data-current]]:transition-opacity [&>[data-current]]:duration-200",
        "[&>[data-previous]]:transition-opacity [&>[data-previous]]:duration-200",
        "[&>[data-current][data-starting-style]]:opacity-0 [&>[data-previous][data-ending-style]]:opacity-0",
        options.class
      )
    )
  );

export const PopoverTitle = <Msg>(
  h: Html.H<Msg>,
  popover: PopoverParts,
  options: ClassOption = {}
) =>
  popover.title(
    h.h2.class(
      cn("m-0 border-0 p-0 text-sm leading-snug font-semibold", options.class)
    )
  );

export const PopoverDescription = <Msg>(
  h: Html.H<Msg>,
  popover: PopoverParts,
  options: ClassOption = {}
) =>
  popover.description(
    h.p.class(
      cn("text-muted-foreground m-0 text-[13px] leading-normal", options.class)
    )
  );

export const PopoverFooter = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn("mt-1 flex flex-wrap items-center justify-end gap-2", options.class)
  );
