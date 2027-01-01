import type { Html } from "effect/ui/html";

import { Badge } from "#ui/badge";

import type { ShellBadge } from "./shell-types.ts";

const places = {
  corner: "absolute start-3 -top-1.5",
  row: "relative me-3 ms-auto shrink-0",
} as const;

export const NavBadgeView = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly badge: ShellBadge;
    readonly place: keyof typeof places;
  }
) =>
  Badge(h, {
    class: places[options.place],
    size: "sm",
    variant: options.badge.kind === "count" ? "brand-solid" : "warning",
  })
    .attr("aria-hidden", "true")
    .children(
      options.badge.kind === "count" ? String(options.badge.count) : null
    );
