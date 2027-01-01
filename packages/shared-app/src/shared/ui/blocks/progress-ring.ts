import type { Html } from "effect/ui/html";
import { Progress } from "effect/ui/kit";

import { ProgressRoot } from "#ui/progress";

const radius = 16;

const length = 2 * Math.PI * radius;

const circle = { cx: "20", cy: "20", r: String(radius) };

const layer = {
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "4",
  viewBox: "0 0 40 40",
};

export interface ProgressRingOptions {
  readonly done: number;
  /** What the ring counts, for screen readers. */
  readonly label: string;
  readonly total: number;
}

export const ProgressRing = <Msg>(
  h: Html.H<Msg>,
  { done, label, total }: ProgressRingOptions
) => {
  const share = total === 0 ? 0 : Math.min(done / total, 1);

  return Progress(h, {
    props: {
      max: Math.max(total, 1),
      value: done,
      valueText: `${done} of ${total} done`,
    },
    view: (bar) =>
      ProgressRoot(h, bar, { class: "contents" }).children(
        bar.label(h.span.class("sr-only")).children(label),
        h.div
          .attr("aria-hidden", "true")
          .class("relative size-16 shrink-0")
          .children(
            h.svg
              .attrs(layer)
              .class("absolute inset-0 size-16 text-border")
              .children(h.circle.attrs(circle)),
            share === 0
              ? null
              : h.svg
                  .attrs(layer)
                  .class("absolute inset-0 size-16 text-primary")
                  .children(
                    h.circle.attrs({
                      ...circle,
                      "stroke-dasharray": `${length * share} ${length}`,
                      "stroke-linecap": "round",
                      transform: "rotate(-90 20 20)",
                    })
                  )
          ),
        bar.value(h.span.class("sr-only"))
      ),
  });
};
