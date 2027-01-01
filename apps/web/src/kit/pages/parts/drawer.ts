import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  DrawerBackdrop,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerIndent,
  DrawerIndentBackground,
  DrawerPopup,
  DrawerScrollArea,
  DrawerSnapHandle,
  DrawerSnapStatus,
  DrawerTitle,
  DrawerViewport,
} from "@ns-effect-ui/shared/ui/drawer";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Drawer, DrawerProvider } from "effect/ui/kit";
import { PanelRight } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const DrawerMessageSchema = UiSchema.TaggedEnum({
  DrawerOpened: { id: Schema.String },
  DrawerClosed: { id: Schema.String },
  DrawerSnapped: {
    id: Schema.String,
    snapPoint: Schema.Union([Schema.Finite, Schema.String]),
  },
});

const DrawerModelSchema = Schema.Struct({
  openId: Schema.NullOr(Schema.String),
  snapPoint: Schema.NullOr(Schema.Union([Schema.Finite, Schema.String])),
});

const DrawerPropsSchema = Schema.Struct({
  contained: Schema.optional(Schema.Boolean),
  direction: Schema.Literals(["down", "up", "left", "right"]),
  floating: Schema.optional(Schema.Boolean),
  full: Schema.optional(Schema.Boolean),
  hiddenTitle: Schema.optional(Schema.Boolean),
  id: Schema.String,
  snap: Schema.optional(Schema.Boolean),
  trigger: Schema.optional(Schema.String),
});

const DrawerComponent = Html.component({
  message: DrawerMessageSchema,
  model: DrawerModelSchema,
  name: "DrawerSpecimen",
  props: DrawerPropsSchema,
}).make({
  init: () => ({ openId: null, snapPoint: null }),
  update: {
    DrawerOpened: ($, { id: openedId }) => $.evolve({ openId: openedId }),
    DrawerClosed: ($, { id: closedId }) =>
      $.model.openId === closedId ? $.evolve({ openId: null }) : $.model,
    DrawerSnapped: ($, { id: snappedId, snapPoint }) =>
      $.model.openId === snappedId ? $.evolve({ snapPoint }) : $.model,
  },
  view: (h, model) => {
    const { props } = h;

    return Drawer(h, {
      key: `drawer-${props.id}`,
      onEmit: {
        RequestedClose: () =>
          DrawerMessageSchema.DrawerClosed({ id: props.id }),
        RequestedOpen: () => DrawerMessageSchema.DrawerOpened({ id: props.id }),
        Settled: (): undefined => undefined,
        Snapped: ({ snapPoint }) =>
          DrawerMessageSchema.DrawerSnapped({ id: props.id, snapPoint }),
      },
      props: {
        id: `drawer-${props.id}`,
        open: model.openId === props.id,
        snapPoint: props.snap === true ? model.snapPoint : undefined,
        snapPoints: props.snap === true ? [0.4, 0.8] : undefined,
        swipeDirection: props.direction,
        topLayer: props.contained === true ? false : undefined,
      },
      view: (drawer) => {
        const portal = drawer.portal(h.div);

        if (portal === undefined) {
          return h.div.children(
            Button(h, {
              onPress: DrawerMessageSchema.DrawerOpened({ id: props.id }),
              variant: "secondary",
            }).children(props.trigger ?? `Open ${props.direction} drawer`)
          );
        }

        return h.div.children(
          Button(h, {
            onPress: DrawerMessageSchema.DrawerOpened({ id: props.id }),
            variant: "secondary",
          }).children(props.trigger ?? `Open ${props.direction} drawer`),
          portal.children(
            DrawerBackdrop(h, drawer, { contained: props.contained }),
            DrawerViewport(h, drawer, { contained: props.contained }).children(
              DrawerPopup(h, drawer, {
                size: props.full === true ? "full" : undefined,
                variant: props.floating === true ? "floating" : undefined,
              }).children(
                props.direction === "down" || props.direction === "up"
                  ? DrawerHandle(h)
                  : null,
                props.snap === true
                  ? DrawerSnapHandle(h, drawer).attr(
                      "aria-label",
                      "Change height"
                    )
                  : null,
                props.snap === true ? DrawerSnapStatus(h, drawer) : null,
                DrawerContent(h).children(
                  DrawerHeader(h).children(
                    DrawerTitle(h, drawer, {
                      variant:
                        props.hiddenTitle === true ? "hidden" : undefined,
                    }).children("Materials"),
                    DrawerDescription(h, drawer).children("Toko Bangunan Jaya")
                  ),
                  DrawerScrollArea(h, drawer).children(
                    h.p
                      .class("m-0 text-sm leading-6")
                      .children(
                        "Cement, sand and bricks for Rumah Lestari. Delivered Fri, 1 Jan."
                      )
                  ),
                  DrawerFooter(h).children(
                    Button(h, { variant: "secondary" }).children("Cancel"),
                    Button(h, { variant: "brand-solid" }).children("Save")
                  )
                )
              )
            )
          )
        );
      },
    });
  },
});

const down: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-down",
    props: { direction: "down", id: "down", trigger: "Materials, bottom" },
  });

