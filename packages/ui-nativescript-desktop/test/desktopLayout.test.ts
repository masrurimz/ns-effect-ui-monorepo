import { type LayoutNode, layoutTree, measureNode } from "@effect/ui-nativescript-desktop/internal/desktopLayout"
import { darkPalette, lightPalette, resolveDesktopStyle } from "@effect/ui-nativescript-desktop/internal/desktopStyles"
import { describe, expect, it } from "vitest"

describe("resolveDesktopStyle", () => {
  it("never lays out or paints <input type=\"hidden\">, whatever its classes", () => {
    const hidden = resolveDesktopStyle(
      "input",
      "w-full border",
      { type: "hidden", name: "haptics", value: "on" },
      lightPalette.foreground,
      false
    )
    expect(hidden).toMatchObject({ display: "none", width: 0, height: 0, borderWidth: 0, backgroundColor: undefined })
    expect(resolveDesktopStyle("input", "", { type: "HIDDEN" }, lightPalette.foreground, true).display).toBe("none")
    expect(resolveDesktopStyle("div", "flex", { hidden: "" }, lightPalette.foreground, false).display).toBe("none")

    const text = resolveDesktopStyle("input", "", { type: "text" }, lightPalette.foreground, false)
    expect(text.display).not.toBe("none")
    expect(text.height).toBe(38)
  })

  it("applies inline style declarations after the classes", () => {
    const style = resolveDesktopStyle(
      "div",
      "p-4 bg-card text-sm",
      {
        style:
          "padding:8px 12px;background-color:#ff000080;color:rgb(0, 128, 255);font-size:1.25rem;font-weight:600;text-decoration:line-through;width:100%;filter:blur(2px)"
      },
      lightPalette.foreground,
      false
    )
    expect(style).toMatchObject({
      padTop: 8,
      padRight: 12,
      padBottom: 8,
      padLeft: 12,
      fontSize: 20,
      fontWeight: "semibold",
      strikethrough: true,
      fullWidth: true
    })
    expect(style.backgroundColor).toEqual({ r: 1, g: 0, b: 0, a: 128 / 255 })
    expect(style.color).toEqual({ r: 0, g: 128 / 255, b: 1, a: 1 })
    expect(resolveDesktopStyle("div", "flex", { style: "display:none" }, lightPalette.foreground, false).display)
      .toBe("none")
  })

  it("ignores unknown classes", () => {
    const style = resolveDesktopStyle("p", "ep-task-title text-muted-foreground", {}, lightPalette.foreground, false)
    expect(style.color).toEqual(lightPalette.mutedForeground)
    expect(style.strikethrough).toBe(false)
  })
})

