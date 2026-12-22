import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

const base = "block shrink-0 animate-pulse bg-muted motion-reduce:animate-none";

const forms = {
  default: "rounded-md",
  text: "h-3 w-full rounded-sm",
  circle: "rounded-full",
} as const;

export type SkeletonForm = keyof typeof forms;

interface SkeletonOptions {
  readonly form?: SkeletonForm | undefined;
  readonly class?: string | undefined;
}

export const skeletonVariants = (options: SkeletonOptions = {}): string =>
  cn(base, forms[options.form ?? "default"], options.class);

export const Skeleton = <Msg>(h: Html.H<Msg>, options: SkeletonOptions = {}) =>
  h.span.class(skeletonVariants(options)).attr("aria-hidden", "true");
