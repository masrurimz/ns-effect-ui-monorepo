/**
 * A Linux host for `effect/ui`'s HTML vocabulary: draws `Html.component`
 * trees with GTK 4 widgets on `@nativescript/linux`, or on
 * `@nativescript/linux-napi` in Node.js, Bun or Deno, with no WebView.
 *
 * **Details**
 *
 * The host keeps the HTML tree in memory and, after each flush, lays it out
 * with its own flex and grid engine and hands a {@link Backend} a flat list
 * of positioned items with a GTK style sheet that styles each one. The GTK
 * backend places a `GtkEntry`, `GtkButton`, `GtkLabel` or `GtkBox` per item
 * on a `GtkFixed` in a `GtkScrolledWindow`, rebuilt on each flush, and opens
 * a modal `GtkWindow` per open modal dialog. A custom `Backend` draws
 * anywhere, such as in tests.
 *
 * **Example** (Starting an app)
 *
 * ```ts
 * import { LinuxHost } from "@effect/ui-nativescript-desktop"
 * import { Counter } from "./Counter.ts"
 *
 * await LinuxHost.run(Counter, {}, { title: "Counter" })
 * ```
 *
 * @stability experimental
 * @since 4.2.0
 */
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Scope from "effect/Scope"
import type * as Component from "effect/ui/Component"
import type * as Html from "effect/ui/html/Html"
import type * as Renderer from "effect/ui/Renderer"
import type * as View from "effect/ui/View"
import { CANVAS_SCENE_PROP, makeFrameHost } from "./internal/desktopFrames.ts"
import { paletteOf, toCssRgba } from "./internal/desktopStyles.ts"
import { buildDesktopSvgScene, desktopSvgNodeOf } from "./internal/desktopSvg.ts"
import { dialogTitle, layoutOf, makeDesktopContext, mountWith } from "./internal/desktopTree.ts"
import { type GObject, type GtkApi, gtkGlobals, useGtkModule } from "./internal/linuxRuntime.ts"

/**
 * A node of the HTML tree `LinuxHost` keeps: an element, a text node, or the
 * host's root.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface LinuxNode {
  readonly kind: "root" | "element" | "text"
  /** The lowercase tag; `#text` for a text node and `#root` for the host's root. */
  readonly tag: string
  parent: LinuxNode | undefined
  readonly children: Array<LinuxNode>
  /** A text node's text. */
  text: string
  /** The `class` attribute. */
  className: string
  id: string
  readonly attrs: Record<string, string | undefined>
  /** The properties the renderer set, such as a controlled `value` or `open`. */
  readonly props: Record<string, unknown>
  /** The element's handlers, as the renderer gave them; the host dispatches to them. */
  handlers: Readonly<Record<string, View.Handler<unknown, any>>>
  dispatch: Renderer.Dispatch | undefined
}

/**
 * Passes when a root component renders HTML or is host-neutral, and otherwise
 * names the host its vocabulary requires.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export type LinuxRoot<V> = [Renderer.HostOf<V>] extends [Html.Host] ? unknown
  : {
    readonly "LinuxHost.mount shows HTML elements. This root's vocabulary needs": Renderer.HostOf<V>
  }

/**
 * A color with channels from 0 to 1.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface RgbaColor {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

/**
 * An item's frame, in pixels.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * The style the host resolved for an element from its tag, classes and
 * attributes. Lengths are in pixels; a `borderRadius` of `999` or more is
 * fully rounded.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface BoxStyle {
  readonly display: "flex" | "grid" | "block" | "none"
  readonly flexDirection: "column" | "row"
  readonly gridCols: number
  readonly alignItems: "stretch" | "center" | "flex-start" | "flex-end"
  readonly justifyContent: "flex-start" | "center" | "flex-end" | "space-between"
  readonly flexGrow: number
  readonly srOnly?: boolean | undefined
  readonly gap: number
  readonly padTop: number
  readonly padRight: number
  readonly padBottom: number
  readonly padLeft: number
  readonly marginTop: number
  readonly marginBottom: number
  readonly marginLeft: number
  readonly marginRight: number
  readonly translateX?: number | undefined
  readonly truncate?: boolean | undefined
  readonly breakWords?: boolean | undefined
  readonly width?: number | undefined
  readonly height?: number | undefined
  readonly fullWidth: boolean
  readonly backgroundColor?: RgbaColor | undefined
  readonly borderColor?: RgbaColor | undefined
  readonly borderWidth: number
  readonly borderRadius: number
  readonly color: RgbaColor
  readonly fontSize: number
  readonly fontWeight: "regular" | "medium" | "semibold" | "bold"
  readonly textAlign: "left" | "center" | "right"
  readonly strikethrough: boolean
}

/**
 * One element to draw: its frame relative to the window's or dialog's
 * content, its resolved style, and the CSS class and rule that style it.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface WidgetItem {
  readonly node: LinuxNode
  /** Relative to the window's or dialog's content. */
  readonly frame: Rect
  readonly style: BoxStyle
  /** The text the element shows: its own text and that of its `span`s. */
  readonly text: string | undefined
  /** A `button`, an `a`, or an element with a `click` handler. */
  readonly isInteractive: boolean
  readonly isInput: boolean
  readonly inputValue: string
  readonly placeholder: string
  /** Unique within one frame: the tag and the item's index. */
  readonly widgetKey: string
  readonly cssClass: string
  readonly cssRule: string
}

