import * as Arr from "effect/Array";
import * as Rec from "effect/Record";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

export interface LucideIconOptions {
  readonly class?: string | undefined;
  readonly icon: IconNode;
}

export const LucideIcon = <Msg>(
  h: Html.H<Msg>,
  { class: look = "size-4 shrink-0", icon }: LucideIconOptions
) =>
  h
    .el("svg")
    .attrs({
      "aria-hidden": "true",
      class: look,
      fill: "none",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "2",
      viewBox: "0 0 24 24",
    })
    .children(
      Arr.map(icon, ([tag, attrs]) =>
        h
          .el(tag)
          .attrs(
            Rec.fromEntries(
              Arr.map(Rec.toEntries(attrs), ([key, value]) => [
                key,
                String(value),
              ])
            )
          )
      )
    );
