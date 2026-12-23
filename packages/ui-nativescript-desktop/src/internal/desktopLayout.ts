/**
 * The layout engine the desktop hosts share: column and row flex (with
 * `flex-1`, `space-between`, `center` and `flex-end`) and equal-column grids,
 * assigning each node a frame relative to its parent, top-down.
 */
import type { ComputedBoxStyle } from "./desktopStyles.ts"

/** @internal */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** @internal */
export interface LayoutNode {
  readonly tag: string
  readonly isPortal: boolean
  readonly style: ComputedBoxStyle
  readonly text: string | undefined
  readonly children: ReadonlyArray<LayoutNode>
  frame: Rect
}

/** @internal */
export type TextMeasurer = (
  text: string,
  style: ComputedBoxStyle,
  maxWidth: number
) => { readonly width: number; readonly height: number }

const isLaidOut = (node: LayoutNode): boolean =>
  node.style.display !== "none" && node.style.srOnly !== true && !node.isPortal

type MeasureCache = Map<LayoutNode, Map<number, { readonly width: number; readonly height: number }>>

/**
 * The size `node` takes within `availableWidth`.
 *
 * @internal
 */
export const measureNode = (
  node: LayoutNode,
  availableWidth: number,
  measureText: TextMeasurer,
  cache?: MeasureCache
): { readonly width: number; readonly height: number } => {
  const s = node.style
  if (!isLaidOut(node)) return { width: 0, height: 0 }

  if (cache !== undefined) {
    const cached = cache.get(node)?.get(availableWidth)
    if (cached !== undefined) return cached
  }

  const store = (size: { readonly width: number; readonly height: number }) => {
    if (cache !== undefined) {
      let byWidth = cache.get(node)
      if (byWidth === undefined) {
        byWidth = new Map()
        cache.set(node, byWidth)
      }
      byWidth.set(availableWidth, size)
    }
    return size
  }

  const padX = s.padLeft + s.padRight
  const padY = s.padTop + s.padBottom
  const maxInnerW = Math.max(0, (s.width !== undefined ? s.width : availableWidth) - padX)

  if (node.tag === "input") {
    const w = s.width ?? (s.fullWidth ? availableWidth : Math.min(260, availableWidth))
    return store({ width: w, height: s.height ?? 38 })
  }

  const visibleChildren = node.children.filter(isLaidOut)

  if (visibleChildren.length === 0) {
    if (node.text && node.text.length > 0) {
      const m = measureText(node.text, s, maxInnerW)
      const w = s.width ?? (s.fullWidth ? availableWidth : Math.min(availableWidth, Math.ceil(m.width) + padX))
      const h = s.height ?? Math.ceil(m.height) + padY
      return store({ width: w, height: h })
    }
    return store({
      width: s.width ?? (s.fullWidth ? availableWidth : padX),
      height: s.height ?? padY
    })
  }

  if (s.display === "grid" && s.gridCols > 0) {
    const cols = s.gridCols
    const colW = Math.max(0, (maxInnerW - s.gap * Math.max(0, cols - 1)) / cols)
    const rows = Math.ceil(visibleChildren.length / cols)
    let totalH = 0
    for (let r = 0; r < rows; r++) {
      let rowH = 0
      for (let c = 0; c < cols; c++) {
        const child = visibleChildren[r * cols + c]
        if (!child) continue
        const cm = measureNode(child, colW, measureText, cache)
        rowH = Math.max(rowH, cm.height + child.style.marginTop + child.style.marginBottom)
      }
      totalH += rowH
      if (r < rows - 1) totalH += s.gap
    }
    return store({ width: s.width ?? availableWidth, height: s.height ?? totalH + padY })
  }

  if (s.flexDirection === "row") {
    if (s.flexWrap) {
      const lines = rowLines(visibleChildren, maxInnerW, s.gap, measureText, cache)
      const linesH =
        lines.reduce((acc, line) => acc + line.height, 0) + s.gap * Math.max(0, lines.length - 1)
      const maxLineW = lines.reduce((acc, line) => Math.max(acc, line.width), 0)
      const lineGrows = visibleChildren.some((child) => child.style.flexGrow > 0)
      const needFullW =
        s.fullWidth || s.justifyContent === "space-between" || s.justifyContent === "flex-end" || lineGrows
      return store({
        width: s.width ?? (needFullW ? availableWidth : Math.min(availableWidth, maxLineW + padX)),
        height: s.height ?? linesH + padY
      })
    }
    const sizes = measureRow(visibleChildren, maxInnerW, s.gap, measureText, cache)
    const totalGaps = s.gap * Math.max(0, visibleChildren.length - 1)
    let sumW = totalGaps
    let maxH = 0
    let grows = false
    for (const child of visibleChildren) {
      const m = sizes.get(child)!
      sumW += m.width + child.style.marginLeft + child.style.marginRight
      maxH = Math.max(maxH, m.height + child.style.marginTop + child.style.marginBottom)
      if (child.style.flexGrow > 0) grows = true
    }
    const needFull = s.fullWidth || s.justifyContent === "space-between" || s.justifyContent === "flex-end" || grows
    return store({
      width: s.width ?? (needFull ? availableWidth : Math.min(availableWidth, sumW + padX)),
      height: s.height ?? maxH + padY
    })
  }

  let totalH = 0
  let maxW = 0
  visibleChildren.forEach((child, idx) => {
    const m = measureNode(child, maxInnerW, measureText, cache)
    maxW = Math.max(maxW, m.width)
    totalH += m.height + child.style.marginTop + child.style.marginBottom
    if (idx < visibleChildren.length - 1) totalH += s.gap
  })
  const w = s.width ?? (s.fullWidth ? availableWidth : Math.min(availableWidth, maxW + padX))
  return store({ width: w, height: s.height ?? totalH + padY })
}

