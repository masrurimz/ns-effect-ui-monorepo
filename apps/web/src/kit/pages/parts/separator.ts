import { Separator } from "@ns-effect-ui/shared/ui/separator";
import type { SeparatorVariant } from "@ns-effect-ui/shared/ui/separator";
import * as Arr from "effect/Array";
import { Minus } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const separatorVariants: readonly SeparatorVariant[] = [
  "default",
  "strong",
  "brand",
  "dashed",
  "label",
];

const variants: KitView = (h) =>
  h.div.class("flex max-w-md flex-col gap-4").children(
    Arr.map(separatorVariants, (variant) =>
      h.div
        .key(`separator-variant-${variant}`)
        .class("flex flex-col gap-2")
        .children(
          h.p.class("m-0 text-sm").children(variant),
          variant === "label"
            ? Separator(h, { variant }).children("or")
            : Separator(h, { variant })
        )
    )
  );

const horizontal: KitView = (h) =>
  h.div
    .class("flex max-w-md flex-col gap-2")
    .children(
      h.p.class("m-0 text-sm").children("Materials"),
      Separator(h, { props: { orientation: "horizontal" } }),
      h.p.class("m-0 text-sm").children("Labour")
    );

const vertical: KitView = (h) =>
  h.div
    .class("flex h-10 items-stretch gap-3")
    .children(
      h.p.class("m-0 self-center text-sm").children("Materials"),
      Separator(h, { props: { orientation: "vertical" } }),
      h.p.class("m-0 self-center text-sm").children("Labour")
    );

const label: KitView = (h) =>
  h.div
    .class("flex max-w-md flex-col gap-3")
    .children(
      Separator(h, { variant: "label" }).children("or"),
      Separator(h, { variant: "label" }).children("continue with")
    );

const cover: KitView = (h) =>
  h.div
    .class("flex w-60 flex-col gap-2")
    .children(
      h.p.class("m-0 text-sm").children("Materials"),
      Separator(h, { variant: "label" }).children("or")
    );

export const separatorPage: PartPage = {
  cover,
  files: ["separator"],
  group: "Display",
  icon: Minus,
  id: "separator",
  level: "parts",
  specimens: [
    { name: "variants", title: "Variants", view: variants },
    { name: "horizontal", title: "Horizontal", view: horizontal },
    { name: "vertical", title: "Vertical", view: vertical },
    { name: "label", title: "With a label", view: label },
  ],
  summary: "A line between parts of a page.",
  title: "Separator",
  usage: [
    {
      good: true,
      text: "A line between two groups.",
      view: (h) =>
        h.div
          .class("flex flex-col gap-2")
          .children(
            h.p.class("m-0 text-sm").children("Materials"),
            Separator(h),
            h.p.class("m-0 text-sm").children("Labour")
          ),
    },
    {
      good: false,
      text: "A divider inside a single group.",
      view: (h) =>
        h.div
          .class("flex flex-col gap-2")
          .children(
            h.p.class("m-0 text-sm").children("Materials"),
            Separator(h),
            h.p.class("m-0 text-sm").children("Toko Bangunan Jaya")
          ),
    },
  ],
};
