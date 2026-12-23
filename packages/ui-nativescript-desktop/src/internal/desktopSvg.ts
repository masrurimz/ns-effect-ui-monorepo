/**
 * A minimal `<svg>` scene builder for the desktop hosts: flattens an SVG
 * subtree into canvas `Path` shapes in the tagged shape format the Linux
 * painter draws, resolving inheritance, `currentColor`, transforms and the
 * root `viewBox`. Geometry covers the elements Lucide-style icon sets use:
 * `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` and `polygon`
 * inside `g`, `a` and nested `svg` groups.
 */
import type { LinuxNode } from "../LinuxHost.ts"

/** @internal */
export interface DesktopSvgNode {
  readonly tag: string
  readonly attrs: Readonly<Record<string, string | undefined>>
  readonly children: ReadonlyArray<DesktopSvgNode>
}

type Matrix = readonly [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5]
]

const applyMatrix = (m: Matrix, x: number, y: number): { readonly x: number; readonly y: number } => ({
  x: m[0] * x + m[2] * y + m[4],
  y: m[1] * x + m[3] * y + m[5]
})

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g

const numbers = (text: string | undefined): Array<number> =>
  text === undefined ? [] : (text.match(NUMBER) ?? []).map(Number)

const parseTransform = (text: string | undefined): Matrix => {
  if (text === undefined) return IDENTITY
  let result: Matrix = IDENTITY
  const pattern = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const values = numbers(match[2])
    let next: Matrix = IDENTITY
    if (match[1] === "matrix" && values.length >= 6) {
      next = [values[0]!, values[1]!, values[2]!, values[3]!, values[4]!, values[5]!]
    } else if (match[1] === "translate") {
      next = [1, 0, 0, 1, values[0] ?? 0, values[1] ?? 0]
    } else if (match[1] === "scale") {
      next = [values[0] ?? 1, 0, 0, values[1] ?? values[0] ?? 1, 0, 0]
    } else if (match[1] === "rotate") {
      const angle = (values[0] ?? 0) * Math.PI / 180
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const rotate: Matrix = [cos, sin, -sin, cos, 0, 0]
      next = values.length >= 3
        ? multiply(multiply([1, 0, 0, 1, values[1]!, values[2]!], rotate), [1, 0, 0, 1, -values[1]!, -values[2]!])
        : rotate
    } else if (match[1] === "skewX") {
      next = [1, 0, Math.tan((values[0] ?? 0) * Math.PI / 180), 1, 0, 0]
    } else if (match[1] === "skewY") {
      next = [1, Math.tan((values[0] ?? 0) * Math.PI / 180), 0, 1, 0, 0]
    }
    result = multiply(result, next)
  }
  return result
}

type PathCommand =
  | { readonly _tag: "MoveTo"; readonly x: number; readonly y: number }
  | { readonly _tag: "LineTo"; readonly x: number; readonly y: number }
  | { readonly _tag: "QuadTo"; readonly cpx: number; readonly cpy: number; readonly x: number; readonly y: number }
  | {
    readonly _tag: "BezierTo"
    readonly cp1x: number
    readonly cp1y: number
    readonly cp2x: number
    readonly cp2y: number
    readonly x: number
    readonly y: number
  }
  | { readonly _tag: "Close" }

const arcToCubics = (
  out: Array<PathCommand>,
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rotation: number,
  large: number,
  sweep: number,
  x2: number,
  y2: number
): void => {
  if (x1 === x2 && y1 === y2) return
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  if (rx === 0 || ry === 0) {
    out.push({ _tag: "LineTo", x: x2, y: y2 })
    return
  }
  const phi = rotation * Math.PI / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cos * dx + sin * dy
  const y1p = -sin * dx + cos * dy
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (lambda > 1) {
    const scale = Math.sqrt(lambda)
    rx *= scale
    ry *= scale
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den))
  const cxp = (coef * rx * y1p) / ry
  const cyp = (-coef * ry * x1p) / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const theta = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
  let delta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
  if (!sweep && delta > 0) delta -= 2 * Math.PI
  else if (sweep && delta < 0) delta += 2 * Math.PI
  const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9))
  const step = delta / segments
  const t = (4 / 3) * Math.tan(step / 4)
  const map = (ux: number, uy: number) => ({
    x: cx + rx * cos * ux - ry * sin * uy,
    y: cy + rx * sin * ux + ry * cos * uy
  })
  for (let i = 0; i < segments; i++) {
    const a1 = theta + i * step
    const a2 = a1 + step
    const p1 = map(Math.cos(a1), Math.sin(a1))
    const p2 = map(Math.cos(a2), Math.sin(a2))
    const derivative = (a: number) => ({
      x: rx * cos * -Math.sin(a) * t - ry * sin * Math.cos(a) * t,
      y: rx * sin * -Math.sin(a) * t + ry * cos * Math.cos(a) * t
    })
    const d1 = derivative(a1)
    const d2 = derivative(a2)
    out.push({
      _tag: "BezierTo",
      cp1x: p1.x + d1.x,
      cp1y: p1.y + d1.y,
      cp2x: p2.x - d2.x,
      cp2y: p2.y - d2.y,
      x: p2.x,
      y: p2.y
    })
  }
}