const measureRow = (
  children: ReadonlyArray<LayoutNode>,
  innerW: number,
  gap: number,
  measureText: TextMeasurer,
  cache?: MeasureCache
): Map<LayoutNode, { readonly width: number; readonly height: number }> => {
  const sizes = new Map<LayoutNode, { readonly width: number; readonly height: number }>()
  let fixedW = 0
  let growTotal = 0
  for (const child of children) {
    if (child.style.flexGrow > 0) {
      growTotal += child.style.flexGrow
    } else {
      const m = measureNode(child, innerW, measureText, cache)
      sizes.set(child, m)
      fixedW += m.width + child.style.marginLeft + child.style.marginRight
    }
  }
  const remaining = Math.max(0, innerW - fixedW - gap * Math.max(0, children.length - 1))
  for (const child of children) {
    if (child.style.flexGrow > 0) {
      const share = (remaining * child.style.flexGrow) / growTotal
      const m = measureNode(child, share, measureText, cache)
      sizes.set(child, { width: share, height: m.height })
    }
  }
  return sizes
}

interface RowLineItem {
  readonly child: LayoutNode
  width: number
  height: number
}

interface RowLine {
  readonly items: Array<RowLineItem>
  width: number
  height: number
}

const rowLines = (
  children: ReadonlyArray<LayoutNode>,
  innerW: number,
  gap: number,
  measureText: TextMeasurer,
  cache?: MeasureCache
): Array<RowLine> => {
  const lines: Array<RowLine> = []
  for (const child of children) {
    const m = measureNode(child, innerW, measureText, cache)
    const item: RowLineItem = {
      child,
      width: child.style.flexBasisFull ? innerW : m.width,
      height: m.height
    }
    let line = lines.at(-1)
    const extra = (line === undefined || line.items.length === 0 ? 0 : gap) + item.width
    if (line === undefined || line.width + extra > innerW) {
      line = { items: [], width: 0, height: 0 }
      lines.push(line)
    }
    line.items.push(item)
    line.width += (line.items.length > 1 ? gap : 0) + item.width
  }
  for (const line of lines) {
    const growTotal = line.items.reduce((acc, item) => acc + Math.max(0, item.child.style.flexGrow), 0)
    if (growTotal > 0) {
      const remaining = Math.max(0, innerW - line.width)
      for (const item of line.items) {
        const grow = item.child.style.flexGrow
        if (grow > 0) {
          item.width += (remaining * grow) / growTotal
          item.height = measureNode(item.child, item.width, measureText, cache).height
        }
      }
      line.width = innerW
    }
    line.height = line.items.reduce(
      (acc, item) => Math.max(acc, item.height + item.child.style.marginTop + item.child.style.marginBottom),
      0
    )
  }
  return lines
}

/**
 * Lays `node` out at `(x, y, width, height)` and its children within it,
 * each frame relative to its parent's top-left corner.
 *
 * @internal
 */
