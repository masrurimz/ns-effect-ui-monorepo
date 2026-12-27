import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

const base =
  "group/empty flex w-full min-w-0 flex-col items-center justify-center text-center text-balance";

const variants = {
  default: "",
  outline: "rounded-lg border border-dashed",
} as const;

const sizes = {
  default: "gap-5 px-6 py-12",
  sm: "gap-3 px-4 py-6",
} as const;

export type EmptyVariant = keyof typeof variants;

export type EmptySize = keyof typeof sizes;

interface ClassOption {
  readonly class?: string | undefined;
}

interface EmptyOptions extends ClassOption {
  readonly variant?: EmptyVariant | undefined;
  readonly size?: EmptySize | undefined;
}

export const emptyVariants = (options: EmptyOptions = {}): string =>
  cn(
    base,
    variants[options.variant ?? "default"],
    sizes[options.size ?? "default"],
    options.class
  );

export const Empty = <Msg>(h: Html.H<Msg>, options: EmptyOptions = {}) =>
  h.div
    .class(emptyVariants(options))
    .attr("data-size", options.size ?? "default");

export const EmptyHeader = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(cn("flex max-w-sm flex-col items-center gap-1.5", options.class));

const media = {
  default:
    "mb-1 [&_svg]:size-8 [&_svg]:text-muted-foreground group-data-[size=sm]/empty:mb-0 group-data-[size=sm]/empty:[&_svg]:size-6",
  icon:
    "mb-2 size-10 rounded-lg border bg-muted text-foreground shadow-sm [&_svg]:size-5 " +
    "group-data-[size=sm]/empty:mb-1 group-data-[size=sm]/empty:size-8 group-data-[size=sm]/empty:[&_svg]:size-4",
} as const;

export type EmptyMediaVariant = keyof typeof media;

export const EmptyMedia = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption & {
    readonly variant?: EmptyMediaVariant | undefined;
  } = {}
) =>
  h.div
    .class(
      cn(
        "flex shrink-0 items-center justify-center",
        media[options.variant ?? "default"],
        options.class
      )
    )
    .attr("aria-hidden", "true");

export const EmptyTitle = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.p.class(
    cn(
      "text-foreground text-sm font-medium group-data-[size=sm]/empty:text-[13px]",
      options.class
    )
  );

export const EmptyDescription = <Msg>(
  h: Html.H<Msg>,
  options: ClassOption = {}
) =>
  h.p.class(
    cn(
      "text-muted-foreground text-[13px] leading-5 group-data-[size=sm]/empty:text-xs " +
        "[&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-3",
      options.class
    )
  );

export const EmptyContent = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn(
      "flex w-full max-w-sm flex-wrap items-center justify-center gap-2",
      options.class
    )
  );
