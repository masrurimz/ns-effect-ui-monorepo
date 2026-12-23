/**
 * The host core `WindowsHost` and `LinuxHost` share: after each flush it lays
 * the tree out and hands a backend a flat list of absolutely positioned
 * items, one per element drawn, and opens a dialog window per open modal.
 */
import type * as Renderer from "effect/ui/Renderer"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import { estimateTextSize, type LayoutNode, layoutTree, measureNode, type Rect } from "./desktopLayout.ts"
import {
  type ComputedBoxStyle,
  type DesktopGroups,
  type InheritedText,
  paletteOf,
  resolveDesktopStyle,
  type RgbaColor
} from "./desktopStyles.ts"
import {
  activate,
  collectDialogs,
  currentValue,
  type DesktopNode,
  dialogWantsOpen,
  elementChildren,
  fire,
  layoutOf,
  makeNodeFields,
  makeTreeHost,
  setLayout,
  userEdit
} from "./desktopTree.ts"

/** @internal */
export const CANVAS_SCENE_PROP = "@desktop/canvasScene"

/** @internal */
export interface FrameItem<N> {
  readonly node: N
  /** Relative to the window's or dialog's content. */
  readonly frame: Rect
  readonly style: ComputedBoxStyle
  readonly text: string | undefined
  readonly isInteractive: boolean
  readonly isInput: boolean
  readonly inputValue: string
  readonly placeholder: string
}

/** @internal */
export interface FrameHost<N, Item> {
  readonly host: Renderer.Host<N>
  readonly root: N
  readonly relayout: () => void
  readonly items: () => ReadonlyArray<Item>
  readonly dialogItems: (dialog: N) => ReadonlyArray<Item>
  readonly click: (node: N, x?: number, y?: number) => void
  readonly input: (node: N, value: string) => void
  readonly dispose: () => void
}

const DIALOG_WIDTH = 420
const DIALOG_MIN_HEIGHT = 240

const inlineText = <N extends DesktopNode<N>>(node: N): string => {
  if (node.kind === "text") return node.text
  let out = ""
  for (const child of node.children) {
    if (child.kind === "text") out += child.text
    else if (child.tag === "span" && !child.className.split(/\s+/).includes("sr-only")) out += inlineText(child)
  }
  return out
}

const allText = <N extends DesktopNode<N>>(node: N): string => {
  if (node.kind === "text") return node.text
  let out = ""
  for (const child of node.children) out += allText(child)
  return out
}

const hasBlockChildren = <N extends DesktopNode<N>>(node: N): boolean =>
  elementChildren(node).some((child) => child.tag !== "span")

const isInteractive = <N extends DesktopNode<N>>(node: N): boolean =>
  node.tag === "button" || node.tag === "a" || node.handlers["click"] !== undefined

/**
 * The topmost interactive or input item at `(x, y)`.
 *
 * @internal
 */
export const hitTest = <Item extends FrameItem<unknown>>(
  items: ReadonlyArray<Item>,
  x: number,
  y: number
): Item | undefined => {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!
    if (!item.isInteractive && !item.isInput) continue
    const f = item.frame
    if (x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height) return item
  }
  return undefined
}

