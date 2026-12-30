import { Button as KitButton, type ButtonElement, type ButtonProps } from "effect/ui/kit"
import { cn } from "#lib/cn"

const base =
  "inline-flex h-8.5 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-3.5 " +
  "text-[13px] leading-none font-medium whitespace-nowrap no-underline select-none " +
  "transition-[background-color,border-color,color,opacity] duration-fast active:translate-y-px " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&_svg]:size-[15px] [&_svg]:shrink-0 " +
  "data-[loading]:before:size-3 data-[loading]:before:animate-spin data-[loading]:before:rounded-full " +
  "data-[loading]:before:border-2 data-[loading]:before:border-current data-[loading]:before:border-r-transparent"

const variants = {
  default: "bg-primary text-primary-foreground hover:bg-primary/85",
  secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
  outline: "border-input bg-background text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground",
  ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
  brand: "bg-brand-soft text-brand-soft-foreground hover:bg-brand-soft/85",
  destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/85",
  link: "h-auto px-0 text-foreground underline underline-offset-4",
  surface: "bg-card text-foreground hover:bg-accent",
  field: "border-input bg-card text-foreground active:translate-y-0",
  muted: "text-muted-foreground hover:bg-accent hover:text-foreground",
  bare: "justify-start gap-3 text-left whitespace-normal active:translate-y-0",
  row: "w-full justify-start gap-3 rounded-none text-left font-normal whitespace-normal hover:bg-accent/60 active:translate-y-0 focus-visible:-outline-offset-2 data-[selected]:bg-secondary data-[selected]:font-semibold",
  "row-destructive": "w-full justify-start gap-3 rounded-none text-left font-normal whitespace-normal text-destructive hover:bg-accent/60 active:translate-y-0 focus-visible:-outline-offset-2"
} as const

const sizes = {
  default: "",
  sm: "h-7 rounded-sm px-2.5 text-xs",
  lg: "h-10 px-5 text-sm",
  icon: "w-8.5 px-0",
  "icon-sm": "h-7 w-7 rounded-sm px-0",
  touch: "h-11 rounded-xl px-4 text-sm font-semibold [&_svg]:size-4",
  "touch-lg": "h-12 rounded-xl px-5 text-base font-semibold [&_svg]:size-5",
  "touch-icon": "h-11 w-11 rounded-full px-0 [&_svg]:size-5",
  "touch-icon-sm": "h-11 w-11 rounded-full px-0 [&_svg]:size-4",
  "touch-field": "h-12 rounded-xl px-4 text-base font-normal [&_svg]:size-4",
  "touch-option": "h-12 rounded-xl px-4 text-base leading-snug [&_svg]:size-4",
  "touch-inline": "h-auto min-h-11 rounded-lg px-0 text-base leading-snug font-normal",
  "touch-link": "h-auto min-h-11 rounded-md px-0 text-sm font-semibold",
  fab: "size-14 rounded-full shadow-float px-0 [&_svg]:size-6",
  "touch-row": "h-auto min-h-15 px-4 py-2 text-base leading-snug [&_svg]:size-5",
  pill: "h-11 rounded-full px-4 text-sm font-semibold [&_svg]:size-4",
  "pill-sm": "h-9 rounded-full px-3 text-sm font-semibold [&_svg]:size-4",
  "phone-action":
    "h-14.5 w-15 flex-col gap-0.5 rounded-2xl px-0 text-xs leading-3.5 font-semibold [&_svg]:size-5"
} as const

export type ButtonVariant = keyof typeof variants
export type ButtonSize = keyof typeof sizes

/** The button's classes, for an element that should look like one: a link, a kit trigger. */
export const buttonVariants = (
  options: {
    readonly variant?: ButtonVariant | undefined
    readonly size?: ButtonSize | undefined
    readonly class?: string | undefined
  } = {}
): string => cn(base, variants[options.variant ?? "default"], sizes[options.size ?? "default"], options.class)

/**
 * The kit's Button with a look. Pass the message for a press as `onPress`
 * and chain the label: `Button(h, { variant: "outline", onPress }).children("Save")`.
 * `loading` shows a spinner and keeps the button focusable while it's disabled.
 */
export const Button = <Msg, R = never>(
  h: { readonly button: ButtonElement<Msg> },
  options: {
    readonly variant?: ButtonVariant | undefined
    readonly size?: ButtonSize | undefined
    readonly class?: string | undefined
    readonly loading?: boolean | undefined
    readonly element?: ButtonElement<Msg, R> | undefined
    readonly props?: ButtonProps | undefined
    readonly onPress?: NoInfer<Msg> | undefined
  } = {}
): ButtonElement<Msg, R> =>
  KitButton<Msg, R>(h, {
    element: options.element,
    onPress: options.onPress,
    props: options.loading === true
      ? { ...options.props, disabled: true, focusableWhenDisabled: true }
      : options.props
  })
    .class(buttonVariants(options))
    .attr("data-loading", options.loading === true ? "" : undefined)
