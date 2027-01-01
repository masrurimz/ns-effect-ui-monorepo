import { LucideIcon } from "@ns-effect-ui/shared/kit";
import { ButtonLink } from "@ns-effect-ui/shared/ui/button";
import { Card, CardContent } from "@ns-effect-ui/shared/ui/card";
import * as Arr from "effect/Array";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Check, X } from "lucide";
import KitUsage from "virtual:kit-usage";

import { kitPages } from "./catalog.ts";
import { ExamplePageView } from "./example-view.ts";
import {
  CoverFrame,
  pageCountLabel,
  shelfCount,
  shelfLabels,
  shelfLevels,
  shelfNotes,
  shelfPage,
} from "./home.ts";
import type { ShelfLevel } from "./home.ts";
import { kitHref, linksFor } from "./kit-links.ts";
import type { BlockPage, KitPage, PartPage, StylePage } from "./kit-page.ts";
import { Header, PageLinks, Section } from "./page-parts.ts";
import { SpecimenCard } from "./specimen-card.ts";

const shelfHref = (level: ShelfLevel): string => `/kit/${level}`;

const partUsageSection = <Msg>(
  h: Html.H<Msg>,
  page: PartPage
): readonly View.Content<Msg>[] => {
  const uses = page.usage ?? [];

  return uses.length === 0
    ? []
    : [
        Section(h, "How to use it", [
          h.div.class("grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2").children(
            Arr.map(uses, (use) =>
              h.div
                .key(use.text)
                .class(
                  use.good
                    ? "flex min-w-0 flex-col gap-2 rounded-lg bg-green-600/10 p-4"
                    : "flex min-w-0 flex-col gap-2 rounded-lg bg-red-600/10 p-4"
                )
                .children(
                  use.view(h),
                  h.p
                    .class(
                      use.good
                        ? "m-0 flex items-center gap-1.5 text-sm font-medium text-green-700 dark:text-green-400"
                        : "m-0 flex items-center gap-1.5 text-sm font-medium text-red-700 dark:text-red-400"
                    )
                    .children(
                      LucideIcon(h, { icon: use.good ? Check : X }),
                      use.text
                    )
                )
            )
          ),
        ]),
      ];
};

const partKeyboardSection = <Msg>(
  h: Html.H<Msg>,
  page: PartPage
): readonly View.Content<Msg>[] =>
  page.keys === undefined || page.keys.length === 0
    ? []
    : [
        Section(h, "Keyboard", [
          h.div
            .class(
              "flex min-w-0 flex-col divide-y divide-border rounded-lg bg-card"
            )
            .children(
              Arr.map(page.keys, (key) =>
                h.div
                  .key(key.key)
                  .class(
                    "flex min-w-0 items-center justify-between gap-4 px-4 py-3"
                  )
                  .children(
                    h.span
                      .class("min-w-0 break-words text-sm")
                      .children(key.does),
                    h.kbd
                      .class(
                        "shrink-0 rounded-md bg-muted px-2 py-1 font-mono text-xs"
                      )
                      .children(key.key)
                  )
              )
            ),
        ]),
      ];

const partLinksSection = <Msg>(
  h: Html.H<Msg>,
  page: PartPage
): readonly View.Content<Msg>[] => {
  const links = linksFor(page, kitPages, KitUsage);

  return links.blocks.length === 0 && links.examples.length === 0
    ? []
    : [
        Section(h, "Used in", [
          PageLinks(h, { label: "Blocks", on: "page", pages: links.blocks }),
          PageLinks(h, {
            label: "Examples",
            on: "page",
            pages: links.examples,
          }),
        ]),
      ];
};

const PartView = <Msg>(h: Html.H<Msg>, page: PartPage) =>
  h.div
    .class("flex min-w-0 flex-col gap-8")
    .children(
      Header(h, { eyebrow: "Part", summary: page.summary, title: page.title }),
      SpecimenCard(h, page.id),
      ...partUsageSection(h, page),
      ...partKeyboardSection(h, page),
      ...partLinksSection(h, page)
    );

const blockLinksSection = <Msg>(
  h: Html.H<Msg>,
  page: BlockPage
): readonly View.Content<Msg>[] => {
  const links = linksFor(page, kitPages, KitUsage);

  return links.parts.length === 0 && links.examples.length === 0
    ? []
    : [
        Section(h, "Built from and used in", [
          PageLinks(h, { label: "Parts", on: "page", pages: links.parts }),
          PageLinks(h, {
            label: "Examples",
            on: "page",
            pages: links.examples,
          }),
        ]),
      ];
};

const BlockView = <Msg>(h: Html.H<Msg>, page: BlockPage) =>
  h.div
    .class("flex min-w-0 flex-col gap-8")
    .children(
      Header(h, { eyebrow: "Block", summary: page.summary, title: page.title }),
      SpecimenCard(h, page.id, "blocks"),
      ...blockLinksSection(h, page)
    );

