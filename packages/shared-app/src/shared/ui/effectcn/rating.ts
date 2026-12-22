import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { RadioGroup } from "effect/ui/kit";

import { cn } from "./cn.ts";

type RadioGroupParts = Component.Headless.Parts<typeof RadioGroup>;

interface ClassOption {
  readonly class?: string | undefined;
}

const sizes = {
  sm: "[&_svg]:size-4",
  default: "[&_svg]:size-5",
  lg: "[&_svg]:size-7",
} as const;

export type RatingSize = keyof typeof sizes;

const starPath =
  "M12 2.75l2.83 5.73 6.32.92-4.57 4.46 1.08 6.3L12 17.18l-5.66 2.98 1.08-6.3-4.57-4.46 6.32-.92L12 2.75z";

const star = <Msg>(h: Html.H<Msg>) =>
  h
    .el("svg")
    .attrs({
      viewBox: "0 0 24 24",
      fill: "currentColor",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    .children(h.el("path").attr("d", starPath));

export const ratingItems = (max = 5): readonly { readonly value: string }[] =>
  Array.from({ length: max }, (_, index) => ({ value: String(index + 1) }));

export const RatingRoot = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & { readonly size?: RatingSize | undefined } = {}
) =>
  radioGroup.root(
    h.div.class(
      cn(
        "inline-flex items-center gap-0.5 data-[disabled]:opacity-50",
        "[&:not([data-disabled],[data-readonly]):has(>[role=radio]:hover)>[role=radio]]:text-brand",
        "[&:not([data-disabled],[data-readonly])>[role=radio]:hover~[role=radio]]:text-muted-foreground/25",
        sizes[options.size ?? "default"],
        options.class
      )
    )
  );

export const RatingStar = <Msg>(
  h: Html.H<Msg>,
  radioGroup: RadioGroupParts,
  options: ClassOption & {
    readonly value: string;
    readonly rating: number | null;
    readonly label?: string | undefined;
  }
) =>
  radioGroup
    .radio({
      element: h.button.class(
        cn(
          "text-muted-foreground/25 inline-grid cursor-pointer place-items-center rounded-xs p-0.5 outline-none",
          "focus-visible:ring-ring/50 transition-[color,scale] duration-150 focus-visible:ring-2",
          "data-[filled]:text-brand active:scale-90",
          "data-[disabled]:cursor-not-allowed data-[readonly]:cursor-default data-[readonly]:active:scale-100",
          options.class
        )
      ),
      value: options.value,
    })
    .attr(
      "data-filled",
      options.rating !== null && Number(options.value) <= options.rating
        ? ""
        : undefined
    )
    .attr(
      "aria-label",
      options.label ??
        (options.value === "1" ? "1 star" : `${options.value} stars`)
    )
    .children(star(h));

export const RatingDisplay = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly value: number;
    readonly max?: number | undefined;
    readonly size?: RatingSize | undefined;
  }
) => {
  const max = options.max ?? 5;

  return h.span
    .class(
      cn(
        "inline-flex items-center gap-1",
        sizes[options.size ?? "default"],
        options.class
      )
    )
    .attrs({ role: "img", "aria-label": `${options.value} out of ${max}` })
    .children(
      Array.from({ length: max }, (_, index) => {
        const share = Math.min(1, Math.max(0, options.value - index));

        return h.span
          .class("relative inline-grid text-muted-foreground/25")
          .children(
            star(h),
            share > 0 &&
              h.span
                .class(
                  "absolute inset-y-0 left-0 grid overflow-hidden text-brand"
                )
                .style({ width: `${share * 100}%` })
                .children(star(h))
          );
      })
    );
};

export const RatingLabel = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(
    cn("text-muted-foreground ml-1.5 text-[13px] tabular-nums", options.class)
  );