/** @internal */
export const makeFrameHost = <N extends DesktopNode<N>, Item>(config: {
  readonly getViewportWidth: () => number
  readonly getDarkMode: () => boolean
  readonly runsMounts: Renderer.Host<N>["runsMounts"]
  readonly desktopMounts?: boolean | undefined
  readonly onTitle?: ((title: string) => void) | undefined
  readonly toItem: (item: FrameItem<N>, index: number) => Item
  readonly render: (items: ReadonlyArray<Item>, contentHeight: number, viewportWidth: number, dark: boolean) => void
  readonly openDialog?:
    | ((
      dialog: N,
      items: ReadonlyArray<Item>,
      width: number,
      height: number,
      dark: boolean,
      onClose: () => void
    ) => unknown)
    | undefined
  readonly updateDialog?:
    | ((handle: unknown, items: ReadonlyArray<Item>, width: number, height: number, dark: boolean) => void)
    | undefined
  readonly closeDialog?: ((handle: unknown) => void) | undefined
  readonly dispose?: (() => void) | undefined
}): FrameHost<N, Item> => {
  const make = (kind: DesktopNode<N>["kind"], tag: string, text: string) => makeNodeFields<N>(kind, tag, text) as N
  const root = make("root", "#root", "")
  const openDialogs = new Map<N, { readonly handle: unknown; items: ReadonlyArray<Item> }>()
  let latestItems: ReadonlyArray<Item> = []

  const buildLayoutNode = (
    node: N,
    inheritedColor: RgbaColor,
    dark: boolean,
    isDialogRoot: boolean,
    groups: DesktopGroups = {},
    inheritedText?: InheritedText
  ): LayoutNode => {
    const style = resolveDesktopStyle(
      node.tag,
      node.className,
      node.attrs,
      inheritedColor,
      dark,
      config.getViewportWidth(),
      groups,
      inheritedText
    )
    const ownGroups: Record<string, Readonly<Record<string, string | undefined>>> = { ...groups }
    for (const token of node.className.split(/\s+/)) {
      const groupName = token === "group" ? "" : token.startsWith("group/") ? token.slice("group/".length) : undefined
      if (groupName !== undefined) {
        const dataAttrs: Record<string, string | undefined> = {}
        for (const [key, value] of Object.entries(node.attrs)) {
          if (key.startsWith("data-") || key.startsWith("aria-")) dataAttrs[key] = value
        }
        ownGroups[groupName] = dataAttrs
      }
    }
    if (isDialogRoot) {
      style.display = "flex"
      style.flexDirection = "column"
      style.padTop =
        style.padRight =
        style.padBottom =
        style.padLeft =
          20
      style.gap = 12
      style.fullWidth = true
    }
    const isPortal = !isDialogRoot && node.tag === "dialog"
    const blocks = hasBlockChildren(node)
    const styledInlineChild = style.flexDirection === "row" && elementChildren(node).some((child) => {
      const childStyle = resolveDesktopStyle(
        child.tag,
        child.className,
        child.attrs,
        style.color,
        dark,
        config.getViewportWidth(),
        ownGroups
      )
      return childStyle.backgroundColor !== undefined || childStyle.borderWidth > 0 ||
        childStyle.width !== undefined || childStyle.height !== undefined || childStyle.srOnly === true
    })
    // A flex row lays out each child on its own, so spans keep their own
    // spacing and weight instead of joining into one string.
    const flexItems = /(?:^|\s)(?:inline-)?flex(?:\s|$)/.test(node.className) &&
      elementChildren(node).length > 0 &&
      node.children.every((child) => child.kind === "element" || child.text.trim() === "")
    const recurses = !isPortal && (blocks || styledInlineChild || flexItems)
    const text = !recurses && node.tag !== "input" ? inlineText(node).trim() : ""
    const ln: LayoutNode = {
      tag: node.tag,
      isPortal,
      style,
      text: text.length > 0 ? text : undefined,
      children: recurses
        ? elementChildren(node).map((child) => buildLayoutNode(child, style.color, dark, false, ownGroups, style))
        : [],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    setLayout(node, ln)
    return ln
  }

  // Items are drawn flat, so `overflow: hidden` can't cut one in half; it
  // drops the ones that lie wholly outside the box.
  const flatten = (
    node: N,
    offsetX: number,
    offsetY: number,
    out: Array<Item>,
    isDialogRoot: boolean,
    clip?: Rect
  ): void => {
    const ln = layoutOf(node)
    if (!ln || (ln.isPortal && !isDialogRoot)) return
    if (ln.style.display === "none") {
      if (ln.style.srOnly) {
        const text = allText(node).replace(/\s+/g, " ").trim()
        out.push(config.toItem({
          node,
          frame: { x: offsetX + ln.frame.x, y: offsetY + ln.frame.y, width: 0, height: 0 },
          style: ln.style,
          text: text.length > 0 ? text : undefined,
          isInteractive: false,
          isInput: false,
          inputValue: "",
          placeholder: ""
        }, out.length))
      }
      return
    }
    const frame: Rect = {
      x: offsetX + ln.frame.x,
      y: offsetY + ln.frame.y,
      width: ln.frame.width,
      height: ln.frame.height
    }
    if (
      clip !== undefined && frame.width > 0 && frame.height > 0 &&
      (frame.x + frame.width <= clip.x || frame.x >= clip.x + clip.width ||
        frame.y + frame.height <= clip.y || frame.y >= clip.y + clip.height)
    ) return
    out.push(config.toItem({
      node,
      frame,
      style: ln.style,
      text: ln.text,
      isInteractive: isInteractive(node),
      isInput: node.tag === "input",
      inputValue: currentValue(node),
      placeholder: node.attrs["placeholder"] ?? ""
    }, out.length))
    if (hasBlockChildren(node) || ln.children.length > 0) {
      const childClip = ln.style.overflowHidden === true ? frame : clip
      for (const child of elementChildren(node)) flatten(child, frame.x, frame.y, out, false, childClip)
    }
  }

  const close = (dialog: N): void => {
    const entry = openDialogs.get(dialog)
    if (entry === undefined) return
    openDialogs.delete(dialog)
    config.closeDialog?.(entry.handle)
  }

  const syncDialogs = (dark: boolean): void => {
    const found = collectDialogs(root)
    for (const dialog of Array.from(openDialogs.keys())) {
      if (!found.includes(dialog)) close(dialog)
    }
    for (const dialog of found) {
      const entry = openDialogs.get(dialog)
      if (!dialogWantsOpen(dialog)) {
        close(dialog)
        continue
      }
      const ln = buildLayoutNode(dialog, paletteOf(dark).foreground, dark, true)
      const height = Math.max(DIALOG_MIN_HEIGHT, measureNode(ln, DIALOG_WIDTH, estimateTextSize).height + 16)
      layoutTree(ln, 0, 0, DIALOG_WIDTH, height, estimateTextSize)
      const items: Array<Item> = []
      flatten(dialog, 0, 0, items, true)
      if (entry === undefined) {
        const handle = config.openDialog?.(dialog, items, DIALOG_WIDTH, height, dark, () => {
          if (!openDialogs.delete(dialog)) return
          fire(dialog, "cancel", { cancelable: true })
        })
        openDialogs.set(dialog, { handle, items })
      } else {
        entry.items = items
        config.updateDialog?.(entry.handle, items, DIALOG_WIDTH, height, dark)
      }
    }
  }

  const relayout = (): void => {
    const dark = config.getDarkMode()
    const viewportW = Math.max(320, config.getViewportWidth())
    const primary = elementChildren(root)[0]
    if (primary) {
      const ln = buildLayoutNode(primary, paletteOf(dark).foreground, dark, false)
      const totalH = Math.max(measureNode(ln, viewportW, estimateTextSize).height, 100)
      layoutTree(ln, 0, 0, viewportW, totalH, estimateTextSize)
      const items: Array<Item> = []
      flatten(primary, 0, 0, items, false)
      latestItems = items
      config.render(items, totalH, viewportW, dark)
    }
    syncDialogs(dark)
  }

  const desktopMounts: Renderer.Host<N>["runsMounts"] = (mount, send, changes) => {
    if (mount.mount.name === "MeasureChartWidth") {
      let lastWidth = 0
      const measure = Effect.gen(function* () {
        const width = Math.round(layoutOf(mount.node)?.frame.width ?? 0)
        if (width > 0 && width !== lastWidth) {
          lastWidth = width
          yield* send(width)
        }
      })
      return Effect.gen(function* () {
        yield* measure
        yield* Stream.runForEach(Stream.tick("300 millis"), () => measure)
      })
    }
    if (mount.mount.name === "Canvas.Paint") {
      return Stream.runForEach(changes, (args) =>
        Effect.sync(() => {
          mount.node.props[CANVAS_SCENE_PROP] = args
          relayout()
        })
      )
    }
    return Effect.void
  }

  const host = makeTreeHost<N>({
    make,
    commit: relayout,
    runsMounts: config.desktopMounts === true && config.runsMounts !== true ? desktopMounts : config.runsMounts,
    onTitle: config.onTitle
  })

  return {
    host,
    root,
    relayout,
    items: () => latestItems,
    dialogItems: (dialog) => openDialogs.get(dialog)?.items ?? [],
    click: (node, x, y) => activate(node, x, y),
    input: (node, value) => userEdit(node, value, ["input", "change"], relayout),
    dispose: () => {
      for (const entry of openDialogs.values()) config.closeDialog?.(entry.handle)
      openDialogs.clear()
      config.dispose?.()
    }
  }
}
