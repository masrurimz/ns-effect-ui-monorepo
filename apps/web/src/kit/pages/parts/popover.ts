import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  PopoverArrow,
  PopoverDescription,
  PopoverFooter,
  PopoverPositioner,
  PopoverPopup,
  PopoverTitle,
  PopoverViewport,
} from "@ns-effect-ui/shared/ui/popover";
import type { PopoverSize } from "@ns-effect-ui/shared/ui/popover";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover } from "effect/ui/kit";
import { SquareSplitHorizontal } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const popoverTriggerLabels: Readonly<Record<PopoverSize, string>> = {
  auto: "Auto",
  calendar: "Calendar",
  date: "Date",
  "date-narrow": "Date, narrow",
  default: "Default",
  panel: "Panel",
  "panel-frame": "Panel frame",
  sm: "Small",
};

const popoverSideTriggerLabels: Readonly<
  Record<"bottom" | "left" | "right" | "top", string>
> = {
  bottom: "Materials, below",
  left: "Materials, left",
  right: "Materials, right",
  top: "Materials, above",
};

const popoverSizes: readonly PopoverSize[] = [
  "sm",
  "default",
  "auto",
  "calendar",
  "date",
  "date-narrow",
  "panel",
  "panel-frame",
];

const PopoverMessageSchema = UiSchema.TaggedEnum({
  PopoverOpened: { id: Schema.String },
  PopoverClosed: { id: Schema.String },
});

const PopoverModelSchema = Schema.Struct({
  openId: Schema.NullOr(Schema.String),
});

const PopoverPropsSchema = Schema.Struct({
  align: Schema.optional(Schema.Literals(["start", "center", "end"])),
  arrow: Schema.optional(Schema.Boolean),
  id: Schema.String,
  side: Schema.optional(
    Schema.Literals([
      "top",
      "bottom",
      "left",
      "right",
      "inline-start",
      "inline-end",
    ])
  ),
  size: Schema.Literals([
    "sm",
    "default",
    "auto",
    "calendar",
    "date",
    "date-narrow",
    "panel",
    "panel-frame",
  ]),
  viewport: Schema.optional(Schema.Boolean),
  trigger: Schema.optional(Schema.String),
});

const PopoverComponent = Html.component({
  message: PopoverMessageSchema,
  model: PopoverModelSchema,
  name: "PopoverSpecimen",
  props: PopoverPropsSchema,
}).make({
  init: () => ({ openId: null }),
  update: {
    PopoverOpened: ($, { id: openedId }) => $.evolve({ openId: openedId }),
    PopoverClosed: ($, { id: closedId }) =>
      $.model.openId === closedId ? $.evolve({ openId: null }) : $.model,
  },
  view: (h, model) => {
    const { props } = h;

    return Popover(h, {
      key: `popover-${props.id}`,
      onEmit: {
        RequestedClose: () =>
          PopoverMessageSchema.PopoverClosed({ id: props.id }),
        RequestedOpen: () =>
          PopoverMessageSchema.PopoverOpened({ id: props.id }),
        Settled: (): undefined => undefined,
      },
      props: {
        align: props.align ?? "start",
        id: `popover-${props.id}`,
        open: model.openId === props.id,
        side: props.side ?? "bottom",
        sideOffset: props.arrow === true ? 12 : 8,
      },
      view: (popover) =>
        h.div.children(
          popover
            .trigger({
              element: Button(h, { variant: "secondary" }).id(
                `popover-${props.id}-trigger`
              ),
            })
            .children(props.trigger ?? popoverTriggerLabels[props.size]),
          popover
            .portal(h.div)
            ?.children(
              PopoverPositioner(h, popover).children(
                PopoverPopup(h, popover, { size: props.size }).children(
                  props.arrow === true ? PopoverArrow(h, popover) : null,
                  props.viewport === true
                    ? PopoverViewport(h, popover).children(
                        PopoverTitle(h, popover).children("Materials"),
                        PopoverDescription(h, popover).children(
                          "Toko Bangunan Jaya"
                        )
                      )
                    : h.div
                        .class("flex flex-col gap-2")
                        .children(
                          PopoverTitle(h, popover).children("Materials"),
                          PopoverDescription(h, popover).children(
                            "Toko Bangunan Jaya, issued today."
                          ),
                          PopoverFooter(h).children(
                            Button(h, { variant: "secondary" }).children("View")
                          )
                        )
                )
              )
            )
        ),
    });
  },
});