/**
 * Draws the items the host lays out. `run` uses GTK 4; pass your own to
 * {@link makeHost} to draw elsewhere.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface Backend {
  readonly mode: "gtk4" | "custom"
  /** `stylesheet` holds every item's `cssRule` and a `window.efui-root` rule for the window. */
  readonly renderFrame: (
    items: ReadonlyArray<WidgetItem>,
    stylesheet: string,
    contentHeight: number,
    viewportWidth: number,
    dark: boolean
  ) => void
  /** Shows an open modal `dialog`; call `onClose` when the user closes it. Returns a handle for the other dialog calls. */
  readonly openDialog?:
    | ((
      dialog: LinuxNode,
      items: ReadonlyArray<WidgetItem>,
      stylesheet: string,
      width: number,
      height: number,
      dark: boolean,
      onClose: () => void
    ) => unknown)
    | undefined
  readonly updateDialog?:
    | ((
      handle: unknown,
      items: ReadonlyArray<WidgetItem>,
      stylesheet: string,
      width: number,
      height: number,
      dark: boolean
    ) => void)
    | undefined
  readonly closeDialog?: ((handle: unknown) => void) | undefined
  readonly setTitle?: ((title: string) => void) | undefined
  readonly dispose?: (() => void) | undefined
}

/**
 * Options accepted by {@link makeHost}.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface MakeHostOptions {
  /** The width the root lays out in. */
  readonly getViewportWidth: () => number
  readonly getDarkMode: () => boolean
  readonly backend: Backend
  /** Called whenever the document `<title>` changes, after `backend.setTitle`. */
  readonly onTitle?: ((title: string) => void) | undefined
  /**
   * Runs `Mount.make` and `Mount.makeStream` work. Off by default: the
   * `effect/ui/kit` mounts read a browser DOM and fail their component on
   * the host's nodes.
   */
  readonly runsMounts?: boolean | undefined
}

/**
 * The `Renderer.Host` {@link makeHost} returns, with the root to mount into
 * and the operations a backend drives.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface Handle extends Renderer.Host<LinuxNode> {
  /** The node to mount into. Its first element is drawn as the root. */
  readonly root: LinuxNode
  /** Lays out and draws the tree again, as after a flush. */
  readonly relayout: () => void
  /** The items last drawn in the window. */
  readonly items: () => ReadonlyArray<WidgetItem>
  /** The style sheet last drawn with them. */
  readonly stylesheet: () => string
  /** The items last drawn in an open `dialog`'s window. */
  readonly dialogItems: (dialog: LinuxNode) => ReadonlyArray<WidgetItem>
  /** Sends `click` for `node`, and `submit` to its form when it is a submit button. */
  readonly click: (node: LinuxNode) => void
  /** Reports the user changing `node`'s value as `input` and `change`. */
  readonly input: (node: LinuxNode, value: string) => void
  /** Closes the host's dialogs and the backend. */
  readonly dispose: () => void
}

/**
 * Options accepted by {@link mount} and {@link mountEffect}.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface MountOptions<V extends View.Elements, RF = never, Events = unknown> {
  /** Receives the root's events in emission order, as for `Renderer.mount`. */
  readonly onEmit?: ((event: Events) => void) | undefined
  readonly fallback?:
    | ((
      failure: AsyncResult.Failure<never, unknown>,
      h: View.WithTags<never, {}, V>
    ) => View.Content<never, RF>)
    | undefined
  readonly query?: Renderer.QueryOptions | undefined
  readonly head?: boolean | undefined
}

/**
 * Options accepted by {@link run}.
 *
 * @stability experimental
 * @category models
 * @since 4.2.0
 */
export interface RunOptions<V extends View.Elements, RF = never, Events = unknown, R = never>
  extends MountOptions<V, RF, Events>
{
  /** The window title until the tree sets `Head.title`. */
  readonly title?: string | undefined
  /** Defaults to `460`. */
  readonly width?: number | undefined
  /** Defaults to `840`. */
  readonly height?: number | undefined
  /** `dark` draws the dark palette; anything else draws the light one. */
  readonly appearance?: "system" | "light" | "dark" | undefined
  /** Provides the services the app requires. */
  readonly layer?: Layer.Layer<R, never, never> | undefined
  readonly runsMounts?: boolean | undefined
  /** Closes the app after this many milliseconds, such as for a smoke test. `@nativescript/linux-napi` only. */
  readonly autoCloseMs?: number | undefined
}

const fontWeightOf = (weight: BoxStyle["fontWeight"]): number =>
  weight === "bold" ? 700 : weight === "semibold" ? 600 : weight === "medium" ? 500 : 400

const cssRuleOf = (cssClass: string, style: BoxStyle): string => {
  const decls = [
    `color: ${toCssRgba(style.color)};`,
    `font-size: ${Math.round(style.fontSize)}px;`,
    `font-weight: ${fontWeightOf(style.fontWeight)};`,
    `background-color: ${style.backgroundColor ? toCssRgba(style.backgroundColor) : "transparent"};`,
    "background-image: none;",
    style.borderColor && style.borderWidth > 0
      ? `border: ${style.borderWidth}px solid ${toCssRgba(style.borderColor)};`
      : "border: none;"
  ]
  if (style.borderRadius > 0) decls.push(`border-radius: ${style.borderRadius}px;`)
  decls.push(`padding: ${style.padTop}px ${style.padRight}px ${style.padBottom}px ${style.padLeft}px;`)
  if (style.strikethrough) decls.push("text-decoration-line: line-through;")
  decls.push("box-shadow: none;")
  // GTK's button and entry themes set a 24px and 34px minimum height.
  decls.push("min-height: 0;")
  const boxDecls = [
    `background-color: ${style.backgroundColor ? toCssRgba(style.backgroundColor) : "transparent"};`,
    "background-image: none;",
    style.borderColor && style.borderWidth > 0
      ? `border: ${style.borderWidth}px solid ${toCssRgba(style.borderColor)};`
      : "border: none;"
  ]
  if (style.borderRadius > 0) boxDecls.push(`border-radius: ${style.borderRadius}px;`)
  boxDecls.push(`padding: ${style.padTop}px ${style.padRight}px ${style.padBottom}px ${style.padLeft}px;`)
  boxDecls.push("box-shadow: none;")
  const textDecls = [
    `color: ${toCssRgba(style.color)};`,
    `font-size: ${Math.round(style.fontSize)}px;`,
    `font-weight: ${fontWeightOf(style.fontWeight)};`
  ]
  if (style.strikethrough) textDecls.push("text-decoration-line: line-through;")
  return `.${cssClass} { ${decls.join(" ")} }\n.${cssClass}-box { ${boxDecls.join(" ")} }\n.${cssClass}-text { ${
    textDecls.join(" ")
  } }`
}

