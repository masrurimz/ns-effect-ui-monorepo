import { cn } from "#lib/cn"

const base = "relative translate-x-[var(--swipe-movement-x,0px)] translate-y-[var(--swipe-movement-y,0px)] " +
  "cursor-grab select-none transition-[translate,opacity,box-shadow] duration-200 ease-out " +
  "data-[swiping]:cursor-grabbing data-[swiping]:shadow-float " +
  "data-[swipe-direction]:pointer-events-none data-[swipe-direction]:opacity-0 " +
  "data-[swipe-direction=right]:translate-x-[calc(var(--swipe-movement-x,0px)_+_100%)] " +
  "data-[swipe-direction=left]:translate-x-[calc(var(--swipe-movement-x,0px)_-_100%)] " +
  "data-[swipe-direction=down]:translate-y-[calc(var(--swipe-movement-y,0px)_+_100%)] " +
  "data-[swipe-direction=up]:translate-y-[calc(var(--swipe-movement-y,0px)_-_100%)]"

const variants = {
  plain: "",
  row: "flex items-center gap-3 bg-card px-3.5 py-2.5 text-[13px] text-foreground",
  card: "rounded-lg border bg-popover p-3.5 text-[13px] text-foreground shadow-sm",
  banner: "flex items-center gap-3 rounded-md border bg-brand-wash px-3.5 py-2.5 text-[13px] text-foreground"
} as const

export type SwipeVariant = keyof typeof variants

/**
 * The classes of an element that `Swipe.TrackSwipe` moves. It follows the
 * finger through `--swipe-movement-x` / `--swipe-movement-y`, goes back on
 * a cancel with its own transition, and on a dismissal keeps going out of
 * its track in `data-swipe-direction` while it fades. Render `data-swiping`
 * from `Started` to lift it while it is held. Render `data-swipe-direction`
 * yourself when a button dismisses it, so the keyboard gets the same exit.
 * The exit takes 200ms: remove the element after it, as from a Command that
 * sleeps that long.
 */
export const swipeVariants = (
  options: { readonly variant?: SwipeVariant | undefined; readonly class?: string | undefined } = {}
): string => cn(base, variants[options.variant ?? "plain"], options.class)

/**
 * A wrapper for one item of a list whose items swipe away. Once the item
 * inside has `data-swipe-direction`, the wrapper waits for the exit and
 * then folds its height to zero, so the items below slide up instead of
 * jumping. Its one child must have no padding or border of its own (a plain
 * `div` around a card, or a track), or the fold stops at their height.
 * Space the list with padding on the wrappers (`pb-2`), not a gap, and
 * remove the item 340ms after it starts leaving.
 */
export const swipeCollapseVariants = (options: { readonly class?: string | undefined } = {}): string =>
  cn(
    "grid grid-rows-[1fr] transition-[grid-template-rows,padding] duration-200 ease-out [&>*]:min-h-0",
    "has-[[data-swipe-direction]]:grid-rows-[0fr] has-[[data-swipe-direction]]:overflow-hidden",
    "has-[[data-swipe-direction]]:p-0 has-[[data-swipe-direction]]:delay-120",
    options.class
  )

/** The well a swiped row sits in. It clips the row's exit and shows what lies under it. */
export const swipeTrackVariants = (options: { readonly class?: string | undefined } = {}): string =>
  cn("relative isolate overflow-hidden rounded-md bg-muted", options.class)

/** The layer under a row, uncovered as the row moves: put one action label at each end. */
export const swipeUnderlayVariants = (options: { readonly class?: string | undefined } = {}): string =>
  cn(
    "absolute inset-0 -z-10 flex items-center justify-between px-4 text-[13px] font-medium",
    "[&_svg]:size-4 [&_svg]:shrink-0",
    options.class
  )

const tones = {
  muted: "text-muted-foreground",
  brand: "text-brand",
  destructive: "text-destructive",
  success: "text-success"
} as const

export type SwipeActionTone = keyof typeof tones

/** One label in the underlay: what a swipe toward it will do. */
export const swipeActionVariants = (
  options: { readonly tone?: SwipeActionTone | undefined; readonly class?: string | undefined } = {}
): string => cn("inline-flex items-center gap-1.5", tones[options.tone ?? "muted"], options.class)
