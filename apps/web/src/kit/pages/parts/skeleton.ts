import { Button } from "@ns-effect-ui/shared/ui/button";
import { Skeleton } from "@ns-effect-ui/shared/ui/skeleton";
import type { SkeletonShape } from "@ns-effect-ui/shared/ui/skeleton";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { LoaderCircle } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const shapeClass = (shape: SkeletonShape): string =>
  Match.value(shape).pipe(
    Match.when("circle", () => "size-10"),
    Match.when("text", () => "w-32"),
    Match.orElse(() => "h-10 w-24")
  );

const skeletonShapes: readonly SkeletonShape[] = ["default", "text", "circle"];

const shapes: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-4")
    .children(
      Arr.map(skeletonShapes, (shape) =>
        Skeleton(h, { class: shapeClass(shape), shape })
      )
    );

const sizes: KitView = (h) =>
  h.div
    .class("flex flex-wrap items-center gap-4")
    .children(
      Skeleton(h, { class: "h-4 w-16" }),
      Skeleton(h, { class: "h-4 w-32" }),
      Skeleton(h, { class: "h-4 w-48" }),
      Skeleton(h, { class: "h-20 w-32 rounded-lg" }),
      Skeleton(h, { class: "size-12", shape: "circle" })
    );

const row: KitView = (h) =>
  h.div
    .class("flex max-w-md items-center gap-3")
    .attr("aria-busy", "true")
    .children(
      Skeleton(h, { class: "size-10", shape: "circle" }),
      h.div
        .class("flex min-w-0 flex-1 flex-col gap-1.5")
        .children(
          Skeleton(h, { class: "h-3 w-40", shape: "text" }),
          Skeleton(h, { class: "h-3 w-24", shape: "text" })
        ),
      Skeleton(h, { class: "h-5 w-16 rounded-full" })
    );

const list: KitView = (h) =>
  h.div
    .class("flex max-w-md flex-col gap-3")
    .attr("aria-busy", "true")
    .children(
      Arr.map([0, 1, 2], (index) =>
        h.div
          .key(`skeleton-list-${index}`)
          .class("flex items-center gap-3")
          .children(
            Skeleton(h, { class: "size-10", shape: "circle" }),
            h.div
              .class("flex min-w-0 flex-1 flex-col gap-1.5")
              .children(
                Skeleton(h, { class: "h-3 w-40", shape: "text" }),
                Skeleton(h, { class: "h-3 w-24", shape: "text" })
              )
          )
      )
    );

const SkeletonRowsMessageSchema = UiSchema.TaggedEnum({
  ToggledRows: {},
});

const SkeletonRowsModelSchema = Schema.Struct({
  shown: Schema.Boolean,
});

const SkeletonRowsComponent = Html.component({
  message: SkeletonRowsMessageSchema,
  model: SkeletonRowsModelSchema,
  name: "SkeletonRows",
  props: Schema.Struct({}),
}).make({
  init: () => ({ shown: true }),
  update: {
    ToggledRows: ($) => $.evolve({ shown: !$.model.shown }),
  },
  view: (h, model) =>
    h.div.class("flex max-w-md flex-col gap-3").children(
      h.div
        .class("flex items-center gap-3")
        .attr("aria-busy", model.shown ? "true" : "false")
        .children(
          Skeleton(h, { class: "size-10", shape: "circle" }),
          h.div
            .class("flex min-w-0 flex-1 flex-col gap-1.5")
            .children(
              Skeleton(h, { class: "h-3 w-40", shape: "text" }),
              Skeleton(h, { class: "h-3 w-24", shape: "text" })
            ),
          Skeleton(h, { class: "h-5 w-16 rounded-full" })
        ),
      Button(h, {
        onPress: SkeletonRowsMessageSchema.ToggledRows(),
        variant: "secondary",
      }).children(model.shown ? "Hide skeleton" : "Show skeleton")
    ),
});

const interactive: KitView = (h) =>
  SkeletonRowsComponent(h, { key: "skeleton-rows", props: {} });

const cover: KitView = (h) =>
  h.div
    .class("flex items-center gap-3")
    .attr("aria-busy", "true")
    .children(
      Skeleton(h, { class: "size-10", shape: "circle" }),
      h.div
        .class("flex flex-col gap-1.5")
        .children(
          Skeleton(h, { class: "h-3 w-32", shape: "text" }),
          Skeleton(h, { class: "h-3 w-20", shape: "text" })
        )
    );

export const skeletonPage: PartPage = {
  cover,
  files: ["skeleton"],
  group: "Display",
  icon: LoaderCircle,
  id: "skeleton",
  level: "parts",
  specimens: [
    { name: "shapes", title: "Shapes", view: shapes },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "row", title: "One row", view: row },
    { name: "list", title: "A list", view: list },
    {
      name: "interactive",
      note: "The toggle hides the skeleton. A real page swaps it for loaded content.",
      title: "Show and hide",
      view: interactive,
    },
  ],
  summary: "A placeholder in the shape of content still loading.",
  title: "Skeleton",
  usage: [
    {
      good: true,
      text: "Mark the region as busy while it loads.",
      view: (h) =>
        h.div
          .class("flex items-center gap-3")
          .attr("aria-busy", "true")
          .children(
            Skeleton(h, { class: "size-10", shape: "circle" }),
            Skeleton(h, { class: "h-3 w-40", shape: "text" })
          ),
    },
    {
      good: false,
      text: "A spinner with no shape for a list.",
      view: (h) =>
        h.p.class("m-0 text-sm text-muted-foreground").children("Loading..."),
    },
  ],
};
