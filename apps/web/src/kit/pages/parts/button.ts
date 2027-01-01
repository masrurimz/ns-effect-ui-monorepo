import { LucideIcon } from "@ns-effect-ui/shared/kit";
import type { ButtonSize, ButtonVariant } from "@ns-effect-ui/shared/ui/button";
import { Button, ButtonLink } from "@ns-effect-ui/shared/ui/button";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Str from "effect/String";
import { ArrowRight, Check, Plus, Trash2 } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const pressedClass = (variant: ButtonVariant): string =>
  Match.value(variant).pipe(
    Match.when("field", () => "active:scale-100"),
    Match.when("bare", () => "active:scale-100"),
    Match.when("option", () => "active:scale-100"),
    Match.when("option-sheet", () => "active:scale-100"),
    Match.when("option-destructive", () => "active:scale-100"),
    Match.orElse(() => "scale-(--press-scale)")
  );

const buttonVariants: readonly ButtonVariant[] = [
  "default",
  "secondary",
  "track",
  "outline",
  "ghost",
  "brand-text",
  "brand",
  "brand-solid",
  "brand-ghost",
  "brand-active",
  "destructive",
  "sheet-cancel",
  "sheet-confirm",
  "link",
  "surface",
  "field",
  "field-soft",
  "muted",
  "bare",
  "option",
  "option-sheet",
  "option-destructive",
];

const buttonSizes: readonly ButtonSize[] = [
  "default",
  "sm",
  "lg",
  "icon",
  "icon-sm",
  "touch",
  "touch-lg",
  "touch-icon",
  "touch-field",
  "touch-option",
  "touch-inline",
  "touch-link",
  "add-row",
  "sheet-action",
  "phone-action",
  "phone-group",
  "bar",
  "decision",
  "month",
  "decision-sm",
  "filter-trigger",
  "menu-row",
  "header",
  "header-toggle",
  "search-row",
  "search-row-sheet",
  "row",
  "bare-tile",
  "tree-toggle",
  "tree-toggle-touch",
  "sheet-option",
  "touch-row",
  "touch-row-child",
  "panel-back",
  "row-trigger",
  "list-row",
  "date-trigger",
  "date-trigger-hero",
  "pill",
  "pill-sm",
];

const iconSizes: readonly ButtonSize[] = [
  "icon",
  "icon-sm",
  "touch-icon",
  "tree-toggle",
  "tree-toggle-touch",
];

const stateColumns: readonly string[] = [
  "Default",
  "Hover",
  "Focus",
  "Pressed",
  "Loading",
  "Disabled",
];

const hoverBackground = (variant: ButtonVariant): string =>
  Match.value(variant).pipe(
    Match.when("default", () => "bg-primary/85"),
    Match.when("secondary", () => "bg-accent"),
    Match.when("track", () => "bg-accent"),
    Match.when("outline", () => "bg-accent"),
    Match.when("ghost", () => "bg-accent"),
    Match.when("brand-text", () => "bg-accent"),
    Match.when("brand", () => "bg-brand-soft/85"),
    Match.when("brand-solid", () => "bg-brand/85"),
    Match.when("brand-ghost", () => "bg-accent"),
    Match.when("brand-active", () => "bg-brand-soft/85"),
    Match.when("destructive", () => "bg-destructive/85"),
    Match.when("sheet-cancel", () => "bg-accent"),
    Match.when("sheet-confirm", () => "bg-destructive/85"),
    Match.when("link", () => ""),
    Match.when("bare", () => ""),
    Match.when("surface", () => "bg-accent"),
    Match.when("field", () => "bg-card"),
    Match.when("muted", () => "bg-accent"),
    Match.orElse(() => "bg-accent")
  );

const focusRingClass = "outline-2 outline-ring outline-offset-2";