const StyleView = <Msg>(h: Html.H<Msg>, page: StylePage) =>
  h.div
    .class("flex min-w-0 flex-col gap-8")
    .children(
      Header(h, { eyebrow: "Style", summary: page.summary, title: page.title }),
      page.view(h)
    );

export const KitPageView = <Msg>(h: Html.H<Msg>, page: KitPage) => {
  if (page.level === "parts") {
    return PartView(h, page);
  }

  if (page.level === "blocks") {
    return BlockView(h, page);
  }

  if (page.level === "examples") {
    return ExamplePageView(h, page);
  }

  return StyleView(h, page);
};

const ShelfCards = <Msg>(h: Html.H<Msg>, pages: readonly KitPage[]) =>
  h.div
    .class("grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3")
    .children(
      Arr.map(pages, (page) =>
        h.a
          .key(page.id)
          .class("flex min-w-0 flex-col gap-3 rounded-lg no-underline")
          .attr("href", kitHref(page))
          .children(
            Card(h, { size: "list" }).children(
              CardContent(h, { class: "p-0" }).children(
                CoverFrame(h, page),
                h.div
                  .class("flex min-w-0 flex-col gap-1 px-4 pb-4 pt-3")
                  .children(
                    h.h3
                      .class("m-0 text-sm font-semibold text-foreground")
                      .children(page.title),
                    h.span
                      .class("text-xs text-muted-foreground")
                      .children(pageCountLabel(page))
                  )
              )
            )
          )
      )
    );

export const KitHome = <Msg>(h: Html.H<Msg>) =>
  h.div.class("flex min-w-0 flex-col gap-8").children(
    Header(h, {
      summary: "Start from an example, take a block, or build from parts.",
      title: "Kit",
    }),
    Arr.map(shelfLevels, (level) =>
      h.section
        .key(level)
        .class("flex min-w-0 flex-col gap-4")
        .children(
          h.div
            .class(
              "flex min-w-0 flex-wrap items-baseline justify-between gap-2"
            )
            .children(
              h.div
                .class("flex min-w-0 flex-col gap-0.5")
                .children(
                  h.h2
                    .class("m-0 text-base font-semibold")
                    .children(shelfLabels[level]),
                  h.span
                    .class("text-xs text-muted-foreground")
                    .children(
                      `${shelfNotes[level]} · ${shelfCount(kitPages, level)}`
                    )
                ),
              ButtonLink(h, {
                href: shelfHref(level),
                size: "sm",
                variant: "brand-text",
              }).children("See all →")
            ),
          ShelfCards(h, shelfPage(kitPages, level))
        )
    )
  );

const groupsOf = (level: ShelfLevel): readonly string[] => {
  const pages = Arr.filter(kitPages, (page) => page.level === level);

  const groups = Arr.dedupe(
    Arr.map(pages, (page) => ("group" in page ? page.group : "Style"))
  );

  return groups;
};

export const KitShelf = <Msg>(h: Html.H<Msg>, level: ShelfLevel) =>
  h.section.class("flex min-w-0 flex-col gap-8").children(
    Header(h, {
      summary: `${shelfCount(kitPages, level)} pages`,
      title: shelfLabels[level],
    }),
    Arr.map(groupsOf(level), (group) => {
      const inGroup = Arr.filter(
        kitPages,
        (page) =>
          page.level === level && "group" in page && page.group === group
      );

      return h.div
        .key(group)
        .class("flex min-w-0 flex-col gap-4")
        .children(Section(h, group, [ShelfCards(h, inGroup)]));
    })
  );

export const KitUnused = <Msg>(h: Html.H<Msg>) =>
  h.div.class("flex min-w-0 flex-col gap-4").children(
    Header(h, {
      summary: "Kit files no app, page or feature file reaches.",
      title: "Not used yet",
    }),
    KitUsage.unusedParts.length === 0
      ? h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("Every kit file is used somewhere.")
      : Card(h, { size: "list" }).children(
          CardContent(h, { class: "py-4" }).children(
            h.ul
              .class(
                "m-0 grid min-w-0 list-none grid-cols-2 gap-x-4 gap-y-2.5 p-0 text-sm sm:grid-cols-3 lg:grid-cols-4"
              )
              .children(
                Arr.map(KitUsage.unusedParts, (name) =>
                  h.li.key(name).children(name)
                )
              )
          )
        )
  );

export const KitMissing = <Msg>(h: Html.H<Msg>) =>
  h.div.class("flex min-w-0 flex-col items-start gap-5").children(
    Header(h, {
      summary: "No kit page has this address.",
      title: "Not found",
    }),
    ButtonLink(h, { href: "/kit", variant: "brand-solid" }).children(
      "Back to the kit"
    )
  );
