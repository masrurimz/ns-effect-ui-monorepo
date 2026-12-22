import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

const base =
  "inline-block shrink-0 animate-spin rounded-full border-current/20 border-t-current align-middle " +
  "motion-reduce:animate-[spin_1.5s_linear_infinite]";

const variants = {
  default: "text-current",
  brand: "text-brand",
  muted: "text-muted-foreground",
} as const;

const sizes = {
  xs: "size-3 border-[1.5px]",
  sm: "size-3.5 border-2",
  default: "size-4 border-2",
  lg: "size-6 border-[2.5px]",
  xl: "size-8 border-3",
} as const;

export type SpinnerVariant = keyof typeof variants;

export type SpinnerSize = keyof typeof sizes;

interface SpinnerOptions {
  readonly variant?: SpinnerVariant | undefined;
  readonly size?: SpinnerSize | undefined;
  readonly class?: string | undefined;
}

export const spinnerVariants = (options: SpinnerOptions = {}): string =>
  cn(
    base,
    variants[options.variant ?? "default"],
    sizes[options.size ?? "default"],
    options.class
  );

export const Spinner = <Msg>(
  h: Html.H<Msg>,
  options: SpinnerOptions & {
    readonly label?: string | undefined;
    readonly decorative?: boolean | undefined;
  } = {}
) =>
  h.span
    .class(spinnerVariants(options))
    .attrs(
      options.decorative === true
        ? { "aria-hidden": "true" }
        : { role: "status", "aria-label": options.label ?? "Loading" }
    );
