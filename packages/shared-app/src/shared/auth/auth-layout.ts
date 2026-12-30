import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { cn } from "#lib/cn";

import { APP_TITLE } from "../ui/blocks/index.ts";

type AuthDrawing = "ring" | "none";

const drawing: AuthDrawing = "ring";

const appName: string = APP_TITLE;

export interface AuthLayoutOptions<Msg, C extends View.Children<Msg>> {
  readonly children: C;
  readonly detail: string | null;
  readonly progress: number;
  readonly title: string;
}

const pointOnRing = (degrees: number) => {
  const radians = (degrees * Math.PI) / 180;

  return `${(40 * Math.sin(radians)).toFixed(2)} ${(-40 * Math.cos(radians)).toFixed(2)}`;
};

const segmentPaths = Arr.map(
  [0, 1, 2, 3, 4, 5],
  (index) =>
    `M${pointOnRing(index * 60 + 11)}A40 40 0 0 1 ${pointOnRing(index * 60 + 49)}`
);

const ringLooks = {
  desktop: "block aspect-square w-[min(830px,105vh)]",
  phone:
    "mx-auto block min-h-0 w-full flex-1 max-h-[340px] max-w-[min(340px,84vw)]",
} as const;

const ringTones = {
  lit: "absolute inset-0 size-full text-lit",
  unlit: "absolute inset-0 size-full text-brand-soft dark:text-brand-wash",
} as const;

const RingLayer = <Msg>(
  h: Html.H<Msg>,
  shown: number,
  tone: keyof typeof ringTones
) =>
  h.svg
    .attrs({
      class: ringTones[tone],
      fill: "none",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-width": "10",
      viewBox: "-55 -55 110 110",
    })
    .children(
      Arr.map(segmentPaths, (path, index) =>
        h.path
          .attrs({ d: path, "stroke-opacity": index < shown ? "1" : "0" })
          .class(
            "transition-[stroke-opacity] duration-300 motion-reduce:transition-none"
          )
      )
    );

const RingDrawing = <Msg>(
  h: Html.H<Msg>,
  progress: number,
  look: keyof typeof ringLooks
) =>
  h.div
    .attr("aria-hidden", "true")
    .class(cn("relative", ringLooks[look]))
    .children(RingLayer(h, 6, "unlit"), RingLayer(h, progress, "lit"));

const cardMargins = {
  none: "m-2",
  ring: "mt-auto mx-2 mb-2",
} as const;

const spacerLooks = {
  none: "min-h-0 flex-1",
  ring: "hidden min-h-0 flex-1 min-[600px]:block",
} as const;

export const AuthLayout = <Msg, C extends View.Children<Msg>>(
  h: Html.H<Msg>,
  options: AuthLayoutOptions<Msg, C>
) => {
  const progress = Num.clamp({ maximum: 6, minimum: 0 })(
    Math.trunc(options.progress)
  );

  const ring =
    drawing === "ring"
      ? [
          h.div
            .class(
              "flex min-h-0 flex-1 flex-col px-4 py-2 min-[600px]:hidden [@media(max-height:500px)]:hidden"
            )
            .children(RingDrawing(h, progress, "phone")),
          h.div
            .class(
              "pointer-events-none absolute inset-0 hidden place-items-center overflow-hidden min-[600px]:grid"
            )
            .children(RingDrawing(h, progress, "desktop")),
        ]
      : null;

  return h.main
    .class(
      "relative flex h-full w-full flex-col gap-0 bg-brand-wash text-foreground dark:bg-frame"
    )
    .children(
      h.p
        .class(
          "pointer-events-none absolute top-4 start-5 z-10 m-0 text-base font-semibold text-brand min-[600px]:top-7 min-[600px]:start-8"
        )
        .children(appName),
      ring,
      h.div.class(spacerLooks[drawing]),
      h.section
        .class(
          "relative z-10 flex w-auto flex-col gap-5 rounded-4xl bg-card p-6 text-card-foreground shadow-float min-[600px]:mx-auto min-[600px]:w-107.5 min-[600px]:rounded-3xl min-[600px]:p-8",
          cardMargins[drawing]
        )
        .children(
          h.div
            .class("flex flex-col gap-2")
            .children(
              h.h1
                .class("m-0 text-3xl leading-9 font-semibold tracking-tight")
                .children(options.title),
              options.detail === null
                ? null
                : h.p
                    .class("m-0 text-base leading-6 text-muted-foreground")
                    .children(options.detail)
            ),
          options.children
        ),
      h.div.class(spacerLooks[drawing])
    );
};
