import { Kbd, KbdGroup } from "@ns-effect-ui/shared/ui/kbd";
import type { KbdSize, KbdVariant } from "@ns-effect-ui/shared/ui/kbd";
import * as Arr from "effect/Array";
import { Keyboard } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const kbdVariants: readonly KbdVariant[] = ["default", "soft"];
const kbdSizes: readonly KbdSize[] = ["sm", "default", "lg"];

const variants: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-2")
    .children(
      Arr.map(kbdVariants, (variant) => Kbd(h, { variant }).children("K"))
    );

const sizes: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-2")
    .children(Arr.map(kbdSizes, (size) => Kbd(h, { size }).children("K")));

const groups: KitView = (h) =>
  h.div
    .class("flex flex-col gap-3")
    .children(
      KbdGroup(h, ["⌘", "K"]),
      KbdGroup(h, ["Ctrl", "K"]),
      KbdGroup(h, ["Esc"]),
      KbdGroup(h, ["⌘", "Shift", "P"]),
      KbdGroup(h, ["Ctrl", "Shift", "F"])
    );

const inText: KitView = (h) =>
  h.p
    .class("m-0 text-sm leading-6")
    .children(
      "Press ",
      Kbd(h).children("⌘"),
      " then ",
      Kbd(h).children("K"),
      " to search. Press ",
      Kbd(h).children("Esc"),
      " to close."
    );

const longText: KitView = (h) =>
  h.p
    .class("m-0 text-sm leading-6")
    .children(
      "Save with ",
      Kbd(h).children("Ctrl"),
      " + ",
      Kbd(h).children("S"),
      ". The full key name fits on one chip, even in a narrow column."
    );

const variantsAndSizes: KitView = (h) =>
  h.div.class("flex flex-col gap-3").children(
    Arr.map(kbdSizes, (size) =>
      h.div
        .key(`kbd-variant-size-${size}`)
        .class("flex flex-wrap items-center gap-2")
        .children(
          Arr.map(kbdVariants, (variant) =>
            Kbd(h, { size, variant }).children("K")
          )
        )
    )
  );

const cover: KitView = (h) =>
  h.div
    .class("flex items-center gap-2")
    .children(KbdGroup(h, ["⌘", "K"]), Kbd(h).children("Esc"));

export const kbdPage: PartPage = {
  cover,
  files: ["kbd"],
  group: "Display",
  icon: Keyboard,
  id: "kbd",
  level: "parts",
  specimens: [
    { name: "variants", title: "Variants", view: variants },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "groups", title: "Key groups", view: groups },
    { name: "inText", title: "In text", view: inText },
    { name: "longText", title: "Long key names", view: longText },
    {
      name: "variantsAndSizes",
      title: "Variants and sizes",
      view: variantsAndSizes,
    },
  ],
  summary: "A keyboard key, drawn as a chip.",
  title: "Kbd",
  usage: [
    {
      good: true,
      text: "Keys in order, with plus between them.",
      view: (h) =>
        h.p
          .class("m-0 text-sm")
          .children(
            "Press ",
            Kbd(h).children("⌘"),
            " + ",
            Kbd(h).children("K")
          ),
    },
    {
      good: false,
      text: "Plain text for a shortcut is easy to miss.",
      view: (h) => h.p.class("m-0 text-sm").children("Press Cmd K to search."),
    },
  ],
};
