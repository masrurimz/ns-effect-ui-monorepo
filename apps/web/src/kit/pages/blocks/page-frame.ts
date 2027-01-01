import {
  Page,
  ScrollEdge,
  ScrollView,
  SectionTitle,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Arr from "effect/Array";
import { Layers } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const pageWithHeader: KitView = (h) =>
  Page(h, {
    action: Button(h, { variant: "brand-solid" }).children("Add invoice"),
    eyebrow: "Money",
    subtitle: "Two invoices wait for a decision.",
    title: "Invoices",
  }).children(
    h.div
      .class(
        "flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-4"
      )
      .children(
        h.p
          .class("m-0 text-sm")
          .children("Toko Bangunan Jaya. IDR 12.500.000."),
        h.p.class("m-0 text-sm").children("Pak Asep. IDR 4.500.000.")
      )
  );

const plainPage: KitView = (h) =>
  Page(h, { title: "Overview" }).children(
    h.p
      .class("m-0 text-sm text-muted-foreground")
      .children("No eyebrow, no subtitle, no action.")
  );

const widePage: KitView = (h) =>
  Page(h, { subtitle: "Sample data", title: "Charts", wide: true }).children(
    h.p
      .class("m-0 text-sm text-muted-foreground")
      .children("Wide pages hold two columns of charts.")
  );

const sectionTitles: KitView = (h) =>
  h.div
    .class("flex min-w-0 flex-col gap-4")
    .children(
      SectionTitle(h, "This week"),
      h.p
        .class("m-0 text-sm text-muted-foreground")
        .children("Order the lamps. Call the electrician."),
      SectionTitle(h, "Decided"),
      h.p
        .class("m-0 text-sm text-muted-foreground")
        .children("Listrik Mandiri. Toko Kita.")
    );

const scrollView: KitView = (h) =>
  h.div
    .class(
      "relative h-96 min-w-0 overflow-hidden rounded-lg border bg-background"
    )
    .children(
      ScrollView(h, { insetBottom: 0, insetTop: 0 }).children(
        h.div
          .class("flex min-w-0 flex-col divide-y divide-border")
          .children(
            ...Arr.map(
              [
                "Toko Bangunan Jaya. Cement, sand and bricks.",
                "Pak Asep. Labour for the roof work.",
                "Rumah Lestari. Lamps for the living room.",
                "Toko Bangunan Jaya. Tiles for the kitchen.",
                "Pak Asep. Paint for the bedroom walls.",
                "Listrik Mandiri. Wiring for the new room.",
                "Toko Kita. Timber for the fence.",
                "Granito Jaya. Granite for the counter.",
                "Rumah Lestari. Doors for the storage room.",
                "Pak Asep. Labour for the garden path.",
                "Toko Bangunan Jaya. Paint for the living room.",
                "Listrik Mandiri. Lights for the porch.",
              ],
              (row, index) =>
                h.div
                  .key(`scroll-row-${index}`)
                  .class("px-4 py-3 text-sm")
                  .children(row)
            )
          ),
        ScrollEdge(h, { variant: "fade" }),
        ScrollEdge(h, { at: "top", variant: "fade" })
      )
    );

const pageFrameCover: KitView = (h) =>
  h.div
    .class("flex w-full min-w-0 items-center justify-between gap-3 px-4")
    .children(
      h.div
        .class("flex min-w-0 flex-col")
        .children(
          h.p
            .class("m-0 text-xs font-semibold text-brand-soft-foreground")
            .children("Money"),
          h.p.class("m-0 text-xl font-bold").children("Invoices")
        ),
      Button(h, { variant: "brand-solid" }).children("Add")
    );

export const pageFramePage: BlockPage = {
  cover: pageFrameCover,
  exports: ["Page", "SectionTitle", "ScrollView", "ScrollEdge"],
  group: "Layout",
  icon: Layers,
  id: "page-frame",
  level: "blocks",
  specimens: [
    {
      name: "pageWithHeader",
      note: "Eyebrow, title, subtitle and an action.",
      title: "Page with header",
      view: pageWithHeader,
    },
    {
      name: "plainPage",
      note: "A title alone still gets the page width.",
      title: "Plain page",
      view: plainPage,
    },
    {
      name: "widePage",
      note: "Wide pages stretch for charts and tables.",
      title: "Wide page",
      view: widePage,
    },
    {
      name: "sectionTitles",
      note: "A section heading sits above its rows.",
      title: "Section titles",
      view: sectionTitles,
    },
    {
      name: "scrollView",
      note: "Insets keep content clear of the bars. Edges fade or fill.",
      title: "Scroll view",
      view: scrollView,
    },
  ],
  summary: "The page frame, section headings and the scroll surface.",
  title: "Page frame",
};
