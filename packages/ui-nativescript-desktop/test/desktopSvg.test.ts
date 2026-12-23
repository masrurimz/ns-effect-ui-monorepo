import { buildDesktopSvgScene, type DesktopSvgNode } from "@effect/ui-nativescript-desktop/internal/desktopSvg"
import { describe, expect, it } from "vitest"

const icon = (children: ReadonlyArray<DesktopSvgNode>): DesktopSvgNode => ({
  tag: "svg",
  attrs: {
    fill: "none",
    stroke: "currentColor",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "stroke-width": "2",
    viewBox: "0 0 24 24"
  },
  children
})

describe("buildDesktopSvgScene", () => {
  it("strokes a lucide X path in currentColor, scaled from the viewBox", () => {
    const shapes = buildDesktopSvgScene(
      icon([
        { tag: "path", attrs: { d: "M18 6 6 18" }, children: [] },
        { tag: "path", attrs: { d: "m6 6 12 12" }, children: [] }
      ]),
      { width: 48, height: 48 },
      "rgb(32, 32, 32)"
    )
    expect(shapes).toHaveLength(2)
    expect(shapes[0]).toMatchObject({ _tag: "Path", fill: undefined, stroke: "rgb(32, 32, 32)", lineWidth: 4 })
    expect(shapes[0]!.commands[0]).toEqual({ _tag: "MoveTo", x: 36, y: 12 })
    expect(shapes[0]!.commands[1]).toEqual({ _tag: "LineTo", x: 12, y: 36 })
    expect(shapes[1]!.commands[0]).toEqual({ _tag: "MoveTo", x: 12, y: 12 })
  })

  it("centers a wide viewBox with meet scaling to a square box", () => {
    const shapes = buildDesktopSvgScene(
      icon([{ tag: "path", attrs: { d: "M0 0L24 24" }, children: [] }]),
      { width: 48, height: 24 },
      "#000000"
    )
    expect(shapes[0]!.commands[0]).toEqual({ _tag: "MoveTo", x: 12, y: 0 })
    expect(shapes[0]!.commands[1]).toEqual({ _tag: "LineTo", x: 36, y: 24 })
  })

  it("turns a circle into bezier commands and fills a rect with its own fill", () => {
    const shapes = buildDesktopSvgScene(
      {
        tag: "svg",
        attrs: { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2" },
        children: [
          { tag: "circle", attrs: { cx: "11", cy: "11", r: "8" }, children: [] },
          { tag: "rect", attrs: { x: "2", y: "2", width: "4", height: "4", fill: "#ff0000", stroke: "none" }, children: [] }
        ]
      },
      { width: 24, height: 24 },
      "#202020"
    )
    expect(shapes).toHaveLength(2)
    expect(shapes[0]!.commands.some((command) => command._tag === "BezierTo")).toBe(true)
    expect(shapes[0]!.commands.at(-1)).toEqual({ _tag: "Close" })
    expect(shapes[1]).toMatchObject({ fill: "#ff0000", stroke: undefined })
  })

  it("converts an arc path segment to cubics", () => {
    const shapes = buildDesktopSvgScene(
      icon([{ tag: "path", attrs: { d: "M12 12a6 6 0 1 0 6 6" }, children: [] }]),
      { width: 24, height: 24 },
      "#000000"
    )
    expect(shapes[0]!.commands.some((command) => command._tag === "BezierTo")).toBe(true)
    const last = shapes[0]!.commands.at(-1)!
    expect(last._tag).toBe("BezierTo")
    if (last._tag === "BezierTo") {
      expect(last.x).toBeCloseTo(18)
      expect(last.y).toBeCloseTo(18)
    }
  })
})