const stylesheetOf = (items: ReadonlyArray<WidgetItem>, dark: boolean): string => {
  const pal = paletteOf(dark)
  const rootRule = `window.efui-root { background-color: ${toCssRgba(pal.background)}; color: ${
    toCssRgba(pal.foreground)
  }; }`
  return [rootRule, ...items.map((item) => item.cssRule)].join("\n")
}

/**
 * Builds the `Renderer.Host` for HTML trees drawn by `backend`. Mount into its
 * `root`.
 *
 * @stability experimental
 * @category constructors
 * @since 4.2.0
 */
export const makeHost = (options: MakeHostOptions): Handle => {
  const { backend } = options
  let latestStylesheet = ""
  const frames = makeFrameHost<LinuxNode, WidgetItem>({
    getViewportWidth: options.getViewportWidth,
    getDarkMode: options.getDarkMode,
    runsMounts: options.runsMounts ?? false,
    desktopMounts: true,
    onTitle: (title) => {
      backend.setTitle?.(title)
      options.onTitle?.(title)
    },
    toItem: (item, index) => {
      const cssClass = `efui-n${index}`
      return { ...item, widgetKey: `${item.node.tag}-${index}`, cssClass, cssRule: cssRuleOf(cssClass, item.style) }
    },
    render: (items, contentHeight, viewportWidth, dark) => {
      latestStylesheet = stylesheetOf(items, dark)
      backend.renderFrame(items, latestStylesheet, contentHeight, viewportWidth, dark)
    },
    openDialog: backend.openDialog &&
      ((dialog, items, width, height, dark, onClose) =>
        backend.openDialog!(dialog, items, stylesheetOf(items, dark), width, height, dark, onClose)),
    updateDialog: backend.updateDialog &&
      ((dialogHandle, items, width, height, dark) =>
        backend.updateDialog!(dialogHandle, items, stylesheetOf(items, dark), width, height, dark)),
    closeDialog: backend.closeDialog,
    dispose: backend.dispose
  })
  const handle: Handle = {
    ...frames.host,
    root: frames.root,
    relayout: frames.relayout,
    items: frames.items,
    stylesheet: () => latestStylesheet,
    dialogItems: frames.dialogItems,
    click: (node) => frames.click(node),
    input: frames.input,
    dispose: frames.dispose
  }
  darkModes.set(handle, options.getDarkMode)
  return handle
}

const darkModes = new WeakMap<Handle, () => boolean>()

const makeContext = (handle: Handle) => makeDesktopContext(handle, { isDark: darkModes.get(handle) ?? (() => false) })

/**
 * Provides `Renderer.Renderer`, `Html.Host` and the `HtmlSubscription`
 * services for `host`. Mount into `host.root` with `Renderer.mount`; `host`
 * stays the caller's to dispose.
 *
 * @stability experimental
 * @category layers
 * @since 4.2.0
 */
export const layer = (host: Handle): Layer.Layer<Renderer.Renderer | Html.Host> =>
  Layer.succeedContext(makeContext(host))

/**
 * Mounts an HTML component tree into `host.root` for the life of the current
 * Scope, returning its `Renderer.Root`.
 *
 * @stability experimental
 * @category constructors
 * @since 4.2.0
 */
export const mountEffect = <
  Name extends string,
  Props,
  Model,
  Msg,
  Events,
  R,
  V extends View.Elements,
  RF = never,
  RP = never
>(
  component:
    & Component.Members<Name, Props, Model, Msg, Events, R, V, any>
    & LinuxRoot<V>,
  props: Component.PropsInput<Props, never, RP>,
  host: Handle,
  options?: MountOptions<V, RF, Events> | undefined
): Effect.Effect<
  Renderer.Root<Model, Msg, Props>,
  never,
  Exclude<R | RF | RP, Html.Host> | Scope.Scope
> => mountWith(component, props, host.root, makeContext(host), options)

/**
 * A Layer that mounts an HTML component tree into `host.root` for as long as
 * the Layer is alive.
 *
 * @stability experimental
 * @category layers
 * @since 4.2.0
 */
export const mount = <
  Name extends string,
  Props,
  Model,
  Msg,
  Events,
  R,
  V extends View.Elements,
  RF = never,
  RP = never
>(
  component:
    & Component.Members<Name, Props, Model, Msg, Events, R, V, any>
    & LinuxRoot<V>,
  props: Component.PropsInput<Props, never, RP>,
  host: Handle,
  options?: MountOptions<V, RF, Events> | undefined
): Layer.Layer<never, never, Exclude<R | RF | RP, Html.Host>> =>
  Layer.effectDiscard(mountEffect(component, props, host, options)) as any

const connectSignal = (
  gtk: GtkApi,
  instance: GObject,
  signal: string,
  handler: () => boolean | void,
  returnsBool = false
): () => void => {
  const interop = gtk.interop ?? (globalThis as { interop?: GtkApi["interop"] }).interop
  if (interop === undefined) return () => {}
  const { types } = interop
  const callback = interop.callback(
    () => {
      const result = handler()
      return returnsBool ? (result ? 1 : 0) : undefined
    },
    { returns: returnsBool ? types.int32 : types.void, args: [types.pointer, types.pointer] }
  )
  const handlerId = gtk.g_signal_connect_data(instance, signal, callback, null, null, 0)
  return () => {
    // Referencing the callback keeps it alive for as long as GTK can call it.
    void callback
    try {
      if (handlerId > 0) gtk.g_signal_handler_disconnect?.(instance, handlerId)
    } catch {
      // The widget may already be destroyed.
    }
  }
}