const pathData = (d: string): Array<PathCommand> => {
  const out: Array<PathCommand> = []
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []
  let index = 0
  let command = ""
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let controlX = 0
  let controlY = 0
  let quadX = 0
  let quadY = 0
  let hasControl = false
  const read = (): number => {
    const token = tokens[index]
    index += 1
    return token === undefined ? 0 : Number.parseFloat(token)
  }
  const isLetter = (token: string | undefined): boolean => token !== undefined && /[A-Za-z]/.test(token)
  while (index < tokens.length) {
    if (isLetter(tokens[index])) {
      command = tokens[index]!
      index += 1
    }
    if (command === "") break
    const relative = command === command.toLowerCase()
    const op = command.toUpperCase()
    if (op === "Z") {
      out.push({ _tag: "Close" })
      x = startX
      y = startY
      hasControl = false
      command = ""
      continue
    }
    if (op === "M") {
      const nx = read()
      const ny = read()
      x = relative ? x + nx : nx
      y = relative ? y + ny : ny
      startX = x
      startY = y
      out.push({ _tag: "MoveTo", x, y })
      hasControl = false
      command = relative ? "l" : "L"
      continue
    }
    if (op === "L") {
      const nx = read()
      const ny = read()
      x = relative ? x + nx : nx
      y = relative ? y + ny : ny
      out.push({ _tag: "LineTo", x, y })
      hasControl = false
    } else if (op === "H") {
      const nx = read()
      x = relative ? x + nx : nx
      out.push({ _tag: "LineTo", x, y })
      hasControl = false
    } else if (op === "V") {
      const ny = read()
      y = relative ? y + ny : ny
      out.push({ _tag: "LineTo", x, y })
      hasControl = false
    } else if (op === "C") {
      const c1x = read()
      const c1y = read()
      const c2x = read()
      const c2y = read()
      const nx = read()
      const ny = read()
      const cp1x = relative ? x + c1x : c1x
      const cp1y = relative ? y + c1y : c1y
      const cp2x = relative ? x + c2x : c2x
      const cp2y = relative ? y + c2y : c2y
      x = relative ? x + nx : nx
      y = relative ? y + ny : ny
      out.push({ _tag: "BezierTo", cp1x, cp1y, cp2x, cp2y, x, y })
      controlX = cp2x
      controlY = cp2y
      hasControl = true
    } else if (op === "S") {
      const c2x = read()
      const c2y = read()
      const nx = read()
      const ny = read()
      const cp1x = hasControl ? 2 * x - controlX : x
      const cp1y = hasControl ? 2 * y - controlY : y
      const cp2x = relative ? x + c2x : c2x
      const cp2y = relative ? y + c2y : c2y
      x = relative ? x + nx : nx
      y = relative ? y + ny : ny
      out.push({ _tag: "BezierTo", cp1x, cp1y, cp2x, cp2y, x, y })
      controlX = cp2x
      controlY = cp2y
      hasControl = true
    } else if (op === "Q") {
      const cpx = read()
      const cpy = read()
      const nx = read()
      const ny = read()
      const qx = relative ? x + cpx : cpx
      const qy = relative ? y + cpy : cpy
      x = relative ? x + nx : nx
      y = relative ? y + ny : ny
      out.push({ _tag: "QuadTo", cpx: qx, cpy: qy, x, y })
      quadX = qx
      quadY = qy
      hasControl = false
    } else if (op === "T") {
      const nx = read()
      const ny = read()
      const qx = 2 * x - quadX
      const qy = 2 * y - quadY
      x = relative ? x + nx : nx
      y = relative ? y + ny : ny
      out.push({ _tag: "QuadTo", cpx: qx, cpy: qy, x, y })
      quadX = qx
      quadY = qy
      hasControl = false
    } else if (op === "A") {
      const rx = read()
      const ry = read()
      const rotation = read()
      const large = read()
      const sweep = read()
      const nx = read()
      const ny = read()
      const tx = relative ? x + nx : nx
      const ty = relative ? y + ny : ny
      arcToCubics(out, x, y, rx, ry, rotation, large, sweep, tx, ty)
      x = tx
      y = ty
      hasControl = false
    } else {
      break
    }
  }
  return out
}

