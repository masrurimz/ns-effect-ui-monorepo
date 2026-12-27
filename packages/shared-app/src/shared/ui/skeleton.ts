import type { Html } from "effect/ui/html"
import { cn } from "#lib/cn"

const base = "block shrink-0 animate-pulse bg-muted motion-reduce:animate-none"

const shapes = {
  default: "rounded-md",
  text: "h-3 w-full rounded-sm",
  circle: "rounded-full"
} as const

export type SkeletonShape = keyof typeof shapes

interface SkeletonOptions {
  readonly shape?: SkeletonShape | undefined
  readonly class?: string | undefined
}

/** The skeleton's classes, for an element that should pulse like one. */
export const skeletonVariants = (options: SkeletonOptions = {}): string =>
  cn(base, shapes[options.shape ?? "default"], options.class)

/**
 * A placeholder block in the shape of content still loading. Size it with
 * classes: `Skeleton(h, { class: "h-4 w-32" })`. It's hidden from assistive
 * technology, so mark the region that loads with `aria-busy`.
 */
export const Skeleton = <Msg>(h: Html.H<Msg>, options: SkeletonOptions = {}) =>
  h.span.class(skeletonVariants(options)).attr("aria-hidden", "true")