const up: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-up",
    props: { direction: "up", id: "up", trigger: "Materials, top" },
  });

const left: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-left",
    props: { direction: "left", id: "left", trigger: "Materials, left" },
  });

const right: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-right",
    props: { direction: "right", id: "right", trigger: "Materials, right" },
  });

const floating: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-floating",
    props: {
      direction: "right",
      floating: true,
      id: "floating",
      trigger: "Materials, floating",
    },
  });

const full: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-full",
    props: {
      direction: "down",
      full: true,
      id: "full",
      trigger: "Full screen",
    },
  });

const snapPoints: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-snap",
    props: {
      direction: "down",
      id: "snap",
      snap: true,
      trigger: "Snap heights",
    },
  });

const contained: KitView = (h) =>
  h.div.class("relative h-64 overflow-hidden rounded-lg border").children(
    DrawerComponent(h, {
      key: "drawer-contained",
      props: {
        contained: true,
        direction: "down",
        id: "contained",
        trigger: "Materials, in a box",
      },
    })
  );

const hiddenTitle: KitView = (h) =>
  DrawerComponent(h, {
    key: "drawer-hidden-title",
    props: {
      direction: "right",
      hiddenTitle: true,
      id: "hidden-title",
      trigger: "No title",
    },
  });

const withProvider: KitView = (h) =>
  DrawerProvider(h, {
    props: {},
    view: (provider) =>
      h.div
        .class(
          "relative flex h-64 w-full flex-col overflow-hidden rounded-lg border"
        )
        .children(
          DrawerIndent(h, provider).children(
            h.div.class("flex h-full flex-col gap-3 p-4").children(
              h.p.class("m-0 text-xl font-bold").children("Materials"),
              h.p
                .class("m-0 text-sm")
                .children("Cement, sand and bricks for Rumah Lestari."),
              h.p
                .class("m-0 text-sm")
                .children("Delivered Fri, 1 Jan by Toko Bangunan Jaya."),
              DrawerComponent(h, {
                key: "drawer-provider",
                props: {
                  direction: "right",
                  floating: true,
                  id: "provider",
                  trigger: "Materials, page steps back",
                },
              })
            )
          ),
          DrawerIndentBackground(h, provider, { class: "-z-10" })
        ),
  });

const cover: KitView = (h) =>
  h.div.class("relative h-28 w-60 overflow-hidden rounded-lg border").children(
    Drawer(h, {
      key: "drawer-cover",
      onEmit: {
        RequestedClose: (): undefined => undefined,
        RequestedOpen: (): undefined => undefined,
        Settled: (): undefined => undefined,
        Snapped: (): undefined => undefined,
      },
      props: {
        id: "drawer-cover",
        open: true,
        swipeDirection: "down",
        topLayer: false,
      },
      view: (drawer) =>
        h.div.children(
          drawer
            .portal(h.div)
            ?.children(
              DrawerViewport(h, drawer, { contained: true }).children(
                DrawerPopup(h, drawer).children(
                  DrawerHandle(h),
                  DrawerContent(h).children(
                    DrawerHeader(h).children(
                      DrawerTitle(h, drawer).children("Materials"),
                      DrawerDescription(h, drawer).children(
                        "Toko Bangunan Jaya"
                      )
                    )
                  )
                )
              )
            )
        ),
    })
  );

export const drawerPage: PartPage = {
  cover,
  files: ["drawer"],
  group: "Overlays",
  icon: PanelRight,
  id: "drawer",
  keys: [{ does: "Close the open drawer", key: "Escape" }],
  level: "parts",
  specimens: [
    { name: "down", title: "From the bottom", view: down },
    { name: "up", title: "From the top", view: up },
    { name: "left", title: "From the left", view: left },
    { name: "right", title: "From the right", view: right },
    { name: "floating", title: "Floating", view: floating },
    { name: "full", title: "Full height", view: full },
    {
      name: "snapPoints",
      note: "The grab bar moves the sheet between two heights. Drag it, or press it.",
      title: "Snap points",
      view: snapPoints,
    },
    {
      name: "contained",
      note: "With topLayer false the drawer fills its box, not the screen.",
      title: "Inside a box",
      view: contained,
    },
    {
      name: "hiddenTitle",
      note: "A hidden title still names the drawer for screen readers.",
      title: "Hidden title",
      view: hiddenTitle,
    },
    {
      name: "withProvider",
      note: "The provider steps the page back while a drawer is open.",
      title: "With a provider",
      view: withProvider,
    },
  ],
  summary: "A panel that slides in from an edge.",
  title: "Drawer",
  usage: [
    {
      good: true,
      text: "A panel for one job, with its actions at the bottom.",
      view: (h) =>
        h.div
          .class("flex flex-col gap-2")
          .children(
            h.p.class("m-0 text-sm font-medium").children("Materials"),
            h.p
              .class("m-0 text-sm text-muted-foreground")
              .children("Toko Bangunan Jaya")
          ),
    },
    {
      good: false,
      text: "A whole page squeezed into a sheet.",
      view: (h) =>
        h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("Three jobs, two forms, one sheet."),
    },
  ],
};
