import { LucideIcon } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
} from "@ns-effect-ui/shared/ui/button-group";
import { AlignCenter, AlignLeft, AlignRight, MousePointer, Type } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const joined: KitView = (h) =>
  ButtonGroup(h, { label: "Alignment" }).children(
    Button(h, { variant: "outline" }).children("Left"),
    Button(h, { variant: "outline" }).children("Center"),
    Button(h, { variant: "outline" }).children("Right")
  );

const glass: KitView = (h) =>
  ButtonGroup(h, { label: "Alignment", variant: "glass" }).children(
    Button(h, { variant: "secondary" }).children("Back"),
    Button(h, { variant: "brand-solid" }).children("Save")
  );

const vertical: KitView = (h) =>
  ButtonGroup(h, { label: "Sort order", orientation: "vertical" }).children(
    Button(h, { variant: "outline" }).children("Newest"),
    Button(h, { variant: "outline" }).children("Amount"),
    Button(h, { variant: "outline" }).children("Oldest")
  );

const withSeparator: KitView = (h) =>
  ButtonGroup(h, { label: "Edit" }).children(
    Button(h, { variant: "outline" }).children("Bold"),
    ButtonGroupSeparator(h),
    Button(h, { variant: "outline" }).children("Italic"),
    Button(h, { variant: "outline" }).children("Underline")
  );

const withText: KitView = (h) =>
  ButtonGroup(h, { label: "Invoice total" }).children(
    Button(h, { variant: "outline" }).children("IDR"),
    ButtonGroupText(h).children("12.500.000"),
    Button(h, { variant: "outline" }).children("Change")
  );

const withIcons: KitView = (h) =>
  h.div.class("flex flex-wrap items-center gap-4").children(
    ButtonGroup(h, { label: "Alignment" }).children(
      Button(h, { size: "icon", variant: "outline" })
        .attr("aria-label", "Align left")
        .children(LucideIcon(h, { icon: AlignLeft })),
      Button(h, { size: "icon", variant: "outline" })
        .attr("aria-label", "Align center")
        .children(LucideIcon(h, { icon: AlignCenter })),
      Button(h, { size: "icon", variant: "outline" })
        .attr("aria-label", "Align right")
        .children(LucideIcon(h, { icon: AlignRight }))
    ),
    ButtonGroup(h, { label: "Pointer" }).children(
      Button(h, { size: "icon", variant: "outline" })
        .attr("aria-label", "Select")
        .children(LucideIcon(h, { icon: MousePointer })),
      Button(h, { size: "icon", variant: "outline" })
        .attr("aria-label", "Text")
        .children(LucideIcon(h, { icon: Type }))
    )
  );

const cover: KitView = (h) =>
  ButtonGroup(h, { label: "Alignment" }).children(
    Button(h, { variant: "outline" }).children("Left"),
    Button(h, { variant: "outline" }).children("Center"),
    Button(h, { variant: "outline" }).children("Right")
  );

export const buttonGroupPage: PartPage = {
  cover,
  files: ["button-group"],
  group: "Actions",
  icon: AlignLeft,
  id: "button-group",
  level: "parts",
  specimens: [
    { name: "joined", title: "Joined", view: joined },
    { name: "glass", title: "Glass", view: glass },
    { name: "vertical", title: "Vertical", view: vertical },
    { name: "withSeparator", title: "With separator", view: withSeparator },
    { name: "withText", title: "With text", view: withText },
    { name: "withIcons", title: "With icons", view: withIcons },
  ],
  summary: "Joins related buttons into one control.",
  title: "Button group",
  usage: [
    {
      good: true,
      text: "One group for one choice, like alignment.",
      view: (h) =>
        ButtonGroup(h, { label: "Alignment" }).children(
          Button(h, { variant: "outline" }).children("Left"),
          Button(h, { variant: "outline" }).children("Center"),
          Button(h, { variant: "outline" }).children("Right")
        ),
    },
    {
      good: false,
      text: "A group of unrelated actions hides what each does.",
      view: (h) =>
        ButtonGroup(h, { label: "Actions" }).children(
          Button(h, { variant: "outline" }).children("Delete"),
          Button(h, { variant: "outline" }).children("Save"),
          Button(h, { variant: "outline" }).children("Share")
        ),
    },
  ],
};
