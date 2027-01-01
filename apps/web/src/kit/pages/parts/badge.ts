import { Badge, BadgeDot, BadgeRemove } from "@ns-effect-ui/shared/ui/badge";
import type { BadgeSize, BadgeVariant } from "@ns-effect-ui/shared/ui/badge";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Tag } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const badgeVariants: readonly BadgeVariant[] = [
  "default",
  "secondary",
  "outline",
  "brand",
  "brand-solid",
  "destructive",
  "success",
  "warning",
];

const badgeSizes: readonly BadgeSize[] = ["sm", "default", "lg"];

const variants: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-2")
    .children(
      Arr.map(badgeVariants, (variant) =>
        Badge(h, { variant }).children(BadgeDot(h), variant)
      )
    );

const sizes: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-2")
    .children(
      Arr.map(badgeSizes, (size) =>
        Badge(h, { size, variant: "success" }).children(BadgeDot(h), "Paid")
      )
    );

const withDot: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-2")
    .children(
      Badge(h, { variant: "success" }).children(BadgeDot(h), "Approved"),
      Badge(h, { variant: "warning" }).children(BadgeDot(h), "Waiting"),
      Badge(h, { variant: "outline" }).children(BadgeDot(h), "Draft")
    );

const BadgeTagsMessageSchema = UiSchema.TaggedEnum({
  RemovedTag: { tag: Schema.String },
});

const BadgeTagsModelSchema = Schema.Struct({
  tags: Schema.Array(Schema.String),
});

const BadgeTagsComponent = Html.component({
  message: BadgeTagsMessageSchema,
  model: BadgeTagsModelSchema,
  name: "BadgeTags",
  props: Schema.Struct({}),
}).make({
  init: () => ({ tags: ["Materials", "Labour", "Paint"] }),
  update: {
    RemovedTag: ($, { tag }) =>
      $.evolve({ tags: Arr.filter($.model.tags, (value) => value !== tag) }),
  },
  view: (h, model) =>
    h.div
      .class("flex flex-wrap items-center gap-2")
      .children(
        Arr.map(model.tags, (tag) =>
          Badge(h, { variant: "outline" }).children(
            tag,
            BadgeRemove(h, { label: `Remove ${tag}` }).on(
              "click",
              BadgeTagsMessageSchema.RemovedTag({ tag })
            )
          )
        )
      ),
});

const removable: KitView = (h) =>
  BadgeTagsComponent(h, { key: "badge-tags", props: {} });

const cover: KitView = (h) =>
  h.div
    .class("flex items-center gap-2")
    .children(
      Badge(h, { variant: "success" }).children(BadgeDot(h), "Approved"),
      Badge(h, { variant: "warning" }).children(BadgeDot(h), "Waiting")
    );

export const badgePage: PartPage = {
  cover,
  files: ["badge"],
  group: "Display",
  icon: Tag,
  id: "badge",
  level: "parts",
  specimens: [
    { name: "variants", title: "Variants", view: variants },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "withDot", title: "With a dot", view: withDot },
    {
      name: "removable",
      note: "Press the small button to remove a tag.",
      title: "Removable",
      view: removable,
    },
  ],
  summary: "A short label for a state or count.",
  title: "Badge",
  usage: [
    {
      good: true,
      text: "One badge per row, for the state.",
      view: (h) => Badge(h, { variant: "success" }).children("Approved"),
    },
    {
      good: false,
      text: "A badge for every word hides the state.",
      view: (h) =>
        h.div
          .class("flex flex-wrap items-center gap-1")
          .children(
            Badge(h, { variant: "outline" }).children("Materials"),
            Badge(h, { variant: "outline" }).children("Toko Bangunan Jaya"),
            Badge(h, { variant: "outline" }).children("12.500.000"),
            Badge(h, { variant: "outline" }).children("Approved")
          ),
    },
  ],
};
