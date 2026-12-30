import type { Html } from "effect/ui/html";

import { cn } from "#lib/cn";

export type ScrollEdgeVariant = "dock" | "fade" | "status";

export type ScrollEdgeAt = "bottom" | "top";

export interface ScrollEdgeOptions {
  readonly at?: ScrollEdgeAt | undefined;
  readonly className?: string | undefined;
  readonly variant: ScrollEdgeVariant;
}

const toward = (at: ScrollEdgeAt): string =>
  at === "bottom" ? "to top" : "to bottom";

export const ScrollEdge = <Msg>(h: Html.H<Msg>, options: ScrollEdgeOptions) => {
  const at: ScrollEdgeAt =
    options.at ?? (options.variant === "status" ? "top" : "bottom");

  const place = at === "bottom" ? "bottom-0" : "top-0";

  if (options.variant === "fade") {
    return h.div
      .attr("aria-hidden", "true")
      .class(
        cn(
          "scroll-edge-fade pointer-events-none absolute inset-x-0",
          place,
          options.className
        )
      )
      .style({ "--edge-dir": toward(at) });
  }

  return h.div
    .attr("aria-hidden", "true")
    .class(
      cn(
        "pointer-events-none absolute inset-x-0",
        options.variant === "status" ? "scroll-edge-fill" : "scroll-edge",
        place,
        options.className
      )
    )
    .style({ "--edge-dir": toward(at) })
    .children(
      h.div.class("scroll-edge-far absolute inset-0"),
      h.div.class("scroll-edge-near absolute inset-0")
    );
};
