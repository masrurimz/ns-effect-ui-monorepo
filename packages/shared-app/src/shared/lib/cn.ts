import { extendTailwindMerge } from "tailwind-merge"

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      duration: [
        {
          duration: [
            "fast",
            "slow",
            "scrim",
            "press",
            "grow",
            "page",
            "switch",
            "sidebar",
            "sheet",
            "slide",
            "bar",
            "done"
          ]
        }
      ],
      "font-size": [
        {
          text: [
            "title",
            "hero",
            "bar-title",
            "section",
            "row-title",
            "body",
            "detail",
            "caption",
            "nav",
            "nav-on",
            "nav-child",
            "nav-child-on",
            "menu",
            "menu-on",
            "label",
            "eyebrow",
            "name",
            "option-on",
            "option-detail",
            "tab-on",
            "place",
            "up",
            "count",
            "list-title",
            "list-eyebrow",
            "list-status",
            "list-review",
            "list-fact",
            "list-section",
            "sheet-title",
            "option-title",
            "rowlabel"
          ]
        }
      ],
      "grid-cols": [{ "grid-cols": ["label-value"] }]
    },
    theme: {
      animate: ["indeterminate"],
      ease: ["burst", "out-soft", "press", "grow", "sheet", "switch", "slide"],
      radius: [
        "modal",
        "sheet",
        "sheet-top",
        "search",
        "option-row",
        "option-tile",
        "panel",
        "card",
        "dock",
        "action",
        "action-squircle"
      ],
      shadow: ["float"]
    }
  }
})

/** Joins class names, drops the falsy ones, and lets a later Tailwind class win over an earlier one. */
export const cn = (...classes: ReadonlyArray<string | false | null | undefined>): string =>
  twMerge(classes.filter(Boolean).join(" "))
