import type { Component } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { Progress } from "effect/ui/kit";

import { cn } from "./cn.ts";

type ProgressParts = Component.Headless.Parts<typeof Progress>;

const sizes = { sm: "sm", md: "md", lg: "lg" } as const;

const variants = {
  default: "default",
  success: "success",
  destructive: "destructive",
} as const;

export type ProgressSize = keyof typeof sizes;

export type ProgressVariant = keyof typeof variants;

interface ClassOption {
  readonly class?: string | undefined;
}

export const ProgressRoot = <Msg>(
  h: Html.H<Msg>,
  progress: ProgressParts,
  options: ClassOption & {
    readonly size?: ProgressSize | undefined;
    readonly variant?: ProgressVariant | undefined;
  } = {}
) =>
  progress.root(
    h.div
      .class(
        cn(
          "group/progress grid w-full grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2",
          options.class
        )
      )
      .attrs({
        "data-size": sizes[options.size ?? "md"],
        "data-variant": variants[options.variant ?? "default"],
      })
  );

export const ProgressLabel = <Msg>(
  h: Html.H<Msg>,
  progress: ProgressParts,
  options: ClassOption = {}
) =>
  progress.label(
    h.span.class(cn("text-foreground text-[13px] font-medium", options.class))
  );

export const ProgressValue = <Msg>(
  h: Html.H<Msg>,
  progress: ProgressParts,
  options: ClassOption = {}
) =>
  progress.value(
    h.span.class(
      cn("text-muted-foreground text-[13px] tabular-nums", options.class)
    )
  );

export const ProgressTrack = <Msg>(
  h: Html.H<Msg>,
  progress: ProgressParts,
  options: ClassOption = {}
) =>
  progress.track(
    h.div.class(
      cn(
        "bg-secondary col-span-2 h-2 overflow-hidden rounded-full group-data-[size=sm]/progress:h-1 " +
          "group-data-[size=lg]/progress:h-3",
        options.class
      )
    )
  );

export const ProgressIndicator = <Msg>(
  h: Html.H<Msg>,
  progress: ProgressParts,
  options: ClassOption = {}
) =>
  progress.indicator(
    h.div.class(
      cn(
        "bg-brand h-full rounded-full transition-[width] duration-300 ease-out " +
          "data-[indeterminate]:animate-indeterminate data-[indeterminate]:w-2/5 " +
          "group-data-[variant=success]/progress:bg-success group-data-[variant=destructive]/progress:bg-destructive",
        options.class
      )
    )
  );
