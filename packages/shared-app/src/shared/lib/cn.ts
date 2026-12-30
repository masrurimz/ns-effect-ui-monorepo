import { extendTailwindMerge } from "tailwind-merge"

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      duration: [{ duration: ["fast", "slow"] }],
      "font-size": [
        { text: ["title", "bar-title", "section", "row-title", "body", "detail", "caption"] }
      ]
    },
    theme: { radius: ["modal", "sheet", "panel"], shadow: ["float"] }
  }
})

/** Joins class names, drops the falsy ones, and lets a later Tailwind class win over an earlier one. */
export const cn = (...classes: ReadonlyArray<string | false | null | undefined>): string =>
  twMerge(classes.filter(Boolean).join(" "))