// GTK_STYLE_PROVIDER_PRIORITY_APPLICATION, GTK_ORIENTATION_VERTICAL and GTK_OVERFLOW_HIDDEN.
const PRIORITY_APPLICATION = 600
const GDK_KEY_ESCAPE = 0xff1b

/** Runs `onEscape` when `controller` sees Escape, and leaves other keys alone. */
const connectEscape = (gtk: GtkApi, controller: GObject, onEscape: () => void): () => void => {
  const interop = gtk.interop ?? (globalThis as { interop?: GtkApi["interop"] }).interop
  if (interop === undefined) return () => {}
  const { types } = interop
  const callbackOf = interop.callback as unknown as (
    fn: (controller: unknown, keyval: number) => number,
    signature: { readonly returns: unknown; readonly args: ReadonlyArray<unknown> }
  ) => unknown
  const callback = callbackOf((_controller, keyval) => {
    if (keyval !== GDK_KEY_ESCAPE) return 0
    onEscape()
    return 1
  }, { returns: types.int32, args: [types.pointer, types.int32, types.int32, types.int32, types.pointer] })
  const handlerId = gtk.g_signal_connect_data(controller, "key-pressed", callback, null, null, 0)
  return () => {
    void callback
    try {
      if (handlerId > 0) gtk.g_signal_handler_disconnect?.(controller, handlerId)
    } catch {
      // The window may already be destroyed.
    }
  }
}

const ORIENTATION_VERTICAL = 1
const OVERFLOW_HIDDEN = 1

interface DialogHandle {
  readonly id: number
  readonly dialogWin: GObject
  readonly windowDisconnect: () => void
  readonly contentDisconnects: Array<() => void>
  widgets: Map<LinuxNode, GObject>
}

const descendantText = (node: LinuxNode): string => {
  let out = ""
  for (const child of node.children) {
    if (child.kind === "text") out += child.text
    else out += descendantText(child)
  }
  return out
}

const hasLabeledAncestor = (node: LinuxNode, labeledButtons: ReadonlySet<LinuxNode>): boolean => {
  let parent = node.parent
  while (parent !== undefined) {
    if (labeledButtons.has(parent)) return true
    parent = parent.parent
  }
  return false
}

const hasSvgAncestor = (node: LinuxNode): boolean => {
  let parent = node.parent
  while (parent !== undefined) {
    if (parent.tag === "svg") return true
    parent = parent.parent
  }
  return false
}

const hasPaintedDescendant = (node: LinuxNode): boolean => {
  for (const child of node.children) {
    if (child.kind !== "element") continue
    if (child.tag === "svg") return true
    const style = layoutOf(child)?.style
    if (
      style !== undefined &&
      ((style.backgroundColor !== undefined && style.backgroundColor.a > 0) ||
        style.borderWidth > 0 ||
        style.width !== undefined ||
        style.height !== undefined ||
        style.truncate === true ||
        style.flexGrow > 0)
    ) {
      return true
    }
    if (hasPaintedDescendant(child)) return true
  }
  return false
}

const hasBlockDescendant = (node: LinuxNode): boolean => {
  for (const child of node.children) {
    if (child.kind !== "element" || child.tag === "svg") continue
    if (child.tag !== "span") return true
    if (hasBlockDescendant(child)) return true
  }
  return false
}

interface FocusCapture {
  readonly node: LinuxNode
  readonly position: number
}

const captureFocus = (
  gtk: GtkApi,
  widgets: ReadonlyMap<LinuxNode, GObject>
): Array<FocusCapture> => {
  const captured: Array<FocusCapture> = []
  for (const [node, widget] of widgets) {
    if (node.tag !== "input") continue
    if (gtk.gtk_widget_has_focus?.(widget)) {
      captured.push({ node, position: gtk.gtk_editable_get_position?.(widget) ?? -1 })
    }
  }
  return captured
}

const restoreFocus = (
  gtk: GtkApi,
  widgets: ReadonlyMap<LinuxNode, GObject>,
  captured: ReadonlyArray<FocusCapture>
): void => {
  for (const { node, position } of captured) {
    const widget = widgets.get(node)
    if (!widget) continue
    gtk.gtk_widget_grab_focus?.(widget)
    if (position >= 0) gtk.gtk_editable_set_position?.(widget, position)
  }
}

const paintNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0

const paintString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined

/** @internal */
export const parsePaintColor = (value: string): RgbaColor | undefined => {
  const trimmed = value.trim().toLowerCase()
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(trimmed)
  if (long) {
    const n = Number.parseInt(long[1]!, 16)
    return {
      r: Math.floor(n / 65536) % 256 / 255,
      g: Math.floor(n / 256) % 256 / 255,
      b: n % 256 / 255,
      a: long[2] === undefined ? 1 : Number.parseInt(long[2], 16) / 255
    }
  }
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(trimmed)
  if (short) {
    return {
      r: Number.parseInt(short[1]! + short[1]!, 16) / 255,
      g: Number.parseInt(short[2]! + short[2]!, 16) / 255,
      b: Number.parseInt(short[3]! + short[3]!, 16) / 255,
      a: 1
    }
  }
  const fn = /^rgba?\(([^)]*)\)$/.exec(trimmed)
  if (!fn) return undefined
  const parts = fn[1]!.split(/[\s,/]+/).filter(Boolean).map((part, i) =>
    part.endsWith("%") ? Number.parseFloat(part) / 100 : Number.parseFloat(part) / (i < 3 ? 255 : 1)
  )
  if (parts.length < 3 || parts.some((part) => !Number.isFinite(part))) return undefined
  return { r: parts[0]!, g: parts[1]!, b: parts[2]!, a: parts[3] ?? 1 }
}

