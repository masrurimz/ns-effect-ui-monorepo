import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { APP_TITLE } from "../ui/blocks/index.ts";

type AuthDrawing = "ring" | "none";

const drawing: AuthDrawing = "ring";

const appName: string = APP_TITLE;

export interface AuthLayoutOptions<Msg> {
  readonly children: View.Children<Msg, never>;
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
  desktop: "block h-auto w-[min(830px,105vh)]",
  phone: "block h-auto w-[min(340px,84vw)]",
} as const;

const RingDrawing = <Msg>(
  h: Html.H<Msg>,
  progress: number,
  look: keyof typeof ringLooks
) =>
  h.svg
    .attrs({
      "aria-hidden": "true",
      class: ringLooks[look],
      fill: "none",
      "stroke-linecap": "round",
      "stroke-width": "10",
      viewBox: "-55 -55 110 110",
    })
    .children(
      Arr.map(segmentPaths, (path, index) =>
        h.path
          .attrs({ d: path })
          .class(
            index < progress
              ? "stroke-brand opacity-65 transition duration-300 motion-reduce:transition-none"
              : "stroke-muted transition duration-300 motion-reduce:transition-none"
          )
      )
    );

const cardLooks = {
  none: "relative z-10 m-2 flex w-auto flex-col gap-5 rounded-4xl bg-card p-6 text-card-foreground shadow-float min-[600px]:mx-auto min-[600px]:w-107.5 min-[600px]:rounded-3xl min-[600px]:p-8",
  ring: "relative z-10 mt-auto mx-2 mb-2 flex w-auto flex-col gap-5 rounded-4xl bg-card p-6 text-card-foreground shadow-float min-[600px]:mx-auto min-[600px]:w-107.5 min-[600px]:rounded-3xl min-[600px]:p-8",
} as const;

const spacerLooks = {
  none: "min-h-0 flex-1",
  ring: "hidden min-h-0 flex-1 min-[600px]:block",
} as const;

export const AuthLayout = <Msg>(
  h: Html.H<Msg>,
  options: AuthLayoutOptions<Msg>
) => {
  const progress = Num.clamp({ maximum: 6, minimum: 0 })(
    Math.trunc(options.progress)
  );

  const ring =
    drawing === "ring"
      ? [
          h.div
            .class(
              "grid min-h-0 flex-1 place-items-center px-4 pt-14 pb-2 min-[600px]:hidden"
            )
            .children(RingDrawing(h, progress, "phone")),
          h.div
            .class(
              "pointer-events-none absolute inset-0 hidden place-items-center min-[600px]:grid"
            )
            .children(RingDrawing(h, progress, "desktop")),
        ]
      : null;

  return h.main
    .class(
      "relative flex min-h-full w-full flex-col gap-0 overflow-hidden bg-brand-wash text-foreground"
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
        .class(cardLooks[drawing])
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
          ...options.children
        ),
      h.div.class(spacerLooks[drawing])
    );
};
