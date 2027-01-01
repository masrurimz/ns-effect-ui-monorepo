import * as Arr from "effect/Array";
import { Type } from "lucide";

import type { StylePage } from "../../kit-page.ts";

const sizes = [
  { className: "text-title", sentence: "Rumah Lestari, ready to open" },
  { className: "text-hero", sentence: "The house is taking shape" },
  { className: "text-bar-title", sentence: "Invoices for Rumah Lestari" },
  { className: "text-sheet-title", sentence: "Add an invoice" },
  { className: "text-section", sentence: "Waiting for you" },
  { className: "text-row-title", sentence: "Toko Bangunan Jaya" },
  { className: "text-option-title", sentence: "Choose the bathroom tiles" },
  { className: "text-list-title", sentence: "Order the kitchen lamps" },
  {
    className: "text-body",
    sentence: "Send the building permit to the office",
  },
  { className: "text-detail", sentence: "Issued today, due in two days" },
  { className: "text-option-detail", sentence: "A supplier on this project" },
  { className: "text-list-eyebrow", sentence: "Materials" },
  { className: "text-list-status", sentence: "Waiting" },
  { className: "text-list-review", sentence: "Review this invoice" },
  { className: "text-list-fact", sentence: "Left in budget after this" },
  { className: "text-list-section", sentence: "Decided" },
  { className: "text-caption", sentence: "IDR 12.500.000" },
  { className: "text-nav", sentence: "Money" },
  { className: "text-nav-on", sentence: "Invoices" },
  { className: "text-nav-child", sentence: "Monthly" },
  { className: "text-nav-child-on", sentence: "Monthly" },
  { className: "text-menu", sentence: "Supplier" },
  { className: "text-menu-on", sentence: "Supplier" },
  { className: "text-label", sentence: "Amount" },
  { className: "text-rowlabel", sentence: "Category" },
  { className: "text-eyebrow", sentence: "Money" },
  { className: "text-name", sentence: "Dewi Lestari" },
  { className: "text-option-on", sentence: "Materials" },
  { className: "text-tab-on", sentence: "Tasks" },
  { className: "text-place", sentence: "Studio Lestari" },
  { className: "text-up", sentence: "Due in two days" },
  { className: "text-count", sentence: "3 waiting" },
] as const;

export const typePage: StylePage = {
  icon: Type,
  id: "type",
  level: "style",
  summary: "Every text size in the theme, with a real sentence.",
  title: "Type",
  view: (h) =>
    h.div.class("flex flex-col gap-5").children(
      Arr.map(sizes, (size) =>
        h.div
          .class("flex flex-col gap-1 border-b border-border pb-4")
          .key(size.className)
          .children(
            h.p.class(`m-0 ${size.className}`).children(size.sentence),
            h.p
              .class("m-0 text-detail text-muted-foreground")
              .children(size.className)
          )
      )
    ),
};