const everyState: KitView = (h) =>
  h.div.class("min-w-0 overflow-x-auto").children(
    h.div.class("flex min-w-0 flex-col gap-2").children(
      h.div
        .class(
          "grid min-w-[42rem] grid-cols-[minmax(6.5rem,auto)_repeat(6,minmax(0,1fr))] items-center gap-2"
        )
        .children(
          h.span.children(""),
          ...Arr.map(stateColumns, (column) =>
            h.span
              .key(column)
              .class("text-center text-xs font-medium text-muted-foreground")
              .children(column)
          )
        ),
      ...Arr.map(buttonVariants, (variant) =>
        h.div
          .key(variant)
          .class(
            "grid min-w-[42rem] grid-cols-[minmax(6.5rem,auto)_repeat(6,minmax(0,1fr))] items-center gap-2"
          )
          .children(
            h.span
              .class("min-w-0 truncate text-xs text-muted-foreground")
              .children(variant),
            h.div.class("flex min-w-0 justify-center").children(
              Button(h, {
                class: Str.startsWith(variant, "option") ? "w-auto" : undefined,
                variant,
              }).children("Save")
            ),
            h.div.class("flex min-w-0 justify-center").children(
              Button(h, {
                class:
                  (Str.startsWith(variant, "option") ? "w-auto " : "") +
                  hoverBackground(variant),
                variant,
              }).children("Save")
            ),
            h.div.class("flex min-w-0 justify-center").children(
              Button(h, {
                class:
                  (Str.startsWith(variant, "option") ? "w-auto " : "") +
                  focusRingClass,
                variant,
              }).children("Save")
            ),
            h.div.class("flex min-w-0 justify-center").children(
              Button(h, {
                class:
                  (Str.startsWith(variant, "option") ? "w-auto " : "") +
                  pressedClass(variant),
                variant,
              })
                .attr(
                  Str.startsWith(variant, "option")
                    ? "aria-current"
                    : "aria-pressed",
                  "true"
                )
                .children("Save")
            ),
            h.div.class("flex min-w-0 justify-center").children(
              Button(h, {
                class: Str.startsWith(variant, "option") ? "w-auto" : undefined,
                loading: true,
                variant,
              }).children("Save")
            ),
            h.div.class("flex min-w-0 justify-center").children(
              Button(h, {
                class: Str.startsWith(variant, "option") ? "w-auto" : undefined,
                props: { disabled: true },
                variant,
              }).children("Save")
            )
          )
      )
    )
  );

const sizes: KitView = (h) =>
  h.div.class("grid min-w-0 gap-3 sm:grid-cols-2").children(
    Arr.map(buttonSizes, (size) =>
      h.div
        .key(size)
        .class("flex min-w-0 flex-col items-start gap-1")
        .children(
          h.span.class("text-xs text-muted-foreground").children(size),
          Arr.contains(iconSizes, size)
            ? Button(h, { size })
                .attr("aria-label", "Save")
                .children(LucideIcon(h, { icon: Check }))
            : Button(h, { size }).children("Save")
        )
    )
  );

const withIcon: KitView = (h) =>
  h.div.class("flex flex-wrap items-center gap-2").children(
    Button(h, { variant: "brand-solid" }).children(
      LucideIcon(h, { icon: Check }),
      "Approve invoice"
    ),
    Button(h, { variant: "outline" }).children(
      LucideIcon(h, { icon: Plus }),
      "Add file"
    ),
    Button(h, { size: "touch-icon", variant: "ghost" })
      .attr("aria-label", "Add invoice")
      .children(LucideIcon(h, { icon: Plus })),
    Button(h, { variant: "ghost" }).children(
      "See Ruko sheet",
      LucideIcon(h, { icon: ArrowRight })
    ),
    Button(h, { variant: "destructive" }).children(
      LucideIcon(h, { icon: Trash2 }),
      "Delete draft"
    )
  );

const linkLook: KitView = (h) =>
  h.div.class("flex flex-wrap items-center gap-4").children(
    ButtonLink(h, { href: "#button-link" }).children("Save draft"),
    ButtonLink(h, { href: "#button-link", variant: "brand-solid" }).children(
      "Approve invoice"
    ),
    ButtonLink(h, {
      href: "#button-link",
      size: "touch",
      variant: "outline",
    }).children("Add file"),
    ButtonLink(h, { href: "#button-link", variant: "link" }).children(
      "Invoice rules"
    )
  );

const cover: KitView = (h) =>
  h.div
    .class("flex items-center gap-2")
    .children(
      Button(h, { variant: "brand-solid" }).children(
        LucideIcon(h, { icon: Check }),
        "Save"
      ),
      Button(h, { variant: "secondary" }).children("Edit")
    );

export const buttonPage: PartPage = {
  cover,
  files: ["button"],
  group: "Actions",
  icon: Check,
  id: "button",
  level: "parts",
  specimens: [
    {
      name: "everyState",
      note: "Hover, focus and pressed are drawn in their real state look. They also show live on every button. Pressed options carry aria-current.",
      title: "Every state",
      view: everyState,
    },
    {
      name: "sizes",
      note: "Row, sheet, phone and header sizes belong to blocks and the app shell.",
      title: "Sizes",
      view: sizes,
    },
    { name: "withIcon", title: "With icon", view: withIcon },
    { name: "linkLook", title: "Link look", view: linkLook },
  ],
  summary: "Starts an action.",
  title: "Button",
  usage: [
    {
      good: true,
      text: "One solid button per screen",
      view: (h) =>
        h.div
          .class("flex flex-wrap items-center justify-end gap-2")
          .children(
            Button(h, { variant: "secondary" }).children("Cancel"),
            Button(h, { variant: "brand-solid" }).children("Save")
          ),
    },
    {
      good: false,
      text: "Two solid buttons compete",
      view: (h) =>
        h.div
          .class("flex flex-wrap items-center justify-end gap-2")
          .children(
            Button(h, { variant: "brand-solid" }).children("Cancel"),
            Button(h, { variant: "brand-solid" }).children("Save")
          ),
    },
  ],
};