export const layoutTree = (
  node: LayoutNode,
  x: number,
  y: number,
  width: number,
  height: number,
  measureText: TextMeasurer,
  cache: MeasureCache = new Map()
): void => {
  node.frame = { x: x + (node.style.translateX ?? 0), y, width, height }
  const s = node.style
  if (!isLaidOut(node)) return

  const visibleChildren = node.children.filter(isLaidOut)
  if (visibleChildren.length === 0) return

  const innerX = s.padLeft
  const innerY = s.padTop
  const innerW = Math.max(0, width - s.padLeft - s.padRight)
  const innerH = Math.max(0, height - s.padTop - s.padBottom)

  if (s.display === "grid" && s.gridCols > 0) {
    const cols = s.gridCols
    const colW = Math.max(0, (innerW - s.gap * Math.max(0, cols - 1)) / cols)
    const rows = Math.ceil(visibleChildren.length / cols)
    let curY = innerY
    for (let r = 0; r < rows; r++) {
      let rowH = 0
      const row: Array<LayoutNode> = []
      for (let c = 0; c < cols; c++) {
        const child = visibleChildren[r * cols + c]
        if (!child) continue
        rowH = Math.max(rowH, measureNode(child, colW, measureText, cache).height)
        row.push(child)
      }
      row.forEach((child, c) => {
        layoutTree(child, innerX + c * (colW + s.gap), curY + child.style.marginTop, colW, rowH, measureText, cache)
      })
      curY += rowH + s.gap
    }
    return
  }

  if (s.flexDirection === "row") {
    if (s.flexWrap) {
      const lines = rowLines(visibleChildren, innerW, s.gap, measureText, cache)
      let lineY = innerY
      for (const line of lines) {
        const totalGaps = s.gap * Math.max(0, line.items.length - 1)
        let curX = innerX
        let gap = s.gap
        if (s.justifyContent === "space-between" && line.items.length > 1) {
          gap = Math.max(s.gap, (innerW - line.width + totalGaps) / (line.items.length - 1))
        } else if (s.justifyContent === "flex-end") {
          curX = innerX + Math.max(0, innerW - line.width)
        } else if (s.justifyContent === "center") {
          curX = innerX + Math.max(0, (innerW - line.width) / 2)
        }
        for (const item of line.items) {
          const child = item.child
          const ch = s.alignItems === "stretch" ? line.height : item.height
          let cy = lineY + child.style.marginTop
          if (s.alignItems === "center") cy = lineY + Math.max(0, (line.height - ch) / 2)
          else if (s.alignItems === "flex-end") cy = lineY + Math.max(0, line.height - ch)
          layoutTree(child, curX, cy, item.width, ch, measureText, cache)
          curX += item.width + gap
        }
        lineY += line.height + s.gap
      }
      return
    }
    const measured = measureRow(visibleChildren, innerW, s.gap, measureText, cache)
    const totalGaps = s.gap * Math.max(0, visibleChildren.length - 1)
    const totalChildrenW = visibleChildren.reduce(
      (acc, c) => acc + measured.get(c)!.width + c.style.marginLeft + c.style.marginRight,
      0
    )
    let curX = innerX
    let gap = s.gap
    if (s.justifyContent === "space-between" && visibleChildren.length > 1) {
      gap = Math.max(s.gap, (innerW - totalChildrenW) / (visibleChildren.length - 1))
    } else if (s.justifyContent === "flex-end") {
      curX = innerX + Math.max(0, innerW - (totalChildrenW + totalGaps))
    } else if (s.justifyContent === "center") {
      curX = innerX + Math.max(0, (innerW - (totalChildrenW + totalGaps)) / 2)
    }
    for (const child of visibleChildren) {
      const m = measured.get(child)!
      const ch = s.alignItems === "stretch" ? innerH : m.height
      let cy = innerY + child.style.marginTop
      if (s.alignItems === "center") cy = innerY + Math.max(0, (innerH - ch) / 2)
      else if (s.alignItems === "flex-end") cy = innerY + Math.max(0, innerH - ch)
      layoutTree(child, curX + child.style.marginLeft, cy, m.width, ch, measureText, cache)
      curX += child.style.marginLeft + m.width + child.style.marginRight + gap
    }
    return
  }

  let curY = innerY
  for (const child of visibleChildren) {
    const m = measureNode(child, innerW, measureText, cache)
    const cw = child.style.width !== undefined
      ? child.style.width
      : s.alignItems === "stretch" || child.style.fullWidth
      ? innerW
      : m.width
    let cx = innerX + child.style.marginLeft
    if (s.alignItems === "center") cx = innerX + Math.max(0, (innerW - cw) / 2) + child.style.marginLeft
    else if (s.alignItems === "flex-end") cx = innerX + Math.max(0, innerW - cw) + child.style.marginLeft
    curY += child.style.marginTop
    layoutTree(child, cx, curY, cw, m.height, measureText, cache)
    curY += m.height + child.style.marginBottom + s.gap
  }
}

/**
 * Estimates a text's size from its length and font size, for hosts without
 * a native text measurer.
 *
 * @internal
 */
export const estimateTextSize: TextMeasurer = (text, style, maxWidth) => {
  if (!text) return { width: 0, height: Math.ceil(style.fontSize * 1.35) }
  const charW = style.fontSize * (style.fontWeight === "bold" || style.fontWeight === "semibold" ? 0.6 : 0.55)
  const lineH = Math.ceil(style.fontSize * 1.38)
  const limit = Math.max(24, maxWidth)
  let lines = 0
  let widest = 0
  for (const paragraph of text.split("\n")) {
    const rawW = paragraph.length * charW
    if (rawW <= limit) {
      lines += 1
      widest = Math.max(widest, rawW)
    } else {
      lines += Math.max(1, Math.ceil(rawW / limit))
      widest = limit
    }
  }
  return {
    width: Math.min(limit, Math.ceil(widest) + 4),
    height: Math.max(lineH, lines * lineH + 2)
  }
}