const sizes: KitView = (h) =>
  h.div.class("flex flex-wrap gap-2").children(
    Arr.map(popoverSizes, (size) =>
      PopoverComponent(h, {
        key: `popover-size-${size}`,
        props: { id: `size-${size}`, size },
      })
    )
  );

const sides: KitView = (h) => {
  const placements: readonly {
    readonly side: "top" | "bottom" | "left" | "right";
    readonly align: "start" | "center" | "end";
  }[] = [
    { align: "start", side: "bottom" },
    { align: "start", side: "top" },
    { align: "start", side: "left" },
    { align: "start", side: "right" },
  ];

  return h.div.class("flex flex-wrap gap-2").children(
    Arr.map(placements, ({ align, side }) =>
      PopoverComponent(h, {
        key: `popover-side-${side}`,
        props: {
          align,
          id: `side-${side}`,
          side,
          size: "default",
          trigger: popoverSideTriggerLabels[side],
        },
      })
    )
  );
};

const withArrow: KitView = (h) =>
  PopoverComponent(h, {
    key: "popover-arrow",
    props: {
      arrow: true,
      id: "arrow",
      size: "default",
      trigger: "With an arrow",
    },
  });

const withViewport: KitView = (h) =>
  PopoverComponent(h, {
    key: "popover-viewport",
    props: {
      id: "viewport",
      size: "default",
      trigger: "With a viewport",
      viewport: true,
    },
  });

const cover: KitView = (h) =>
  Popover(h, {
    key: "popover-cover",
    onEmit: {
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: { id: "popover-cover", open: true, side: "bottom", sideOffset: 8 },
    view: (popover) =>
      h.div.class("flex flex-col items-start gap-2").children(
        popover
          .trigger({
            element: Button(h, { variant: "secondary" }).id(
              "popover-cover-trigger"
            ),
          })
          .children("Details"),
        popover
          .portal(h.div)
          ?.children(
            PopoverPositioner(h, popover).children(
              PopoverPopup(h, popover, { size: "default" }).children(
                h.div
                  .class("flex flex-col gap-2")
                  .children(
                    PopoverTitle(h, popover).children("Materials"),
                    PopoverDescription(h, popover).children(
                      "Toko Bangunan Jaya, issued today."
                    )
                  )
              )
            )
          )
      ),
  });

export const popoverPage: PartPage = {
  cover,
  coverFramed: true,
  files: ["popover"],
  group: "Overlays",
  icon: SquareSplitHorizontal,
  id: "popover",
  keys: [{ does: "Close the open popover", key: "Escape" }],
  level: "parts",
  specimens: [
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "sides", title: "Sides", view: sides },
    {
      name: "withArrow",
      note: "The arrow points at the trigger. Give it room with sideOffset 12.",
      title: "With an arrow",
      view: withArrow,
    },
    {
      name: "withViewport",
      note: "The viewport holds content that changes with the trigger.",
      title: "With a viewport",
      view: withViewport,
    },
  ],
  summary: "A small box next to a trigger.",
  title: "Popover",
  usage: [
    {
      good: true,
      text: "A popover for one extra action or detail.",
      view: (h) => Button(h, { variant: "secondary" }).children("Details"),
    },
    {
      good: false,
      text: "A whole form in a popover.",
      view: (h) =>
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("Fields, a date and a save button, all in a small box."),
    },
  ],
};