describe("layoutTree", () => {
  it("lays out a 3-column grid", () => {
    const gridStyle = resolveDesktopStyle("section", "grid grid-cols-3 gap-3", {}, lightPalette.foreground, false)
    const cellStyle = resolveDesktopStyle(
      "div",
      "flex flex-col gap-1 p-3 rounded-xl bg-card border border-border",
      {},
      lightPalette.foreground,
      false
    )
    const cell = (text: string): LayoutNode => ({
      tag: "div",
      isPortal: false,
      style: cellStyle,
      text,
      children: [],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    })
    const root: LayoutNode = {
      tag: "section",
      isPortal: false,
      style: gridStyle,
      text: undefined,
      children: [cell("Tasks"), cell("Done"), cell("Progress")],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    layoutTree(root, 0, 0, 384, 80, (text, style) => ({ width: text.length * 8, height: style.fontSize * 1.4 }))
    // (384 - 2 * 12) / 3 = 120 per column.
    expect(root.children.map((child) => [child.frame.x, child.frame.width])).toEqual([[0, 120], [132, 120], [
      264,
      120
    ]])
  })
})

describe("responsive variants", () => {
  it("applies min-[360px] utilities only at or above 360px", () => {
    const narrow = resolveDesktopStyle("span", "hidden min-[360px]:inline", {}, lightPalette.foreground, false, 320)
    expect(narrow.display).toBe("none")
    const wide = resolveDesktopStyle("span", "hidden min-[360px]:inline", {}, lightPalette.foreground, false, 460)
    expect(wide.display).toBe("flex")
    const atKnee = resolveDesktopStyle("span", "size-5 min-[360px]:hidden", {}, lightPalette.foreground, false, 360)
    expect(atKnee).toMatchObject({ display: "none", width: 20, height: 20 })
    const belowKnee = resolveDesktopStyle("span", "size-5 min-[360px]:hidden", {}, lightPalette.foreground, false, 359)
    expect(belowKnee).toMatchObject({ display: "flex", width: 20, height: 20 })
  })

  it("applies max-md utilities only below 768px", () => {
    const phone = resolveDesktopStyle("button", "max-md:size-11", {}, lightPalette.foreground, false, 460)
    expect(phone).toMatchObject({ width: 44, height: 44 })
    const desktop = resolveDesktopStyle("button", "max-md:size-11", {}, lightPalette.foreground, false, 1024)
    expect(desktop.width).toBeUndefined()
    expect(desktop.height).toBeUndefined()
  })

  it("sets width and height together for size-* and clears both for size-auto", () => {
    const sized = resolveDesktopStyle("svg", "size-5", {}, lightPalette.foreground, false, 460)
    expect(sized).toMatchObject({ width: 20, height: 20 })
    const cleared = resolveDesktopStyle("svg", "size-5 size-auto", {}, lightPalette.foreground, false, 460)
    expect(cleared.width).toBeUndefined()
    expect(cleared.height).toBeUndefined()
  })
})

describe("hidden and sr-only", () => {
  it("keeps sr-only out of layout while marking it for assistive technology", () => {
    const srOnly = resolveDesktopStyle("table", "sr-only", {}, lightPalette.foreground, false, 460)
    expect(srOnly.display).toBe("none")
    expect(srOnly.srOnly).toBe(true)
    expect(srOnly).toMatchObject({ width: 0, height: 0 })
    const hidden = resolveDesktopStyle("div", "hidden", {}, lightPalette.foreground, false, 460)
    expect(hidden.display).toBe("none")
    expect(hidden.srOnly).not.toBe(true)
    const visible = resolveDesktopStyle("div", "flex", {}, lightPalette.foreground, false, 460)
    expect(visible.srOnly).not.toBe(true)
  })

  it("measures an sr-only subtree at zero size", () => {
    const style = resolveDesktopStyle("div", "sr-only", {}, lightPalette.foreground, false, 460)
    const node: LayoutNode = {
      tag: "div",
      isPortal: false,
      style,
      text: "Chart data",
      children: [],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    expect(measureNode(node, 400, (text) => ({ width: text.length * 8, height: 14 }))).toEqual({ width: 0, height: 0 })
  })

  it("never takes layout space, even when a later display class follows sr-only", () => {
    const style = resolveDesktopStyle("div", "sr-only flex", {}, lightPalette.foreground, false, 460)
    const node: LayoutNode = {
      tag: "div",
      isPortal: false,
      style,
      text: "Chart data",
      children: [],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    expect(measureNode(node, 400, (text) => ({ width: text.length * 8, height: 14 }))).toEqual({ width: 0, height: 0 })
  })
})

describe("data variants and color tokens", () => {
  const circleClass =
    "flex items-center justify-center w-6 h-6 rounded-full border-2 text-xs font-bold border-input bg-transparent data-[done=true]:border-primary data-[done=true]:bg-primary data-[done=true]:text-primary-foreground"

  it("paints the filled circle only when data-done is true", () => {
    const done = resolveDesktopStyle("span", circleClass, { "data-done": "true" }, lightPalette.foreground, false, 460)
    expect(done.backgroundColor).toEqual(lightPalette.primary)
    expect(done.borderColor).toEqual(lightPalette.primary)
    expect(done.color).toEqual(lightPalette.primaryForeground)
    expect(done).toMatchObject({ width: 24, height: 24, borderWidth: 2, borderRadius: 999 })
    const open = resolveDesktopStyle("span", circleClass, { "data-done": "false" }, lightPalette.foreground, false, 460)
    expect(open.backgroundColor).toEqual({ r: 0, g: 0, b: 0, a: 0 })
    expect(open.borderColor).toEqual(lightPalette.input)
    expect(open.color).toEqual(lightPalette.foreground)
  })

  it("resolves the hero banner, pill and subtitle from the palette", () => {
    const banner = resolveDesktopStyle(
      "section",
      "ep-hero-banner flex flex-col gap-3 p-5 rounded-2xl",
      {},
      lightPalette.foreground,
      false,
      460
    )
    expect(banner.backgroundColor).toEqual(lightPalette.primary)
    expect(banner.color).toEqual(lightPalette.primaryForeground)
    expect(banner).toMatchObject({ borderWidth: 1, borderRadius: 16 })
    expect(banner.borderColor).toEqual(lightPalette.border)
    const pill = resolveDesktopStyle("span", "ep-hero-pill px-3 py-1 rounded-full", {}, lightPalette.primaryForeground, false, 460)
    expect(pill.backgroundColor).toEqual({ ...lightPalette.primaryForeground, a: 0.12 })
    const subtitle = resolveDesktopStyle("p", "ep-hero-subtitle text-sm", {}, lightPalette.primaryForeground, false, 460)
    expect(subtitle.color).toEqual({ ...lightPalette.primaryForeground, a: 0.65 })
  })

  it("resolves rounded-sm", () => {
    const dot = resolveDesktopStyle("span", "h-2.5 w-2.5 rounded-sm", {}, lightPalette.foreground, false, 460)
    expect(dot).toMatchObject({ width: 10, height: 10, borderRadius: 2 })
  })
})

describe("flex-wrap lines", () => {
  const leaf = (className: string, text: string): LayoutNode => ({
    tag: "div",
    isPortal: false,
    style: resolveDesktopStyle("div", className, {}, lightPalette.foreground, false, 460),
    text,
    children: [],
    frame: { x: 0, y: 0, width: 0, height: 0 }
  })
  const measurer = (text: string) => ({ width: text.length * 10, height: 14 })

  it("puts a basis-full item on its own line and wraps the rest below it", () => {
    const root = leaf("flex flex-row flex-wrap gap-2", "")
    root.text = undefined
    root.children = [leaf("basis-full", "wide"), leaf("", "two"), leaf("", "six")]
    layoutTree(root, 0, 0, 200, 100, measurer)
    const [wide, two, six] = root.children
    expect(wide!.frame).toMatchObject({ x: 0, y: 0, width: 200 })
    expect(two!.frame.y).toBeGreaterThan(0)
    expect(two!.frame.x).toBe(0)
    expect(six!.frame.y).toBe(two!.frame.y)
    expect(six!.frame.x).toBeGreaterThan(0)
  })

  it("keeps items on one line without flex-wrap", () => {
    const root = leaf("flex flex-row gap-2", "")
    root.text = undefined
    root.children = [leaf("basis-full", "wide"), leaf("", "two")]
    layoutTree(root, 0, 0, 200, 100, measurer)
    expect(root.children[1]!.frame.y).toBe(root.children[0]!.frame.y)
  })
})

describe("shrink-to-fit columns", () => {
  const measurer = (text: string) => ({ width: text.length * 8, height: 14 })
  const textLeaf = (text: string): LayoutNode => ({
    tag: "span",
    isPortal: false,
    style: resolveDesktopStyle("span", "", {}, lightPalette.foreground, false, 460),
    text,
    children: [],
    frame: { x: 0, y: 0, width: 0, height: 0 }
  })

  it("measures a plain column container at its content width", () => {
    const column: LayoutNode = {
      tag: "div",
      isPortal: false,
      style: resolveDesktopStyle("div", "flex flex-col", {}, lightPalette.foreground, false, 460),
      text: undefined,
      children: [textLeaf("hello")],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    expect(measureNode(column, 400, measurer).width).toBe(40)
  })

  it("measures a w-full column container at the available width", () => {
    const column: LayoutNode = {
      tag: "div",
      isPortal: false,
      style: resolveDesktopStyle("div", "flex flex-col w-full", {}, lightPalette.foreground, false, 460),
      text: undefined,
      children: [textLeaf("hello")],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    expect(measureNode(column, 400, measurer).width).toBe(400)
  })

  it("still stretches children of a stretched column to the inner width", () => {
    const root: LayoutNode = {
      tag: "div",
      isPortal: false,
      style: resolveDesktopStyle("div", "flex flex-col w-full", {}, lightPalette.foreground, false, 460),
      text: undefined,
      children: [textLeaf("hello")],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    }
    layoutTree(root, 0, 0, 400, 100, measurer)
    expect(root.children[0]!.frame.width).toBe(400)
  })
})

describe("arbitrary values, margins and text flags", () => {
  it("resolves bracket lengths for size, padding and radius", () => {
    const track = resolveDesktopStyle(
      "span",
      "flex h-6 w-[42px] items-center rounded-full bg-input p-[3px]",
      {},
      lightPalette.foreground,
      false,
      460
    )
    expect(track).toMatchObject({ width: 42, height: 24, padTop: 3, padRight: 3, padBottom: 3, padLeft: 3 })
    const row = resolveDesktopStyle("div", "px-[14px] mx-1.5 rounded-[8px]", {}, lightPalette.foreground, false, 460)
    expect(row).toMatchObject({ padLeft: 14, padRight: 14, marginLeft: 6, marginRight: 6, borderRadius: 8 })
  })

  it("resolves negative margins and inline margin-left", () => {
    const del = resolveDesktopStyle("button", "flex -mr-3.5", {}, lightPalette.foreground, false, 460)
    expect(del.marginRight).toBe(-14)
    const shifted = resolveDesktopStyle(
      "div",
      "flex",
      { style: "margin-left: -14px" },
      lightPalette.foreground,
      false,
      460
    )
    expect(shifted.marginLeft).toBe(-14)
  })

  it("resolves brand tokens and dark variants from the palette", () => {
    const brand = resolveDesktopStyle("span", "bg-brand text-brand-foreground", {}, lightPalette.foreground, false, 460)
    expect(brand.backgroundColor).toEqual(lightPalette.primary)
    expect(brand.color).toEqual(lightPalette.primaryForeground)
    const thumb = resolveDesktopStyle("span", "bg-background dark:bg-foreground", {}, lightPalette.foreground, true, 460)
    expect(thumb.backgroundColor).toEqual(darkPalette.foreground)
    const thumbLight = resolveDesktopStyle("span", "bg-background dark:bg-foreground", {}, lightPalette.foreground, false, 460)
    expect(thumbLight.backgroundColor).toEqual(lightPalette.background)
  })

  it("marks truncate and break-words text", () => {
    const truncated = resolveDesktopStyle("span", "min-w-0 flex-1 truncate", {}, lightPalette.foreground, false, 460)
    expect(truncated.truncate).toBe(true)
    const wrapped = resolveDesktopStyle("p", "text-sm break-words", {}, lightPalette.foreground, false, 460)
    expect(wrapped.breakWords).toBe(true)
  })

  it("resolves data-checked translate for the switch thumb", () => {
    const cls = "size-4.5 data-[checked]:translate-x-4.5"
    const on = resolveDesktopStyle("span", cls, { "data-checked": "" }, lightPalette.foreground, false, 460)
    expect(on).toMatchObject({ width: 18, height: 18, translateX: 18 })
    const off = resolveDesktopStyle("span", cls, {}, lightPalette.foreground, false, 460)
    expect(off.translateX).toBeUndefined()
  })

  it("offsets a row child by its margins and a translated child by its translate", () => {
    const child = (className: string, text: string): LayoutNode => ({
      tag: "div",
      isPortal: false,
      style: resolveDesktopStyle("div", className, {}, lightPalette.foreground, false, 460),
      text,
      children: [],
      frame: { x: 0, y: 0, width: 0, height: 0 }
    })
    const root = child("flex flex-row", "")
    root.text = undefined
    root.children = [child("w-6 h-6 ml-5", ""), child("w-6 h-6 translate-x-4.5", "")]
    layoutTree(root, 0, 0, 200, 100, (text) => ({ width: text.length * 8, height: 14 }))
    expect(root.children[0]!.frame.x).toBe(20)
    expect(root.children[1]!.frame.x).toBe(44 + 18)
  })
})