const setPaintSource = (gtk: GtkApi, cr: GObject, color: string | undefined): boolean => {
  if (color === undefined) return false
  const parsed = parsePaintColor(color)
  if (parsed === undefined) return false
  gtk.cairo_set_source_rgba?.(cr, parsed.r, parsed.g, parsed.b, parsed.a)
  return true
}

const paintShape = (gtk: GtkApi, cr: GObject, shape: Record<string, unknown>): void => {
  const tag = paintString(shape["_tag"])
  const fill = paintString(shape["fill"])
  const stroke = paintString(shape["stroke"])
  const lineWidth = paintNumber(shape["lineWidth"]) || 1
  if (tag === "Rect") {
    const x = paintNumber(shape["x"])
    const y = paintNumber(shape["y"])
    const w = paintNumber(shape["width"])
    const h = paintNumber(shape["height"])
    if (setPaintSource(gtk, cr, fill)) {
      gtk.cairo_rectangle?.(cr, x, y, w, h)
      gtk.cairo_fill?.(cr)
    }
    if (setPaintSource(gtk, cr, stroke)) {
      gtk.cairo_set_line_width?.(cr, lineWidth)
      gtk.cairo_rectangle?.(cr, x, y, w, h)
      gtk.cairo_stroke?.(cr)
    }
    return
  }
  if (tag === "Circle") {
    const x = paintNumber(shape["x"])
    const y = paintNumber(shape["y"])
    const r = paintNumber(shape["radius"])
    if (setPaintSource(gtk, cr, fill)) {
      gtk.cairo_arc?.(cr, x, y, r, 0, Math.PI * 2)
      gtk.cairo_fill?.(cr)
    }
    if (setPaintSource(gtk, cr, stroke)) {
      gtk.cairo_set_line_width?.(cr, lineWidth)
      gtk.cairo_arc?.(cr, x, y, r, 0, Math.PI * 2)
      gtk.cairo_stroke?.(cr)
    }
    return
  }
  if (tag === "Path") {
    const commands = Array.isArray(shape["commands"]) ? shape["commands"] : []
    gtk.cairo_new_path?.(cr)
    let curX = 0
    let curY = 0
    let startX = 0
    let startY = 0
    for (const command of commands) {
      if (typeof command !== "object" || command === null) continue
      const cmd = command as Record<string, unknown>
      const cmdTag = paintString(cmd["_tag"])
      if (cmdTag === "MoveTo") {
        curX = paintNumber(cmd["x"])
        curY = paintNumber(cmd["y"])
        startX = curX
        startY = curY
        gtk.cairo_move_to?.(cr, curX, curY)
      } else if (cmdTag === "LineTo") {
        curX = paintNumber(cmd["x"])
        curY = paintNumber(cmd["y"])
        gtk.cairo_line_to?.(cr, curX, curY)
      } else if (cmdTag === "QuadTo") {
        const cpx = paintNumber(cmd["cpx"])
        const cpy = paintNumber(cmd["cpy"])
        const x = paintNumber(cmd["x"])
        const y = paintNumber(cmd["y"])
        gtk.cairo_curve_to?.(
          cr,
          curX + (2 / 3) * (cpx - curX),
          curY + (2 / 3) * (cpy - curY),
          x + (2 / 3) * (cpx - x),
          y + (2 / 3) * (cpy - y),
          x,
          y
        )
        curX = x
        curY = y
      } else if (cmdTag === "BezierTo") {
        curX = paintNumber(cmd["x"])
        curY = paintNumber(cmd["y"])
        gtk.cairo_curve_to?.(
          cr,
          paintNumber(cmd["cp1x"]),
          paintNumber(cmd["cp1y"]),
          paintNumber(cmd["cp2x"]),
          paintNumber(cmd["cp2y"]),
          curX,
          curY
        )
      } else if (cmdTag === "Close") {
        gtk.cairo_close_path?.(cr)
        curX = startX
        curY = startY
      }
    }
    if (setPaintSource(gtk, cr, fill)) gtk.cairo_fill?.(cr)
    if (setPaintSource(gtk, cr, stroke)) {
      gtk.cairo_set_line_width?.(cr, lineWidth)
      gtk.cairo_stroke?.(cr)
    }
    return
  }
  if (tag === "Text") {
    const content = paintString(shape["content"]) ?? ""
    if (!content) return
    const font = paintString(shape["font"]) ?? ""
    const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(font)
    const size = sizeMatch ? Number.parseFloat(sizeMatch[1]!) : 12
    const family = font.replace(/^\s*(bold|semibold|medium|normal|italic|\d+(?:\.\d+)?px)\s+/i, "").trim() || "sans-serif"
    const bold = /\bbold\b/i.test(font) || /\b[6-9]00\b/.test(font)
    gtk.cairo_select_font_face?.(cr, family, 0, bold ? 1 : 0)
    gtk.cairo_set_font_size?.(cr, size)
    const width = content.length * size * 0.6
    const align = paintString(shape["align"]) ?? "left"
    let x = paintNumber(shape["x"])
    if (align === "center") x -= width / 2
    else if (align === "right" || align === "end") x -= width
    const baseline = paintString(shape["baseline"]) ?? "alphabetic"
    let y = paintNumber(shape["y"])
    if (baseline === "top" || baseline === "hanging") y += size * 0.8
    else if (baseline === "middle") y += size * 0.35
    else if (baseline === "bottom" || baseline === "ideographic") y -= size * 0.2
    if (setPaintSource(gtk, cr, fill)) {
      gtk.cairo_move_to?.(cr, x, y)
      gtk.cairo_show_text?.(cr, content)
    }
    return
  }
  if (tag === "Group") {
    const children = Array.isArray(shape["shapes"]) ? shape["shapes"] : []
    gtk.cairo_save?.(cr)
    const translate = shape["translate"] as Record<string, unknown> | undefined
    if (translate) gtk.cairo_translate?.(cr, paintNumber(translate["x"]), paintNumber(translate["y"]))
    const rotate = shape["rotate"]
    if (typeof rotate === "number") gtk.cairo_rotate?.(cr, rotate)
    const scale = shape["scale"] as Record<string, unknown> | undefined
    if (scale) gtk.cairo_scale?.(cr, paintNumber(scale["x"]) || 1, paintNumber(scale["y"]) || 1)
    for (const child of children) {
      if (typeof child === "object" && child !== null) paintShape(gtk, cr, child as Record<string, unknown>)
    }
    gtk.cairo_restore?.(cr)
  }
}

