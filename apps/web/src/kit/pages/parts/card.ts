import { LucideIcon } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
} from "@ns-effect-ui/shared/ui/card";
import type { CardSize, CardVariant } from "@ns-effect-ui/shared/ui/card";
import * as Arr from "effect/Array";
import { Ellipsis, RectangleHorizontal } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const cardVariants: readonly CardVariant[] = ["default", "outline", "muted"];

const cardSizes: readonly CardSize[] = ["default", "sm", "list"];

const variants: KitView = (h) =>
  h.div
    .class("grid gap-3 sm:grid-cols-3")
    .children(
      Arr.map(cardVariants, (variant) =>
        Card(h, { variant }).children(
          CardHeader(h).children(
            CardTitle(h).children("Materials"),
            CardDescription(h).children("Toko Bangunan Jaya")
          ),
          CardContent(h).children(
            h.p.class("m-0 text-sm tabular-nums").children("Rp 12.500.000")
          )
        )
      )
    );

const sizes: KitView = (h) =>
  h.div
    .class("flex flex-col gap-3")
    .children(
      Arr.map(cardSizes, (size) =>
        Card(h, { size }).children(
          CardHeader(h).children(
            CardTitle(h).children("Labour"),
            CardDescription(h).children("Pak Asep")
          ),
          CardContent(h).children(
            h.p.class("m-0 text-sm").children("Due Fri, 1 Jan")
          )
        )
      )
    );

const withAction: KitView = (h) =>
  Card(h).children(
    CardHeader(h).children(
      CardTitle(h).children("Materials"),
      CardDescription(h).children("Issued today"),
      CardAction(h).children(
        Button(h, { size: "icon-sm", variant: "ghost" })
          .attr("aria-label", "More actions")
          .children(LucideIcon(h, { icon: Ellipsis }))
      )
    ),
    CardContent(h).children(
      h.p.class("m-0 text-sm tabular-nums").children("Rp 12.500.000")
    ),
    CardFooter(h, { border: true }).children(
      Button(h, { variant: "secondary" }).children("Reject"),
      Button(h, { variant: "brand-solid" }).children("Approve")
    )
  );

const withMedia: KitView = (h) =>
  Card(h, { class: "pt-0" }).children(
    CardMedia(h).children(
      h.img
        .class("aspect-[16/8] w-full object-cover")
        .attr("alt", "The living room at Rumah Lestari, painted")
        .attr(
          "src",
          "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='320'%3E%3Crect width='640' height='320' fill='%23e8e2f2'/%3E%3Ctext x='320' y='170' font-size='28' font-family='sans-serif' fill='%237c6bd9' text-anchor='middle'%3ELiving room%3C/text%3E%3C/svg%3E"
        )
    ),
    CardHeader(h).children(
      CardTitle(h).children("Living room"),
      CardDescription(h).children("Painted, 1 Jan")
    ),
    CardContent(h).children(
      h.p.class("m-0 text-sm").children("Two coats, walls and ceiling.")
    )
  );

const footerWithoutBorder: KitView = (h) =>
  Card(h).children(
    CardHeader(h).children(
      CardTitle(h).children("Labour"),
      CardDescription(h).children("Pak Asep")
    ),
    CardContent(h).children(
      h.p.class("m-0 text-sm tabular-nums").children("Rp 4.500.000")
    ),
    CardFooter(h).children(Button(h, { variant: "secondary" }).children("View"))
  );

const cover: KitView = (h) =>
  Card(h, { size: "sm" }).children(
    CardHeader(h).children(
      CardTitle(h).children("Materials"),
      CardDescription(h).children("Toko Bangunan Jaya")
    ),
    CardContent(h).children(
      h.p.class("m-0 text-sm tabular-nums").children("Rp 12.500.000")
    )
  );

export const cardPage: PartPage = {
  cover,
  files: ["card"],
  group: "Display",
  icon: RectangleHorizontal,
  id: "card",
  level: "parts",
  specimens: [
    { name: "variants", title: "Variants", view: variants },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "withAction", title: "Header action and footer", view: withAction },
    { name: "withMedia", title: "With an image", view: withMedia },
    {
      name: "footerWithoutBorder",
      title: "Footer without a line",
      view: footerWithoutBorder,
    },
  ],
  summary: "A boxed group of related content.",
  title: "Card",
  usage: [
    {
      good: true,
      text: "One title, one job per card.",
      view: (h) =>
        Card(h, { size: "sm" }).children(
          CardHeader(h).children(
            CardTitle(h).children("Materials"),
            CardDescription(h).children("Toko Bangunan Jaya")
          )
        ),
    },
    {
      good: false,
      text: "A card inside a card hides the edge.",
      view: (h) =>
        Card(h).children(
          CardContent(h).children(
            Card(h).children(
              CardContent(h).children(
                h.p.class("m-0 text-sm").children("Nested")
              )
            )
          )
        ),
    },
  ],
};
