import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

import { LucideIcon } from "./lucide-icon.ts";

export const IconTile = <Msg>(
  h: Html.H<Msg>,
  options: { readonly icon: IconNode }
) =>
  h.span
    .class(
      "grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
    )
    .children(
      LucideIcon(h, { class: "size-4.5 shrink-0", icon: options.icon })
    );
