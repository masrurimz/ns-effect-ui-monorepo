import type { Html } from "effect/ui/html"
import { Button as KitButton, type ButtonElement, type ButtonProps } from "effect/ui/kit"
import { cn } from "#lib/cn"

const base =
  "inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-4 " +
  "text-sm leading-none font-medium whitespace-nowrap no-underline select-none " +
  "transition-[background-color,border-color,color,opacity,scale] duration-press ease-press " +
  "active:scale-(--press-scale) data-[disabled]:active:scale-100 " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&[data-loading][data-disabled]]:opacity-100 [&_svg]:size-[15px] [&_svg]:shrink-0 " +
  "data-[loading]:before:size-3 data-[loading]:before:animate-spin data-[loading]:before:rounded-full " +
  "data-[loading]:before:border-2 data-[loading]:before:border-current data-[loading]:before:border-r-transparent"

const variants = {
  default: "bg-primary text-primary-foreground hover:bg-primary/85",
  secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
  track: "bg-track text-foreground hover:bg-accent dark:bg-secondary",
  outline: "border-input bg-card text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground",
  ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
  "brand-text": "text-brand hover:bg-accent hover:text-brand-soft-foreground",
  brand: "bg-brand-soft text-brand-soft-foreground hover:bg-brand-soft/85",
  "brand-solid": "bg-brand text-brand-foreground hover:bg-brand/85",
  "brand-ghost": "bg-transparent text-brand hover:bg-accent",
  "brand-active": "bg-brand-soft text-brand-soft-foreground hover:bg-brand-soft/85 font-semibold",
  destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/85",
  "sheet-cancel": "bg-secondary text-secondary-foreground hover:bg-accent max-sm:bg-primary max-sm:text-primary-foreground max-sm:hover:bg-primary/85",
  "sheet-confirm": "bg-destructive text-destructive-foreground hover:bg-destructive/85 max-sm:bg-transparent max-sm:text-destructive max-sm:hover:bg-destructive/10",
  link: "h-auto px-0 text-foreground underline underline-offset-4",
  surface: "bg-card text-foreground hover:bg-accent",
  field: "bg-card/62 text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--border)_55%,transparent)] hover:bg-card hover:shadow-[inset_0_0_0_1px_var(--border)] active:scale-100",
  "field-soft": "bg-background text-foreground hover:bg-accent active:scale-100",
  muted: "text-muted-foreground hover:bg-accent hover:text-foreground",
  bare: "justify-start gap-3 text-left whitespace-normal active:scale-100",
  option: "w-full justify-start gap-3 rounded-sm text-left font-normal whitespace-normal hover:bg-accent active:scale-100 focus-visible:-outline-offset-2 aria-[current]:bg-brand-soft aria-[current]:text-brand-soft-foreground aria-selected:bg-brand-soft aria-selected:text-brand-soft-foreground data-[selected]:bg-brand-soft data-[selected]:text-brand-soft-foreground",
  "option-sheet": "w-full justify-start gap-3 rounded-option-row text-left font-normal whitespace-normal hover:bg-accent active:scale-100 focus-visible:-outline-offset-2 aria-[current]:bg-brand-soft aria-[current]:text-brand-soft-foreground aria-selected:bg-brand-soft aria-selected:text-brand-soft-foreground data-[selected]:bg-brand-soft data-[selected]:text-brand-soft-foreground",
  "option-destructive": "w-full justify-start gap-3 rounded-sm text-left font-normal whitespace-normal text-destructive hover:bg-destructive/10 active:scale-100 focus-visible:-outline-offset-2 aria-[current]:bg-destructive/10 aria-selected:bg-destructive/10 data-[selected]:bg-destructive/10"
} as const

