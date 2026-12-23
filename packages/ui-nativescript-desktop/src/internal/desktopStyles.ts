/**
 * The style resolver the desktop hosts share: tag defaults, a fixed set of
 * Tailwind-style utility classes and shadcn-style color tokens, then a subset
 * of inline `style` declarations, resolved to a flat box style in monochrome
 * light and dark palettes.
 */

/** @internal */
export interface RgbaColor {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

/** @internal */
export interface ComputedBoxStyle {
  display: "flex" | "grid" | "block" | "none"
  flexDirection: "column" | "row"
  gridCols: number
  gridTracks?: ReadonlyArray<"fr" | "auto"> | undefined
  columnGap?: number | undefined
  rowGap?: number | undefined
  colStart?: number | undefined
  rowStart?: number | undefined
  colSpan?: number | undefined
  alignItems: "stretch" | "center" | "flex-start" | "flex-end"
  justifyContent: "flex-start" | "center" | "flex-end" | "space-between"
  flexGrow: number
  flexWrap?: boolean | undefined
  flexBasisFull?: boolean | undefined
  srOnly?: boolean | undefined
  gap: number
  padTop: number
  padRight: number
  padBottom: number
  padLeft: number
  marginTop: number
  marginBottom: number
  marginLeft: number
  marginRight: number
  translateX?: number | undefined
  truncate?: boolean | undefined
  breakWords?: boolean | undefined
  overflowHidden?: boolean | undefined
  width?: number | undefined
  height?: number | undefined
  minHeight?: number | undefined
  fullWidth: boolean
  backgroundColor?: RgbaColor | undefined
  borderColor?: RgbaColor | undefined
  borderWidth: number
  borderRadius: number
  color: RgbaColor
  fontSize: number
  fontWeight: "regular" | "medium" | "semibold" | "bold"
  textAlign: "left" | "center" | "right"
  strikethrough: boolean
}

/** @internal */
export const hex = (code: string, alpha = 1): RgbaColor => {
  const n = Number.parseInt(code.replace("#", ""), 16)
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
    a: alpha
  }
}

/** @internal */
export interface ThemePalette {
  readonly background: RgbaColor
  readonly foreground: RgbaColor
  readonly card: RgbaColor
  readonly primary: RgbaColor
  readonly primaryForeground: RgbaColor
  readonly secondary: RgbaColor
  readonly secondaryForeground: RgbaColor
  readonly muted: RgbaColor
  readonly mutedForeground: RgbaColor
  readonly accent: RgbaColor
  readonly border: RgbaColor
  readonly input: RgbaColor
  readonly destructive: RgbaColor
}

/** @internal */
export const lightPalette: ThemePalette = {
  background: hex("#f2f2f2"),
  foreground: hex("#202020"),
  card: hex("#ffffff"),
  primary: hex("#171717"),
  primaryForeground: hex("#ffffff"),
  secondary: hex("#e6e6e6"),
  secondaryForeground: hex("#202020"),
  muted: hex("#e6e6e6"),
  mutedForeground: hex("#646464"),
  accent: hex("#e8e8e8"),
  border: hex("#d9d9d9"),
  input: hex("#cecece"),
  destructive: hex("#e5484d")
}

/** @internal */
export const darkPalette: ThemePalette = {
  background: hex("#0e0e0e"),
  foreground: hex("#eeeeee"),
  card: hex("#1a1a1a"),
  primary: hex("#e5e5e5"),
  primaryForeground: hex("#171717"),
  secondary: hex("#242424"),
  secondaryForeground: hex("#eeeeee"),
  muted: hex("#242424"),
  mutedForeground: hex("#b4b4b4"),
  accent: hex("#2a2a2a"),
  border: hex("#3a3a3a"),
  input: hex("#484848"),
  destructive: hex("#e5484d")
}

/** @internal */
export const paletteOf = (dark: boolean): ThemePalette => dark ? darkPalette : lightPalette