const paintShapes = (gtk: GtkApi, cr: GObject, shapes: ReadonlyArray<unknown>): void => {
  for (const shape of shapes) {
    if (typeof shape === "object" && shape !== null) {
      paintShape(gtk, cr, shape as Record<string, unknown>)
    }
  }
}

const createGtk4Backend = (
  gtk: GtkApi,
  rootWindow: GObject,
  scroller: GObject,
  handle: () => Handle | undefined,
  title: () => string
): Backend => {
  const cssProvider = gtk.gtk_css_provider_new()
  const display = gtk.gdk_display_get_default?.()
  if (display && cssProvider) {
    gtk.gtk_style_context_add_provider_for_display?.(display, cssProvider, PRIORITY_APPLICATION)
  }
  let mainCss = ""
  const dialogCss = new Map<number, string>()
  let nextDialogId = 1
  const syncCss = () => {
    if (!cssProvider) return
    const parts = [mainCss, ...dialogCss.values()]
    gtk.gtk_css_provider_load_from_string?.(cssProvider, parts.filter(Boolean).join("\n"))
  }
  const scopeDialogCss = (id: number, stylesheet: string): string => {
    const scopeClass = `efui-dlg-${id}`
    return stylesheet.replace(/\.efui-n(\d+)/g, `.${scopeClass} .efui-n$1`)
  }
  const disconnectAll = (list: Array<() => void>) => {
    for (const disconnect of list) disconnect()
    list.length = 0
  }
  const active: Array<() => void> = []
  let mainWidgets: ReadonlyMap<LinuxNode, GObject> = new Map()
  let editedFocus: FocusCapture | undefined

  const connectDraw = (area: GObject, shapes: ReadonlyArray<unknown>): void => {
    const interop = gtk.interop ?? (globalThis as { interop?: GtkApi["interop"] }).interop
    if (interop === undefined || gtk.gtk_drawing_area_set_draw_func === undefined) return
    const callbackOf = interop.callback as unknown as (
      fn: (widget: unknown, cr: GObject) => undefined,
      signature: { readonly returns: unknown; readonly args: ReadonlyArray<unknown> }
    ) => unknown
    const callback = callbackOf(
      (_widget, cr) => {
        paintShapes(gtk, cr, shapes)
        return undefined
      },
      {
        returns: interop.types.void,
        args: [interop.types.pointer, interop.types.pointer, interop.types.int32, interop.types.int32, interop.types.pointer]
      }
    )
    gtk.gtk_drawing_area_set_draw_func(area, callback, null, null)
  }

  const buildFixed = (
    items: ReadonlyArray<WidgetItem>,
    width: number,
    height: number,
    disconnects: Array<() => void>,
    widgets: Map<LinuxNode, GObject>
  ): GObject => {
    const fixed = gtk.gtk_fixed_new()
    gtk.gtk_widget_set_size_request?.(fixed, Math.round(width), Math.round(height))
    const labeledButtons = new Set<LinuxNode>()
    for (const item of items) {
      if (hasSvgAncestor(item.node)) continue
      let widget: GObject
      let innerLabel: GObject | undefined
      let widgetCssClass = item.cssClass
      if (item.style.srOnly) {
        const clip = gtk.gtk_box_new(ORIENTATION_VERTICAL, 0)
        const label = gtk.gtk_label_new(item.text ?? descendantText(item.node))
        gtk.gtk_label_set_wrap?.(label, 0)
        gtk.gtk_label_set_xalign?.(label, 0)
        gtk.gtk_widget_set_can_target?.(label, 0)
        gtk.gtk_box_append?.(clip, label)
        gtk.gtk_widget_set_overflow?.(clip, OVERFLOW_HIDDEN)
        gtk.gtk_widget_set_opacity?.(clip, 0)
        widget = clip
      } else if (item.isInput) {
        const entry = gtk.gtk_entry_new()
        if (item.placeholder) gtk.gtk_entry_set_placeholder_text?.(entry, item.placeholder)
        if (item.node.attrs["type"]?.toLowerCase() === "password") {
          gtk.gtk_entry_set_visibility?.(entry, 0)
        }
        if (item.inputValue) gtk.gtk_editable_set_text?.(entry, item.inputValue)
        disconnects.push(connectSignal(gtk, entry, "changed", () => {
          editedFocus = { node: item.node, position: gtk.gtk_editable_get_position?.(entry) ?? -1 }
          handle()?.input(item.node, String(gtk.gtk_editable_get_text?.(entry) ?? ""))
        }))
        // GTK takes focus only on the text itself, so a press on the entry's padding would do nothing.
        const press = gtk.gtk_gesture_click_new?.()
        if (press) {
          gtk.gtk_widget_add_controller?.(entry, press)
          disconnects.push(connectSignal(gtk, press, "pressed", () => {
            gtk.gtk_entry_grab_focus_without_selecting?.(entry)
          }))
        }
        const focusController = gtk.gtk_event_controller_focus_new?.()
        if (focusController) {
          gtk.gtk_widget_add_controller?.(entry, focusController)
          disconnects.push(connectSignal(gtk, focusController, "enter", () => {
            editedFocus = { node: item.node, position: gtk.gtk_editable_get_position?.(entry) ?? -1 }
          }))
        }
        widget = entry
      } else if (item.node.tag === "canvas") {
        const area = gtk.gtk_drawing_area_new?.() ?? gtk.gtk_box_new(ORIENTATION_VERTICAL, 0)
        const scene = item.node.props[CANVAS_SCENE_PROP] as
          | { readonly shapes?: ReadonlyArray<unknown> | undefined }
          | undefined
        if (scene?.shapes) connectDraw(area, scene.shapes)
        widget = area
      } else if (item.node.tag === "svg") {
        const area = gtk.gtk_drawing_area_new?.() ?? gtk.gtk_box_new(ORIENTATION_VERTICAL, 0)
        const shapes = buildDesktopSvgScene(
          desktopSvgNodeOf(item.node),
          { width: Math.max(1, item.frame.width), height: Math.max(1, item.frame.height) },
          toCssRgba(item.style.color)
        )
        if (shapes.length > 0) connectDraw(area, shapes)
        widget = area
      } else if (item.isInteractive) {
        const button = gtk.gtk_button_new()
        if (item.text) {
          const label = gtk.gtk_label_new(item.text)
          gtk.gtk_label_set_wrap?.(label, 1)
          gtk.gtk_button_set_child?.(button, label)
        } else {
          const text = descendantText(item.node).trim()
          if (text && !hasBlockDescendant(item.node) && !hasPaintedDescendant(item.node)) {
            gtk.gtk_button_set_label?.(button, text)
            labeledButtons.add(item.node)
          }
        }
        disconnects.push(connectSignal(gtk, button, "clicked", () => {
          handle()?.click(item.node)
        }))
        widget = button
      } else if (item.text) {
        if (hasLabeledAncestor(item.node, labeledButtons)) continue
        const label = gtk.gtk_label_new(item.text)
        gtk.gtk_label_set_wrap?.(label, 1)
        if (item.style.breakWords === true) gtk.gtk_label_set_wrap_mode?.(label, 2)
        if (item.style.truncate === true) {
          gtk.gtk_label_set_wrap?.(label, 0)
          gtk.gtk_label_set_ellipsize?.(label, 3)
        }
        gtk.gtk_label_set_xalign?.(
          label,
          item.style.textAlign === "center" ? 0.5 : item.style.textAlign === "right" ? 1 : 0
        )
        const needsBox = (item.style.backgroundColor !== undefined && item.style.backgroundColor.a > 0) ||
          (item.style.borderWidth > 0 && item.style.borderColor !== undefined)
        if (needsBox) {
          const box = gtk.gtk_box_new(ORIENTATION_VERTICAL, 0)
          gtk.gtk_widget_set_vexpand?.(label, 1)
          gtk.gtk_box_append?.(box, label)
          innerLabel = label
          widgetCssClass = `${item.cssClass}-box`
          widget = box
        } else widget = label
      } else {
        widget = gtk.gtk_box_new(ORIENTATION_VERTICAL, 0)
      }
      widgets.set(item.node, widget)
      if (!item.isInteractive && !item.isInput) gtk.gtk_widget_set_can_target?.(widget, 0)
      gtk.gtk_widget_add_css_class?.(widget, widgetCssClass)
      if (innerLabel) {
        gtk.gtk_widget_add_css_class?.(innerLabel, `${item.cssClass}-text`)
        gtk.gtk_widget_set_can_target?.(innerLabel, 0)
      }
      gtk.gtk_widget_set_size_request?.(
        widget,
        Math.max(1, Math.round(item.frame.width)),
        Math.max(1, Math.round(item.frame.height))
      )
      gtk.gtk_fixed_put(fixed, widget, item.frame.x, item.frame.y)
    }
    return fixed
  }

  return {
    mode: "gtk4",
    renderFrame: (items, stylesheet, contentHeight, viewportWidth) => {
      const captured = editedFocus !== undefined && mainWidgets.has(editedFocus.node)
        ? [editedFocus]
        : captureFocus(gtk, mainWidgets)
      disconnectAll(active)
      mainCss = stylesheet
      syncCss()
      const widgets = new Map<LinuxNode, GObject>()
      gtk.gtk_scrolled_window_set_child(scroller, buildFixed(items, viewportWidth, contentHeight, active, widgets))
      mainWidgets = widgets
      restoreFocus(gtk, widgets, captured)
      const hadjustment = gtk.gtk_scrolled_window_get_hadjustment?.(scroller)
      if (hadjustment) gtk.gtk_adjustment_set_value?.(hadjustment, 0)
    },
    openDialog: (dialog, items, stylesheet, width, height, _dark, onClose) => {
      const id = nextDialogId++
      const dialogWin = gtk.gtk_window_new()
      gtk.gtk_window_set_title?.(dialogWin, dialogTitle(dialog) || title())
      gtk.gtk_window_set_default_size?.(dialogWin, Math.round(width), Math.round(height))
      gtk.gtk_window_set_modal?.(dialogWin, 1)
      gtk.gtk_window_set_transient_for?.(dialogWin, rootWindow)
      gtk.gtk_widget_add_css_class?.(dialogWin, "efui-root")
      gtk.gtk_widget_add_css_class?.(dialogWin, `efui-dlg-${id}`)
      dialogCss.set(id, scopeDialogCss(id, stylesheet))
      syncCss()
      const windowDisconnect = connectSignal(gtk, dialogWin, "close-request", () => {
        onClose()
        return false
      }, true)
      const keys = gtk.gtk_event_controller_key_new?.()
      const keyDisconnect = keys === undefined ? undefined : connectEscape(gtk, keys, () => {
        gtk.gtk_window_close?.(dialogWin)
      })
      if (keys !== undefined) gtk.gtk_widget_add_controller?.(dialogWin, keys)
      const contentDisconnects: Array<() => void> = []
      const widgets = new Map<LinuxNode, GObject>()
      gtk.gtk_window_set_child(dialogWin, buildFixed(items, width, height, contentDisconnects, widgets))
      gtk.gtk_window_present(dialogWin)
      const dialogHandle: DialogHandle = {
        id,
        dialogWin,
        windowDisconnect: () => {
          windowDisconnect()
          keyDisconnect?.()
        },
        contentDisconnects,
        widgets
      }
      return dialogHandle
    },
    updateDialog: (raw, items, stylesheet, width, height) => {
      const dialogHandle = raw as DialogHandle | undefined
      if (!dialogHandle?.dialogWin) return
      const captured = editedFocus !== undefined && dialogHandle.widgets.has(editedFocus.node)
        ? [editedFocus]
        : captureFocus(gtk, dialogHandle.widgets)
      disconnectAll(dialogHandle.contentDisconnects)
      dialogCss.set(dialogHandle.id, scopeDialogCss(dialogHandle.id, stylesheet))
      syncCss()
      const widgets = new Map<LinuxNode, GObject>()
      gtk.gtk_window_set_child(
        dialogHandle.dialogWin,
        buildFixed(items, width, height, dialogHandle.contentDisconnects, widgets)
      )
      dialogHandle.widgets = widgets
      restoreFocus(gtk, widgets, captured)
    },
    closeDialog: (raw) => {
      const dialogHandle = raw as DialogHandle | undefined
      if (!dialogHandle) return
      dialogHandle.windowDisconnect()
      disconnectAll(dialogHandle.contentDisconnects)
      dialogCss.delete(dialogHandle.id)
      syncCss()
      try {
        gtk.gtk_window_destroy?.(dialogHandle.dialogWin)
      } catch {
        // The window may already be destroyed.
      }
    },
    setTitle: (next) => {
      try {
        gtk.gtk_window_set_title?.(rootWindow, next)
      } catch {
        // The window may already be destroyed.
      }
    },
    dispose: () => {
      disconnectAll(active)
      dialogCss.clear()
    }
  }
}