const KAPPA = 0.5522847498307936

const ellipseCommands = (cx: number, cy: number, rx: number, ry: number): Array<PathCommand> => {
  const kx = rx * KAPPA
  const ky = ry * KAPPA
  return [
    { _tag: "MoveTo", x: cx + rx, y: cy },
    { _tag: "BezierTo", cp1x: cx + rx, cp1y: cy + ky, cp2x: cx + kx, cp2y: cy + ry, x: cx, y: cy + ry },
    { _tag: "BezierTo", cp1x: cx - kx, cp1y: cy + ry, cp2x: cx - rx, cp2y: cy + ky, x: cx - rx, y: cy },
    { _tag: "BezierTo", cp1x: cx - rx, cp1y: cy - ky, cp2x: cx - kx, cp2y: cy - ry, x: cx, y: cy - ry },
    { _tag: "BezierTo", cp1x: cx + kx, cp1y: cy - ry, cp2x: cx + rx, cp2y: cy - ky, x: cx + rx, y: cy },
    { _tag: "Close" }
  ]
}

const rectCommands = (
  x: number,
  y: number,
  w: number,
  h: number,
  rx: number,
  ry: number
): Array<PathCommand> => {
  if (rx <= 0 || ry <= 0) {
    return [
      { _tag: "MoveTo", x, y },
      { _tag: "LineTo", x: x + w, y },
      { _tag: "LineTo", x: x + w, y: y + h },
      { _tag: "LineTo", x, y: y + h },
      { _tag: "Close" }
    ]
  }
  const kx = rx * KAPPA
  const ky = ry * KAPPA
  return [
    { _tag: "MoveTo", x: x + rx, y },
    { _tag: "LineTo", x: x + w - rx, y },
    { _tag: "BezierTo", cp1x: x + w - rx + kx, cp1y: y, cp2x: x + w, cp2y: y + ry - ky, x: x + w, y: y + ry },
    { _tag: "LineTo", x: x + w, y: y + h - ry },
    {
      _tag: "BezierTo",
      cp1x: x + w,
      cp1y: y + h - ry + ky,
      cp2x: x + w - rx + kx,
      cp2y: y + h,
      x: x + w - rx,
      y: y + h
    },
    { _tag: "LineTo", x: x + rx, y: y + h },
    {
      _tag: "BezierTo",
      cp1x: x + rx - kx,
      cp1y: y + h,
      cp2x: x,
      cp2y: y + h - ry + ky,
      x,
      y: y + h - ry
    },
    { _tag: "LineTo", x, y: y + ry },
    { _tag: "BezierTo", cp1x: x, cp1y: y + ry - ky, cp2x: x + rx - kx, cp2y: y, x: x + rx, y },
    { _tag: "Close" }
  ]
}

const pointsCommands = (text: string | undefined, close: boolean): Array<PathCommand> => {
  const values = numbers(text)
  const out: Array<PathCommand> = []
  for (let i = 0; i + 1 < values.length; i += 2) {
    out.push(
      i === 0
        ? { _tag: "MoveTo", x: values[i]!, y: values[i + 1]! }
        : { _tag: "LineTo", x: values[i]!, y: values[i + 1]! }
    )
  }
  if (close && out.length > 0) out.push({ _tag: "Close" })
  return out
}

interface Inherited {
  readonly fill: string | undefined
  readonly stroke: string | undefined
  readonly strokeWidth: number
  readonly opacity: number
  readonly fillOpacity: number
  readonly strokeOpacity: number
  readonly color: string
}

const presentation = (attrs: Readonly<Record<string, string | undefined>>): Map<string, string> => {
  const map = new Map<string, string>()
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) map.set(key.toLowerCase(), value)
  }
  const style = map.get("style")
  if (style !== undefined) {
    for (const declaration of style.split(";")) {
      const colon = declaration.indexOf(":")
      if (colon > 0) map.set(declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).trim())
    }
  }
  return map
}