const spacingScale = (token: string): number | undefined => {
  if (token === "px") return 1
  const bracket = /^\[(-?\d+(?:\.\d+)?)(px|rem)?\]$/.exec(token)
  if (bracket) {
    const v = Number.parseFloat(bracket[1]!)
    return bracket[2] === "rem" ? v * 16 : v
  }
  const n = Number.parseFloat(token)
  return Number.isFinite(n) ? n * 4 : undefined
}

const positiveInt = (token: string): number | undefined => {
  const n = Number.parseInt(token, 10)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

const isHidden = (tag: string, attrs: Readonly<Record<string, string | undefined>>): boolean =>
  attrs["hidden"] !== undefined || (tag === "input" && attrs["type"]?.toLowerCase() === "hidden")

const variantBreakpoints: Readonly<Record<string, number>> = { sm: 640, md: 768, lg: 1024, xl: 1280 }

/** The text styles an element takes from its parent when it sets none. @internal */
export type InheritedText = Pick<ComputedBoxStyle, "fontSize" | "fontWeight">

/** Data attributes carried by `group` ancestors, keyed by group name (`""` for a bare `group`). @internal */
export type DesktopGroups = Readonly<Record<string, Readonly<Record<string, string | undefined>>>>

const variantOf = (
  cls: string,
  viewportWidth: number | undefined,
  attrs: Readonly<Record<string, string | undefined>>,
  dark = false,
  groups?: DesktopGroups | undefined
): { readonly utility: string | undefined; readonly applies: boolean } => {
  const cut = cls.indexOf(":")
  if (cut < 0) return { utility: cls, applies: true }
  const negated = cls.startsWith("not-")
  const variant = cls.slice(negated ? "not-".length : 0, cut)
  const rest = variantOf(cls.slice(cut + 1), viewportWidth, attrs, dark, groups)
  if (!rest.applies || rest.utility === undefined) return rest
  const own = singleVariant(variant, rest.utility, viewportWidth, attrs, dark, groups)
  // An unknown variant never applies, so its negation must not either.
  return negated ? { utility: own.utility, applies: variant.startsWith("data-[") && !own.applies } : own
}

const singleVariant = (
  variant: string,
  utility: string,
  viewportWidth: number | undefined,
  attrs: Readonly<Record<string, string | undefined>>,
  dark: boolean,
  groups: DesktopGroups | undefined
): { readonly utility: string; readonly applies: boolean } => {
  if (variant === "dark") return { utility, applies: dark }
  const groupMatch = /^group-(?:data|aria)-\[([a-zA-Z0-9_-]+)(?:=([^\]]*))?\](?:\/([a-zA-Z0-9_-]+))?$/.exec(variant)
  if (groupMatch) {
    const groupAttrs = groups?.[groupMatch[3] ?? ""] ?? {}
    const key = variant.startsWith("group-aria-") ? `aria-${groupMatch[1]}` : `data-${groupMatch[1]}`
    const actual = groupAttrs[key]
    return {
      utility,
      applies: groupMatch[2] === undefined ? actual !== undefined : actual === groupMatch[2]
    }
  }
  if (viewportWidth === undefined) return { utility, applies: false }
  const minPx = /^min-\[(\d+(?:\.\d+)?)px\]$/.exec(variant)?.[1]
  if (minPx !== undefined) return { utility, applies: viewportWidth >= Number(minPx) }
  const maxPx = /^max-\[(\d+(?:\.\d+)?)px\]$/.exec(variant)?.[1]
  if (maxPx !== undefined) return { utility, applies: viewportWidth < Number(maxPx) }
  const dataMatch = /^data-\[([a-zA-Z0-9_-]+)(?:=([^\]]*))?\]$/.exec(variant)
  if (dataMatch) {
    const actual = attrs[`data-${dataMatch[1]}`]
    return { utility, applies: dataMatch[2] === undefined ? actual !== undefined : actual === dataMatch[2] }
  }
  const named = variantBreakpoints[variant.slice(4)]
  if (variant.startsWith("min-") && named !== undefined) return { utility, applies: viewportWidth >= named }
  if (variant.startsWith("max-") && named !== undefined) return { utility, applies: viewportWidth < named }
  return { utility, applies: false }
}

