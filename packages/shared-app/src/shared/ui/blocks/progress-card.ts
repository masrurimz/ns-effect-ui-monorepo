import type { Html } from "effect/ui/html";

import { Card } from "#ui/card";

import { ProgressRing } from "./progress-ring.ts";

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
) =>
  Card(h, { size: "list" }).children(
    h.div.class("flex min-w-0 flex-row items-center gap-4.5 p-4").children(
      ProgressRing(h, {
        done: options.done,
        label: options.label,
        total: options.total,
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