const sizes = {
  default: "",
  sm: "h-7 rounded-sm px-2.5 text-xs",
  lg: "h-10 px-5 text-sm",
  icon: "w-9.5 px-0",
  "icon-sm": "size-7 rounded-sm px-0",
  touch: "h-11 rounded-xl px-[18px] text-sm font-bold squircle [&_svg]:size-4",
  "touch-lg": "h-12 rounded-xl px-5 text-base font-bold squircle [&_svg]:size-5",
  "touch-icon": "h-11 w-11 rounded-xl px-0 squircle [&_svg]:size-5",
  "touch-field": "h-13 rounded-md px-4 text-base font-normal [&_svg]:size-4",
  "touch-option": "h-12 px-4 text-base leading-snug [&_svg]:size-4",
  "touch-inline": "h-auto min-h-11 rounded-lg px-0 text-base leading-snug font-normal",
  "touch-link": "h-auto min-h-11 rounded-md px-0 text-sm font-semibold",
  "add-row": "h-11 self-start justify-start gap-[7px] border-0 px-2 text-sm font-semibold [&_svg]:size-4!",
  "sheet-action": "h-11 font-bold max-sm:h-[52px] max-sm:text-base",
  "phone-action": "h-[58px] w-[62px] flex-col gap-0.5 rounded-[26px] border-0 px-0 text-[12.5px] leading-4 font-bold shadow-[0_8px_20px_-8px_rgb(0_0_0/0.53)] squircle active:scale-(--press-scale-action) [&_svg]:size-[21px]!",
  "phone-group": "h-14 px-5 text-sm font-bold squircle rounded-action " +
    "supports-[corner-shape:squircle]:rounded-action-squircle active:scale-(--press-scale-action) [&_svg]:size-5",
  bar: "h-9 rounded-xl px-3.5 text-sm font-semibold squircle [&_svg]:size-4",
  decision: "h-11 rounded-xl px-3.5 text-[14.5px] leading-5 font-semibold squircle [&_svg]:size-[17px]",
  month: "h-13 rounded-[14px] px-0 text-sm font-semibold squircle",
  "decision-sm": "h-9 rounded-lg px-3.5 text-[13.5px] leading-5 font-semibold squircle [&_svg]:size-4",
  "filter-trigger": "h-9 rounded-[12px] px-3.5 text-sm font-semibold squircle [&_svg]:size-4",
  "menu-row": "h-[31px] min-h-0 justify-start rounded-[10px] px-2.5 text-[13.5px] leading-5",
  header: "h-auto min-h-13.5 justify-start gap-2.75 px-2.5 rounded-md",
  "header-toggle": "pe-11.5 h-auto min-h-13.5 justify-start gap-2.75 px-2.5 rounded-md",
  "search-row": "h-9.5 w-full justify-start gap-2.5 pe-2 ps-3 rounded-[12px]",
  "search-row-sheet": "h-11.5 w-full justify-start gap-2.5 px-3.5 rounded-search text-base [&_svg]:size-[18px]",
  row: "h-auto min-h-11 justify-start gap-3.25 px-3 py-1.5",
  "bare-tile": "h-auto justify-center px-0",
  "tree-toggle": "h-9.5 w-8.5 rounded-md px-0 [&_svg]:size-3.75",
  "tree-toggle-touch": "size-11 rounded-md px-0 [&_svg]:size-5",
  "sheet-option": "h-auto min-h-14 px-3 py-[9px] text-base leading-snug [&_svg]:size-5",
  "touch-row": "h-auto min-h-15 px-4 py-2 text-base leading-snug [&_svg]:size-5",
  "touch-row-child": "h-auto min-h-15 px-4 py-2 ps-10 text-base leading-snug [&_svg]:size-5",
  "panel-back": "h-7 min-h-11 justify-start rounded-sm px-0 text-xs",
  "row-trigger": "focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none h-auto min-h-0 w-full min-w-0 justify-between gap-2.5 border-0 px-0 py-0 text-start text-base leading-[22px] whitespace-normal active:scale-100 [&_svg]:size-[18px]!",
  "list-row": "focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none h-auto min-h-0 w-full min-w-0 justify-between gap-3 border-0 px-0 py-0 text-start whitespace-normal active:scale-100",
  "date-trigger": "focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none h-auto w-full min-w-0 border-0 rounded-sm px-0 py-0 text-start text-base leading-[22px] font-semibold whitespace-normal [&_svg]:size-[18px]!",
  "date-trigger-hero": "focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none h-auto w-full min-w-0 border-0 rounded-sm px-0 py-0 text-start text-hero leading-8 font-bold tracking-[-0.025em] whitespace-normal [&_svg]:size-[18px]!",
  pill: "h-11 rounded-full px-4 text-sm font-semibold [&_svg]:size-4",
  "pill-sm": "h-9 rounded-full px-3 text-sm font-semibold [&_svg]:size-4"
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

/** A link that looks like a button: `ButtonLink(h, { href }).children("Invite")`. */
export const ButtonLink = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly class?: string | undefined
    readonly href: string
    readonly size?: ButtonSize | undefined
    readonly variant?: ButtonVariant | undefined
  }
) => h.a.attr("href", options.href).class(buttonVariants(options))
