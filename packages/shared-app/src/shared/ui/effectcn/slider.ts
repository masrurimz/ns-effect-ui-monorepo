import type { Component, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Slider } from "effect/ui/kit";

import { cn } from "./cn.ts";

export type SliderParts = Component.Headless.Parts<typeof Slider>;

interface ClassOption {
  readonly class?: string | undefined;
}

export const SliderRoot = <Msg>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption = {}
) =>
  slider.root(
    h.div.class(
      cn(
        "flex w-full min-w-40 flex-col gap-2",
        "data-[orientation=vertical]:h-45 data-[orientation=vertical]:w-auto data-[orientation=vertical]:min-w-0 data-[orientation=vertical]:flex-row",
        options.class
      )
    )
  );

export const SliderHeader = <Msg>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption = {}
) =>
  h.div
    .class(
      cn(
        "flex items-baseline justify-between gap-3 data-[disabled]:opacity-50",
        options.class
      )
    )
    .attr("data-disabled", slider.disabled ? "" : undefined);

export const SliderLabel = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.label.class(cn("text-[13px] font-medium", options.class));

export const SliderValue = <Msg>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption = {}
) =>
  slider.value(
    h.output.class(
      cn("text-muted-foreground text-xs tabular-nums", options.class)
    )
  );

export const SliderControl = <Msg>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption = {}
) =>
  slider.control(
    h.div.class(
      cn(
        "relative flex h-5 w-full cursor-pointer touch-none items-center px-2 select-none",
        "data-[orientation=vertical]:h-full data-[orientation=vertical]:w-5 data-[orientation=vertical]:flex-col data-[orientation=vertical]:px-0 data-[orientation=vertical]:py-2",
        "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        options.class
      )
    )
  );

export const SliderTrack = <Msg>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption = {}
) =>
  slider.track(
    h.div.class(
      cn(
        "bg-foreground/12 relative h-1 flex-1 rounded-full",
        "data-[orientation=vertical]:h-auto data-[orientation=vertical]:w-1",
        options.class
      )
    )
  );

export const SliderIndicator = <Msg>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption = {}
) =>
  slider.indicator(
    h.div.class(
      cn(
        "bg-brand absolute inset-y-0 left-[var(--slider-indicator-start)] w-[var(--slider-indicator-size)] rounded-[inherit]",
        "data-[orientation=vertical]:inset-x-0 data-[orientation=vertical]:top-auto data-[orientation=vertical]:bottom-[var(--slider-indicator-start)]",
        "data-[orientation=vertical]:h-[var(--slider-indicator-size)] data-[orientation=vertical]:w-auto",
        options.class
      )
    )
  );

export const SliderThumb = <Msg, I extends View.PartTarget<"input">>(
  h: Html.H<Msg>,
  slider: SliderParts,
  options: ClassOption & {
    readonly input: I;
    readonly index?: number | undefined;
  }
) =>
  slider.thumb({
    element: h.div.class(
      cn(
        "border-brand bg-background absolute top-1/2 left-[var(--slider-thumb-position)] size-4 -translate-1/2 rounded-full border-[1.5px] shadow-sm",
        "hover:ring-brand/15 data-[dragging]:ring-brand/15 transition-shadow duration-150 hover:ring-4 data-[dragging]:ring-4",
        "has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
        "data-[orientation=vertical]:top-auto data-[orientation=vertical]:bottom-[var(--slider-thumb-position)] data-[orientation=vertical]:left-1/2 data-[orientation=vertical]:translate-y-1/2",
        "data-[disabled]:ring-0",
        options.class
      )
    ),
    input: options.input,
    index: options.index,
  });