const withOpacity = (color: string | undefined, opacity: number): string | undefined => {
  if (color === undefined || color === "none") return undefined
  if (opacity >= 1) return color
  const hexLong = /^#([0-9a-f]{6})$/i.exec(color)
  const hexShort = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color)
  const rgb = /^rgba?\(([^)]*)\)$/i.exec(color)
  const channels = hexLong
    ? [
      Number.parseInt(hexLong[1]!.slice(0, 2), 16),
      Number.parseInt(hexLong[1]!.slice(2, 4), 16),
      Number.parseInt(hexLong[1]!.slice(4, 6), 16)
    ]
    : hexShort
    ? [
      Number.parseInt(hexShort[1]! + hexShort[1]!, 16),
      Number.parseInt(hexShort[2]! + hexShort[2]!, 16),
      Number.parseInt(hexShort[3]! + hexShort[3]!, 16)
    ]
    : rgb
    ? rgb[1]!.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map((part) => Number.parseFloat(part))
    : undefined
  if (channels === undefined || channels.some((channel) => !Number.isFinite(channel))) return color
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${opacity})`
}

const resolvePaint = (paint: string | undefined, inheritedColor: string): string | undefined => {
  if (paint === undefined) return undefined
  const trimmed = paint.trim()
  if (trimmed.toLowerCase() === "none") return undefined
  if (trimmed.toLowerCase() === "currentcolor") return inheritedColor
  return trimmed
}

const inherit = (parent: Inherited, attrs: Readonly<Record<string, string | undefined>>): Inherited => {
  const map = presentation(attrs)
  const color = map.get("color") ?? parent.color
  const opacityValue = (name: string, fallback: number): number => {
    const raw = map.get(name)
    if (raw === undefined) return fallback
    const parsed = Number.parseFloat(raw)
    return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : fallback
  }
  return {
    fill: map.has("fill") ? resolvePaint(map.get("fill"), color) : parent.fill,
    stroke: map.has("stroke") ? resolvePaint(map.get("stroke"), color) : parent.stroke,
    strokeWidth: map.get("stroke-width") !== undefined
      ? Number.parseFloat(map.get("stroke-width")!) || parent.strokeWidth
      : parent.strokeWidth,
    opacity: parent.opacity * opacityValue("opacity", 1),
    fillOpacity: opacityValue("fill-opacity", 1),
    strokeOpacity: opacityValue("stroke-opacity", 1),
    color
  }
}

const shapeCommands = (node: DesktopSvgNode): Array<PathCommand> => {
  const map = presentation(node.attrs)
  const num = (name: string): number => Number.parseFloat(map.get(name) ?? "") || 0
  switch (node.tag) {
    case "path":
      return pathData(map.get("d") ?? "")
    case "circle": {
      const r = Math.max(0, num("r"))
      return r === 0 ? [] : ellipseCommands(num("cx"), num("cy"), r, r)
    }
    case "ellipse": {
      const rx = Math.max(0, num("rx"))
      const ry = Math.max(0, num("ry"))
      return rx === 0 || ry === 0 ? [] : ellipseCommands(num("cx"), num("cy"), rx, ry)
    }
    case "rect": {
      const w = num("width")
      const h = num("height")
      if (w <= 0 || h <= 0) return []
      const rx = Math.min(w / 2, Math.max(0, Number.parseFloat(map.get("rx") ?? "") || Number.parseFloat(map.get("ry") ?? "") || 0))
      const ry = Math.min(h / 2, Math.max(0, Number.parseFloat(map.get("ry") ?? "") || Number.parseFloat(map.get("rx") ?? "") || 0))
      return rectCommands(num("x"), num("y"), w, h, rx, ry)
    }
    case "line":
      return [
        { _tag: "MoveTo", x: num("x1"), y: num("y1") },
        { _tag: "LineTo", x: num("x2"), y: num("y2") }
      ]
    case "polyline":
      return pointsCommands(map.get("points"), false)
    case "polygon":
      return pointsCommands(map.get("points"), true)
    default:
      return []
  }
}

const transformCommands = (commands: ReadonlyArray<PathCommand>, m: Matrix): Array<PathCommand> =>
  commands.map((command) => {
    switch (command._tag) {
      case "MoveTo":
      case "LineTo": {
        const point = applyMatrix(m, command.x, command.y)
        return { _tag: command._tag, x: point.x, y: point.y }
      }
      case "QuadTo": {
        const control = applyMatrix(m, command.cpx, command.cpy)
        const point = applyMatrix(m, command.x, command.y)
        return { _tag: "QuadTo", cpx: control.x, cpy: control.y, x: point.x, y: point.y }
      }
      case "BezierTo": {
        const first = applyMatrix(m, command.cp1x, command.cp1y)
        const second = applyMatrix(m, command.cp2x, command.cp2y)
        const point = applyMatrix(m, command.x, command.y)
        return { _tag: "BezierTo", cp1x: first.x, cp1y: first.y, cp2x: second.x, cp2y: second.y, x: point.x, y: point.y }
      }
      case "Close":
        return command
    }
  })

const viewBoxMatrix = (
  viewBox: string | undefined,
  preserve: string | undefined,
  width: number,
  height: number
): Matrix => {
  const values = numbers(viewBox)
  if (values.length < 4 || width <= 0 || height <= 0) return IDENTITY
  const [minX, minY, vbW, vbH] = values as [number, number, number, number]
  if (vbW <= 0 || vbH <= 0) return IDENTITY
  const parts = (preserve ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts[0] === "none") {
    return [width / vbW, 0, 0, height / vbH, -minX * (width / vbW), -minY * (height / vbH)]
  }
  const align = parts[0] ?? "xMidYMid"
  const scale = parts[1] === "slice"
    ? Math.max(width / vbW, height / vbH)
    : Math.min(width / vbW, height / vbH)
  const xAlign = align.startsWith("xMin") ? 0 : align.startsWith("xMax") ? 1 : 0.5
  const yAlign = align.includes("YMin") ? 0 : align.includes("YMax") ? 1 : 0.5
  const tx = -minX * scale + (width - vbW * scale) * xAlign
  const ty = -minY * scale + (height - vbH * scale) * yAlign
  return [scale, 0, 0, scale, tx, ty]
}

/** @internal */
export interface DesktopSvgShape {
  readonly _tag: "Path"
  readonly commands: ReadonlyArray<PathCommand>
  readonly fill: string | undefined
  readonly stroke: string | undefined
  readonly lineWidth: number
}

const GEOMETRY_TAGS: Readonly<Record<string, true>> = {
  path: true,
  circle: true,
  ellipse: true,
  rect: true,
  line: true,
  polyline: true,
  polygon: true
}

const visit = (
  node: DesktopSvgNode,
  parent: Inherited,
  matrix: Matrix,
  out: Array<DesktopSvgShape>
): void => {
  const map = presentation(node.attrs)
  if (map.get("display") === "none" || map.get("visibility") === "hidden") return
  const inherited = inherit(parent, node.attrs)
  const local = multiply(matrix, parseTransform(map.get("transform")))
  if (GEOMETRY_TAGS[node.tag] === true) {
    const commands = transformCommands(shapeCommands(node), local)
    if (commands.length > 0) {
      const scale = Math.sqrt(Math.abs(local[0] * local[3] - local[1] * local[2])) || 1
      out.push({
        _tag: "Path",
        commands,
        fill: withOpacity(inherited.fill, inherited.opacity * inherited.fillOpacity),
        stroke: withOpacity(inherited.stroke, inherited.opacity * inherited.strokeOpacity),
        lineWidth: inherited.strokeWidth * scale
      })
    }
    return
  }
  if (node.tag === "svg") {
    const nested = viewBoxMatrix(
      map.get("viewbox"),
      map.get("preserveaspectratio"),
      Number.parseFloat(map.get("width") ?? "") || 0,
      Number.parseFloat(map.get("height") ?? "") || 0
    )
    for (const child of node.children) visit(child, inherited, multiply(local, nested), out)
    return
  }
  for (const child of node.children) visit(child, inherited, local, out)
}

/**
 * Snapshots a host `<svg>` node as a {@link DesktopSvgNode} tree.
 *
 * @internal
 */
export const desktopSvgNodeOf = (node: LinuxNode): DesktopSvgNode => ({
  tag: node.tag,
  attrs: node.attrs,
  children: node.children.filter((child) => child.kind === "element").map(desktopSvgNodeOf)
})

/**
 * Flattens an `<svg>` subtree into canvas `Path` shapes sized to `box`,
 * with `currentColor` resolved to `currentColor`.
 *
 * @internal
 */
export const buildDesktopSvgScene = (
  root: DesktopSvgNode,
  box: { readonly width: number; readonly height: number },
  currentColor: string
): ReadonlyArray<DesktopSvgShape> => {
  const out: Array<DesktopSvgShape> = []
  const rootInherited: Inherited = {
    fill: "#000000",
    stroke: undefined,
    strokeWidth: 1,
    opacity: 1,
    fillOpacity: 1,
    strokeOpacity: 1,
    color: currentColor
  }
  const rootMap = presentation(root.attrs)
  const inherited = inherit(rootInherited, root.attrs)
  const matrix = viewBoxMatrix(
    rootMap.get("viewbox"),
    rootMap.get("preserveaspectratio"),
    box.width,
    box.height
  )
  const local = multiply(matrix, parseTransform(rootMap.get("transform")))
  for (const child of root.children) visit(child, inherited, local, out)
  return out
}