/**
 * Resolves a tag's defaults, then its classes, then its inline `style`.
 * Unknown classes and declarations are ignored.
 *
 * @internal
 */
export const resolveDesktopStyle = (
  tag: string,
  className: string,
  attrs: Readonly<Record<string, string | undefined>>,
  inheritedColor: RgbaColor,
  dark: boolean,
  viewportWidth?: number | undefined,
  groups?: DesktopGroups | undefined,
  inheritedText?: InheritedText | undefined
): ComputedBoxStyle => {
  const pal = paletteOf(dark)

  const isInlineText = tag === "span" || tag === "p" || tag === "h1" || tag === "h2" || tag === "label"
  const style: ComputedBoxStyle = {
    display: "flex",
    flexDirection: tag === "button" ? "row" : "column",
    gridCols: 1,
    alignItems: tag === "button" ? "center" : "stretch",
    justifyContent: tag === "button" ? "center" : "flex-start",
    flexGrow: 0,
    flexWrap: false,
    flexBasisFull: false,
    srOnly: false,
    gap: 0,
    padTop: 0,
    padRight: 0,
    padBottom: 0,
    padLeft: 0,
    marginTop: 0,
    marginBottom: 0,
    marginLeft: 0,
    marginRight: 0,
    width: undefined,
    height: undefined,
    fullWidth: tag === "main" || tag === "section" || tag === "form",
    backgroundColor: undefined,
    borderColor: undefined,
    borderWidth: 0,
    borderRadius: 0,
    color: inheritedColor,
    fontSize: tag === "h1" ? 24 : tag === "h2" ? 16 : inheritedText?.fontSize ?? 14,
    fontWeight: tag === "h1" || tag === "h2" ? "bold" : inheritedText?.fontWeight ?? "regular",
    textAlign: tag === "button" ? "center" : "left",
    strikethrough: false
  }

  // `<input type="hidden">` and `[hidden]` never lay out or paint, whatever
  // their classes say: kit controls such as Switch put a named hidden input
  // inside their track.
  if (isHidden(tag, attrs)) {
    style.display = "none"
    style.width = 0
    style.height = 0
    return style
  }

  if (tag === "input") {
    style.height = 38
    style.fullWidth = true
    style.padLeft = 10
    style.padRight = 10
    style.borderWidth = 1
    style.borderColor = pal.border
    style.borderRadius = 10
    style.backgroundColor = pal.background
    style.color = pal.foreground
  }

  const classes = className.split(/\s+/).filter(Boolean)
  let opacity = 1

  for (const rawCls of classes) {
    const variant = variantOf(rawCls, viewportWidth, attrs, dark, groups)
    if (!variant.applies || variant.utility === undefined) continue
    const cls = variant.utility
    if (cls === "flex" || cls === "inline-flex") {
      style.display = "flex"
      style.flexDirection = classes.includes("flex-col") ? "column" : "row"
    }
    else if (cls === "hidden") style.display = "none"
    else if (cls === "sr-only") {
      style.display = "none"
      style.srOnly = true
      style.width = 0
      style.height = 0
    }
    else if (cls === "ep-hero-banner") {
      style.backgroundColor = pal.primary
      style.color = pal.primaryForeground
      style.borderWidth = 1
      style.borderColor = pal.border
    } else if (cls === "ep-hero-pill") style.backgroundColor = { ...pal.primaryForeground, a: 0.12 }
    else if (cls === "ep-hero-subtitle") style.color = { ...pal.primaryForeground, a: 0.65 }
    else if (cls === "inline" || cls === "inline-block" || cls === "block") style.display = "flex"
    else if (cls === "flex-wrap") style.flexWrap = true
    else if (cls === "basis-full") style.flexBasisFull = true
    else if (cls === "basis-auto") style.flexBasisFull = false
    else if (cls.startsWith("size-")) {
      const token = cls.slice("size-".length)
      if (token === "auto") {
        style.width = undefined
        style.height = undefined
      } else {
        const v = spacingScale(token)
        if (v !== undefined) {
          style.width = v
          style.height = v
        }
      }
    }
    else if (cls === "flex-col") style.flexDirection = "column"
    else if (cls === "flex-row") {
      style.flexDirection = "row"
      if (style.alignItems === "stretch") style.alignItems = "center"
    } else if (cls === "grid") style.display = "grid"
    else if (cls.startsWith("grid-cols-[")) {
      const tracks = (cls.slice("grid-cols-[".length, -1).replace(/_/g, " ").match(/minmax\([^)]*\)|\S+/g) ?? []).map(
        (token): "fr" | "auto" => (token.includes("fr") || token.startsWith("minmax") ? "fr" : "auto")
      )
      if (tracks.length > 0) {
        style.display = "grid"
        style.gridCols = tracks.length
        style.gridTracks = tracks
      }
    } else if (cls.startsWith("grid-cols-")) {
      const cols = Number.parseInt(cls.slice("grid-cols-".length), 10)
      if (cols > 0) {
        style.display = "grid"
        style.gridCols = cols
        style.gridTracks = undefined
      }
    } else if (cls.startsWith("col-span-")) {
      const n = positiveInt(cls.slice("col-span-".length))
      if (n !== undefined) style.colSpan = n
    } else if (cls.startsWith("col-start-")) {
      const n = positiveInt(cls.slice("col-start-".length))
      if (n !== undefined) style.colStart = n
    } else if (cls.startsWith("row-start-")) {
      const n = positiveInt(cls.slice("row-start-".length))
      if (n !== undefined) style.rowStart = n
    } else if (cls === "items-center") style.alignItems = "center"
    else if (cls === "items-start") style.alignItems = "flex-start"
    else if (cls === "items-end") style.alignItems = "flex-end"
    else if (cls === "justify-between") style.justifyContent = "space-between"
    else if (cls === "justify-center") {
      style.justifyContent = "center"
      style.textAlign = "center"
    } else if (cls === "justify-end") style.justifyContent = "flex-end"
    else if (cls === "flex-1") style.flexGrow = 1
    else if (cls === "w-full") style.fullWidth = true
    else if (cls === "w-auto") style.width = undefined
    else if (cls === "h-full") style.height = undefined
    else if (cls === "h-auto") style.height = undefined
    else if (cls.startsWith("w-")) {
      const v = spacingScale(cls.slice(2))
      if (v !== undefined) style.width = v
    } else if (cls.startsWith("h-")) {
      const v = spacingScale(cls.slice(2))
      if (v !== undefined) style.height = v
    } else if (cls.startsWith("min-h-")) {
      const v = spacingScale(cls.slice("min-h-".length))
      if (v !== undefined) style.minHeight = v
    } else if (cls.startsWith("gap-x-")) {
      const v = spacingScale(cls.slice("gap-x-".length))
      if (v !== undefined) style.columnGap = v
    } else if (cls.startsWith("gap-y-")) {
      const v = spacingScale(cls.slice("gap-y-".length))
      if (v !== undefined) style.rowGap = v
    } else if (cls.startsWith("gap-")) {
      const v = spacingScale(cls.slice(4))
      if (v !== undefined) style.gap = v
    } else if (cls.startsWith("p-")) {
      const v = spacingScale(cls.slice(2))
      if (v !== undefined) {
        style.padTop =
          style.padRight =
          style.padBottom =
          style.padLeft =
            v
      }
    } else if (cls.startsWith("px-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.padLeft = style.padRight = v
    } else if (cls.startsWith("py-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.padTop = style.padBottom = v
    } else if (cls.startsWith("pl-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.padLeft = v
    } else if (cls.startsWith("pr-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.padRight = v
    } else if (cls.startsWith("pt-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.padTop = v
    } else if (cls.startsWith("pb-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.padBottom = v
    } else if (cls.startsWith("mb-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.marginBottom = v
    } else if (cls.startsWith("mt-")) {
      const v = spacingScale(cls.slice(3))
      if (v !== undefined) style.marginTop = v
    } else if (cls.startsWith("-ml-")) {
      const v = spacingScale(cls.slice("-ml-".length))
      if (v !== undefined) style.marginLeft = -v
    } else if (cls.startsWith("-mr-")) {
      const v = spacingScale(cls.slice("-mr-".length))
      if (v !== undefined) style.marginRight = -v
    } else if (cls.startsWith("mx-")) {
      const v = spacingScale(cls.slice("mx-".length))
      if (v !== undefined) {
        style.marginLeft = v
        style.marginRight = v
      }
    } else if (cls.startsWith("ml-")) {
      const v = spacingScale(cls.slice("ml-".length))
      if (v !== undefined) style.marginLeft = v
    } else if (cls.startsWith("mr-")) {
      const v = spacingScale(cls.slice("mr-".length))
      if (v !== undefined) style.marginRight = v
    } else if (cls.startsWith("-translate-x-")) {
      const v = spacingScale(cls.slice("-translate-x-".length))
      if (v !== undefined) style.translateX = -v
    } else if (cls.startsWith("translate-x-")) {
      const v = spacingScale(cls.slice("translate-x-".length))
      if (v !== undefined) style.translateX = v
    } else if (cls === "truncate") style.truncate = true
    else if (cls === "overflow-hidden") style.overflowHidden = true
    else if (/^opacity-\d+$/.test(cls)) opacity = Number(cls.slice("opacity-".length)) / 100
    else if (cls === "break-words" || cls === "wrap-break-word") style.breakWords = true
    else if (cls.startsWith("rounded-[")) {
      const v = spacingScale(cls.slice("rounded-".length))
      if (v !== undefined) style.borderRadius = v
    } else if (cls === "rounded-full") style.borderRadius = 999
    else if (cls === "rounded-sm") style.borderRadius = 2
    else if (cls === "rounded-md") style.borderRadius = 6
    else if (cls === "rounded-2xl") style.borderRadius = 16
    else if (cls === "rounded-xl") style.borderRadius = 12
    else if (cls === "rounded-lg") style.borderRadius = 8
    else if (cls === "border") style.borderWidth = 1
    else if (cls === "border-0") style.borderWidth = 0
    else if (cls === "border-2") style.borderWidth = 2
    else if (cls === "border-border") style.borderColor = pal.border
    else if (cls === "border-input") style.borderColor = pal.input
    else if (cls === "border-primary") style.borderColor = pal.primary
    else if (cls === "bg-background") style.backgroundColor = pal.background
    else if (cls === "bg-foreground") style.backgroundColor = pal.foreground
    else if (cls === "bg-transparent") {
      style.backgroundColor = { r: 0, g: 0, b: 0, a: 0 }
      if (tag === "input" && !classes.includes("border")) style.borderWidth = 0
    }
    else if (cls === "bg-card") style.backgroundColor = pal.card
    else if (cls === "bg-primary") style.backgroundColor = pal.primary
    else if (cls === "bg-secondary") style.backgroundColor = pal.secondary
    else if (cls === "bg-input") style.backgroundColor = pal.input
    else if (cls === "bg-brand") style.backgroundColor = pal.primary
    else if (cls === "bg-brand-foreground") style.backgroundColor = pal.primaryForeground
    else if (cls === "bg-muted") style.backgroundColor = pal.muted
    else if (cls === "bg-accent") style.backgroundColor = pal.accent
    else if (cls === "bg-border") style.backgroundColor = pal.border
    else if (cls === "text-destructive") style.color = pal.destructive
    else if (cls === "text-brand") style.color = pal.primary
    else if (cls === "text-brand-foreground") style.color = pal.primaryForeground
    else if (cls === "text-foreground" || cls === "text-card-foreground") style.color = pal.foreground
    else if (cls === "text-primary-foreground") style.color = pal.primaryForeground
    else if (cls === "text-secondary-foreground") style.color = pal.secondaryForeground
    else if (cls === "text-muted-foreground") style.color = pal.mutedForeground
    else if (cls === "text-primary") style.color = pal.primary
    else if (cls.startsWith("text-[")) {
      const v = spacingScale(cls.slice("text-".length))
      if (v !== undefined) style.fontSize = v
    } else if (cls === "text-xs") style.fontSize = 12
    else if (cls === "text-sm") style.fontSize = 14
    else if (cls === "text-base") style.fontSize = 15
    else if (cls === "text-lg") style.fontSize = 18
    else if (cls === "text-xl") style.fontSize = 20
    else if (cls === "text-2xl") style.fontSize = 24
    else if (cls === "font-medium") style.fontWeight = "medium"
    else if (cls === "font-semibold") style.fontWeight = "semibold"
    else if (cls === "font-bold") style.fontWeight = "bold"
    else if (cls === "text-left") {
      style.textAlign = "left"
      if (tag === "button") style.justifyContent = "flex-start"
    } else if (cls === "text-center") style.textAlign = "center"
    else if (cls === "line-through") style.strikethrough = true
  }

  if (opacity < 1) style.color = { ...style.color, a: style.color.a * opacity }

  if (isInlineText && !classes.includes("w-full") && style.flexGrow === 0) {
    style.fullWidth = false
  }

  const inline = attrs["style"]
  if (inline) applyInlineStyle(style, inline)

  return style
}

const parseLength = (value: string): number | undefined => {
  const match = /^(-?\d*\.?\d+)(px|rem)?$/.exec(value.trim())
  if (!match) return undefined
  const n = Number.parseFloat(match[1]!)
  return match[2] === "rem" ? n * 16 : n
}

const parseColor = (value: string): RgbaColor | undefined => {
  const v = value.trim().toLowerCase()
  if (v === "transparent") return { r: 0, g: 0, b: 0, a: 0 }
  if (v === "black") return hex("#000000")
  if (v === "white") return hex("#ffffff")
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v)
  if (short) return hex(`#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`)
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v)
  if (long) return hex(long[1]!, long[2] === undefined ? 1 : Number.parseInt(long[2], 16) / 255)
  const fn = /^rgba?\(([^)]*)\)$/.exec(v)
  if (!fn) return undefined
  const parts = fn[1]!.split(/[\s,/]+/).filter(Boolean).map((part) =>
    part.endsWith("%") ? Number.parseFloat(part) / 100 : Number.parseFloat(part)
  )
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return undefined
  return { r: parts[0]! / 255, g: parts[1]! / 255, b: parts[2]! / 255, a: parts[3] ?? 1 }
}

const alignValue = (value: string): ComputedBoxStyle["alignItems"] | undefined =>
  value === "stretch" || value === "center" || value === "flex-start" || value === "flex-end"
    ? value
    : value === "start"
    ? "flex-start"
    : value === "end"
    ? "flex-end"
    : undefined

const justifyValue = (value: string): ComputedBoxStyle["justifyContent"] | undefined =>
  value === "center" || value === "flex-start" || value === "flex-end" || value === "space-between"
    ? value
    : value === "start"
    ? "flex-start"
    : value === "end"
    ? "flex-end"
    : undefined

const applyInlineStyle = (style: ComputedBoxStyle, css: string): void => {
  for (const declaration of css.split(";")) {
    const colon = declaration.indexOf(":")
    if (colon < 0) continue
    const name = declaration.slice(0, colon).trim().toLowerCase()
    const value = declaration.slice(colon + 1).trim().toLowerCase()
    switch (name) {
      case "display":
        if (value === "flex" || value === "grid" || value === "block" || value === "none") style.display = value
        break
      case "flex-direction":
        if (value === "row" || value === "column") style.flexDirection = value
        break
      case "align-items": {
        const align = alignValue(value)
        if (align) style.alignItems = align
        break
      }
      case "justify-content": {
        const justify = justifyValue(value)
        if (justify) style.justifyContent = justify
        break
      }
      case "flex":
      case "flex-grow": {
        const grow = Number.parseFloat(value.split(/\s+/)[0]!)
        if (Number.isFinite(grow)) style.flexGrow = grow
        break
      }
      case "gap": {
        const gap = parseLength(value.split(/\s+/)[0]!)
        if (gap !== undefined) style.gap = gap
        break
      }
      case "padding": {
        const sides = value.split(/\s+/).map(parseLength)
        if (sides.length > 4 || sides.some((side) => side === undefined)) break
        const [top, right = top, bottom = top, left = right] = sides as Array<number>
        style.padTop = top!
        style.padRight = right!
        style.padBottom = bottom!
        style.padLeft = left!
        break
      }
      case "padding-top":
      case "padding-right":
      case "padding-bottom":
      case "padding-left":
      case "margin-top":
      case "margin-bottom":
      case "margin-left":
      case "margin-right":
      case "border-width":
      case "border-radius":
      case "font-size": {
        const length = parseLength(value)
        if (length === undefined) break
        if (name === "padding-top") style.padTop = length
        else if (name === "padding-right") style.padRight = length
        else if (name === "padding-bottom") style.padBottom = length
        else if (name === "padding-left") style.padLeft = length
        else if (name === "margin-top") style.marginTop = length
        else if (name === "margin-bottom") style.marginBottom = length
        else if (name === "margin-left") style.marginLeft = length
        else if (name === "margin-right") style.marginRight = length
        else if (name === "border-width") style.borderWidth = length
        else if (name === "border-radius") style.borderRadius = length
        else style.fontSize = length
        break
      }
      case "width":
      case "height": {
        if (name === "width" && value === "100%") {
          style.fullWidth = true
          break
        }
        const length = parseLength(value)
        if (length !== undefined) style[name] = length
        break
      }
      case "background":
      case "background-color": {
        const color = parseColor(value)
        if (color) style.backgroundColor = color
        break
      }
      case "color":
      case "border-color": {
        const color = parseColor(value)
        if (!color) break
        if (name === "color") style.color = color
        else style.borderColor = color
        break
      }
      case "border": {
        for (const token of value.split(/\s+/)) {
          const length = parseLength(token)
          const color = length === undefined ? parseColor(token) : undefined
          if (length !== undefined) style.borderWidth = length
          else if (color) style.borderColor = color
        }
        break
      }
      case "font-weight": {
        const weight = value === "bold" ? 700 : value === "normal" ? 400 : Number.parseInt(value, 10)
        if (!Number.isFinite(weight)) break
        style.fontWeight = weight >= 700 ? "bold" : weight >= 600 ? "semibold" : weight >= 500 ? "medium" : "regular"
        break
      }
      case "text-align":
        if (value === "left" || value === "center" || value === "right") style.textAlign = value
        break
      case "text-decoration":
      case "text-decoration-line":
        style.strikethrough = value.split(/\s+/).includes("line-through")
        break
    }
  }
}

const toByte = (channel: number): number => Math.max(0, Math.min(255, Math.round(channel * 255)))

/**
 * A color as 8-bit `{ A, R, G, B }`, the WinRT `Color` shape.
 *
 * @internal
 */
export const toByteArgb = (
  c: RgbaColor
): { readonly A: number; readonly R: number; readonly G: number; readonly B: number } => ({
  A: toByte(c.a),
  R: toByte(c.r),
  G: toByte(c.g),
  B: toByte(c.b)
})

/**
 * A color as CSS `rgba(r, g, b, a)`, for GTK style sheets.
 *
 * @internal
 */
export const toCssRgba = (c: RgbaColor): string =>
  `rgba(${toByte(c.r)}, ${toByte(c.g)}, ${toByte(c.b)}, ${Number(Math.max(0, Math.min(1, c.a)).toFixed(3))})`