const napiModule = "@nativescript/linux-napi"

/**
 * Starts a Linux app that renders `component` in a GTK 4 window. Inside the
 * `@nativescript/linux` runtime it calls GTK through the runtime's globals;
 * otherwise it loads `@nativescript/linux-napi`.
 *
 * **Details**
 *
 * With `@nativescript/linux-napi`, the returned promise runs the GLib main
 * loop and resolves once the window closes. Under `@nativescript/linux`, the
 * runtime owns the main loop and the promise resolves once the window shows.
 * The window keeps the width it opened with.
 *
 * @stability experimental
 * @category constructors
 * @since 4.2.0
 */
export const run = async <
  Name extends string,
  Props,
  Model,
  Msg,
  Events,
  R,
  V extends View.Elements,
  RF = never,
  RP = never
>(
  component:
    & Component.Members<Name, Props, Model, Msg, Events, R, V, any>
    & LinuxRoot<V>,
  props: Component.PropsInput<Props, never, RP>,
  options?: RunOptions<V, RF, Events, Exclude<R | RF | RP, Html.Host>> | undefined
): Promise<void> => {
  const width = options?.width ?? 460
  const height = options?.height ?? 840
  let title = options?.title ?? ""
  const isDark = (): boolean => options?.appearance === "dark"

  let gtk = gtkGlobals()
  const usingNapi = gtk === undefined
  if (gtk === undefined) {
    const loaded = (await import(napiModule)) as { readonly default?: GtkApi } & GtkApi
    gtk = loaded.default ?? loaded
    useGtkModule(gtk)
  }
  const api = gtk

  api.gtk_init?.()
  const window = api.gtk_window_new()
  api.gtk_window_set_title?.(window, title)
  api.gtk_window_set_default_size?.(window, width, height)
  api.gtk_widget_add_css_class?.(window, "efui-root")
  const scroller = api.gtk_scrolled_window_new()
  // GtkPolicyType NEVER (3) horizontally: the layout is fixed-width, so an
  // overflowing child must clip instead of scrolling the page sideways.
  // AUTOMATIC (1) vertically keeps long pages scrollable.
  api.gtk_scrolled_window_set_policy?.(scroller, 3, 1)
  api.gtk_window_set_child(window, scroller)

  let handle: Handle | undefined
  const backend = createGtk4Backend(api, window, scroller, () => handle, () => title)
  handle = makeHost({
    getViewportWidth: () => width,
    getDarkMode: isDark,
    backend,
    onTitle: (next) => {
      title = next
    },
    runsMounts: options?.runsMounts
  })

  const app = mount(component, props, handle, options)
  const provided = options?.layer ? Layer.provide(app, options.layer) : app
  Effect.runFork(Layer.launch(provided as Layer.Layer<never>))

  api.gtk_window_present(window)

  const runGLib = api.runGLib
  if (!usingNapi || runGLib === undefined) return
  await new Promise<void>((resolve) => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      handle?.dispose()
      api.stopGLib?.()
      resolve()
    }
    connectSignal(api, window, "close-request", () => {
      finish()
      return false
    }, true)
    if (options?.autoCloseMs) {
      setTimeout(() => {
        api.gtk_window_destroy?.(window)
        finish()
      }, options.autoCloseMs)
    }
    runGLib()
  })
}
