import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";
import { Palette } from "lucide";

import type { StylePage } from "../../kit-page.ts";

const hues = [
  { className: "hue-violet", label: "Violet", swatch: "bg-brand" },
  { className: "hue-blue", label: "Blue", swatch: "bg-brand" },
  { className: "hue-honey", label: "Honey", swatch: "bg-brand" },
  { className: "hue-indigo", label: "Indigo", swatch: "bg-brand" },
  { className: "hue-plum", label: "Plum", swatch: "bg-brand" },
  { className: "hue-slate", label: "Slate", swatch: "bg-brand" },
] as const;

const neutrals = [
  { className: "bg-background", label: "Background" },
  { className: "bg-card", label: "Card" },
  { className: "bg-frame", label: "Frame" },
  { className: "bg-muted", label: "Muted" },
  { className: "bg-track", label: "Track" },
  { className: "bg-secondary", label: "Secondary" },
  { className: "bg-popover", label: "Popover" },
  { className: "bg-accent", label: "Accent" },
] as const;

const texts = [
  {
    background: "bg-background",
    className: "text-foreground",
    label: "Foreground",
  },
  {
    background: "bg-background",
    className: "text-muted-foreground",
    label: "Muted foreground",
  },
  {
    background: "bg-card",
    className: "text-card-foreground",
    label: "Card foreground",
  },
  {
    background: "bg-primary",
    className: "text-primary-foreground",
    label: "Primary foreground",
  },
  {
    background: "bg-brand-soft",
    className: "text-brand-soft-foreground",
    label: "Brand soft foreground",
  },
] as const;

const menus = [
  { className: "bg-nav-1", label: "Nav 1" },
  { className: "bg-nav-2", label: "Nav 2" },
  { className: "bg-nav-3", label: "Nav 3" },
] as const;

const swatch = <Msg>(h: Html.H<Msg>, swatchClass: string, className: string) =>
  h.div
    .class("flex min-w-0 flex-col gap-2")
    .children(
      h.div.class(`h-16 rounded-card border border-border ${swatchClass}`),
      h.p.class("m-0 text-detail text-muted-foreground").children(className)
    );

export const colourPage: StylePage = {
  icon: Palette,
  id: "colour",
  level: "style",
  summary: "Six hues, the neutral roles and the three menu steps.",
  title: "Colour",
  view: (h) =>
    h.div.class("flex flex-col gap-6").children(
      h.div.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-section text-foreground").children("Hues"),
        h.div.class("grid grid-cols-3 gap-4 sm:grid-cols-6").children(
          Arr.map(hues, (hue) =>
            h.div
              .class("flex min-w-0 flex-col gap-2")
              .key(hue.className)
              .children(
                h.div
                  .class(
                    `h-16 rounded-card border border-border ${hue.className} ${hue.swatch}`
                  )
                  .children(
                    h.p
                      .class("m-0 p-2 text-sm text-brand-foreground")
                      .children(hue.label)
                  ),
                h.p
                  .class("m-0 text-detail text-muted-foreground")
                  .children(hue.className)
              )
          )
        )
      ),
      h.div
        .class("flex flex-col gap-3")
        .children(
          h.h3
            .class("m-0 text-section text-foreground")
            .children("Neutral roles"),
          h.div
            .class("grid grid-cols-2 gap-4 sm:grid-cols-4")
            .children(
              Arr.map(neutrals, (neutral) =>
                swatch(h, neutral.className, neutral.className).key(
                  neutral.className
                )
              )
            )
        ),
      h.div.class("flex flex-col gap-3").children(
        h.h3.class("m-0 text-section text-foreground").children("Text roles"),
        h.div.class("grid grid-cols-1 gap-3 sm:grid-cols-2").children(
          Arr.map(texts, (text) =>
            h.div
              .class("flex flex-col gap-1")
              .key(text.className)
              .children(
                h.div
                  .class(
                    `flex h-16 items-center rounded-card border border-border px-4 ${text.background}`
                  )
                  .children(
                    h.p
                      .class(`m-0 text-body ${text.className}`)
                      .children(text.label)
                  ),
                h.p
                  .class("m-0 text-detail text-muted-foreground")
                  .children(text.className)
              )
          )
        )
      ),
      h.div
        .class("flex flex-col gap-3")
        .children(
          h.h3.class("m-0 text-section text-foreground").children("Menu steps"),
          h.div
            .class("grid grid-cols-1 gap-4 sm:grid-cols-3")
            .children(
              Arr.map(menus, (menu) =>
                swatch(h, menu.className, menu.className).key(menu.className)
              )
            )
        )
    ),
};
