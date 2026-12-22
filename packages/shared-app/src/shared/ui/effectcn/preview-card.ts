import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { PreviewCard } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type PreviewCardParts = Component.Headless.Parts<typeof PreviewCard>;

interface ClassOption {
  readonly class?: string | undefined;
}

const sizes = {
  sm: "w-52",
  default: "w-72",
} as const;

export type PreviewCardSize = keyof typeof sizes;

export const PreviewCardLink = <Msg>(
  h: Html.H<Msg>,
  previewCard: PreviewCardParts,
  options: ClassOption & {
    readonly href: string;
    readonly id?: string | undefined;
    readonly delay?: number | undefined;
    readonly closeDelay?: number | undefined;
  }
) =>
  previewCard.trigger({
    element: h.a
      .class(
        cn(
          "text-foreground decoration-muted-foreground/50 rounded-xs font-medium underline underline-offset-4",
          "hover:decoration-foreground data-[popup-open]:decoration-foreground transition-colors duration-150",
          options.class
        )
      )
      .attrs({ href: options.href, id: options.id }),
    delay: options.delay,
    closeDelay: options.closeDelay,
  });

export const PreviewCardPositioner = <Msg>(
  h: Html.H<Msg>,
  previewCard: PreviewCardParts,
  options: ClassOption = {}
) => previewCard.positioner(h.div.class(cn("z-50", options.class)));

export const PreviewCardPopup = <Msg>(
  h: Html.H<Msg>,
  previewCard: PreviewCardParts,
  options: ClassOption & { readonly size?: PreviewCardSize | undefined } = {}
) =>
  previewCard.popup(
    h.div.class(
      cn(
        "bg-popover relative flex origin-[var(--transform-origin)] flex-col gap-1.5 rounded-lg border p-4 text-[13px]",
        "text-foreground shadow-float leading-normal outline-none",
        "h-[var(--popup-height,auto)] transition-[opacity,scale,height] duration-150 ease-out",
        "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
        "data-[instant]:duration-0",
        "[&_p]:text-muted-foreground [&_p]:m-0",
        sizes[options.size ?? "default"],
        options.class
      )
    )
  );

export const PreviewCardArrow = <Msg>(
  h: Html.H<Msg>,
  previewCard: PreviewCardParts,
  options: ClassOption = {}
) =>
  previewCard.arrow(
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

export const PreviewCardViewport = <Msg>(
  h: Html.H<Msg>,
  previewCard: PreviewCardParts,
  options: ClassOption = {}
) =>
  previewCard.viewport(
    h.div.class(
      cn(
        "relative",
        "[&>[data-current]]:flex [&>[data-current]]:flex-col [&>[data-current]]:gap-1.5",
        "[&>[data-previous]]:flex [&>[data-previous]]:flex-col [&>[data-previous]]:gap-1.5",
        "[&>[data-current]]:transition-opacity [&>[data-current]]:duration-200",
        "[&>[data-previous]]:transition-opacity [&>[data-previous]]:duration-200",
        "[&>[data-current][data-starting-style]]:opacity-0 [&>[data-previous][data-ending-style]]:opacity-0",
        options.class
      )
    )
  );

export const PreviewCardMeta = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) => h.span.class(cn("text-muted-foreground text-xs", options.class));
