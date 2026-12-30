import type { Html } from "effect/ui/html";
import { Progress } from "effect/ui/kit";

import { Card } from "#ui/card";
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

export interface ProgressCardOptions {
  readonly detail: string;
  readonly detailId?: string | undefined;
  readonly done: number;
  readonly label: string;
  readonly title: string;
  readonly total: number;
}

export const ProgressCard = <Msg>(
  h: Html.H<Msg>,
  options: ProgressCardOptions
) => {
  const { done, total } = options;

  const share = total === 0 ? 0 : Math.min(done / total, 1);

  return Card(h, { size: "list" }).children(
    h.div.class("flex min-w-0 flex-row items-center gap-4.5 p-4").children(
      Progress(h, {
        props: {
          max: Math.max(total, 1),
          value: done,
          valueText: `${done} of ${total} done`,
        },
        view: (bar) =>
          ProgressRoot(h, bar, { class: "contents" }).children(
            bar.label(h.span.class("sr-only")).children(options.label),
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
      }),
      h.div
        .class("flex min-w-0 flex-col")
        .children(
          h.p.class("m-0 text-bar-title").children(options.title),
          h.p
            .attr("id", options.detailId)
            .class("m-0 text-sm leading-5 text-muted-foreground tabular-nums")
            .children(options.detail)
        )
    )
  );
};
