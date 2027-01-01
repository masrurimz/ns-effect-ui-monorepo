import { LucideIcon } from "@ns-effect-ui/shared/kit";
import { SectionTitle } from "@ns-effect-ui/shared/ui/blocks/page";
import { ButtonLink } from "@ns-effect-ui/shared/ui/button";
import * as Arr from "effect/Array";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { kitHref } from "./kit-links.ts";
import type { KitPage } from "./kit-page.ts";

export const Header = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly eyebrow?: string | undefined;
    readonly summary: string;
    readonly title: string;
    readonly trailing?: View.Content<Msg> | undefined;
  }
) =>
  h.div
    .class(
      "flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
    )
    .children(
      h.div
        .class("flex min-w-0 flex-col gap-1")
        .children(
          options.eyebrow === undefined
            ? null
            : h.p
                .class("m-0 text-xs font-semibold text-brand-soft-foreground")
                .children(options.eyebrow),
          h.h1.class("m-0 text-3xl font-bold").children(options.title),
          h.p
            .class("m-0 text-sm text-muted-foreground")
            .children(options.summary)
        ),
      options.trailing ?? null
    );

export const Section = <Msg>(
  h: Html.H<Msg>,
  title: string,
  children: readonly (View.Content<Msg> | null)[]
) =>
  h.section
    .class("flex min-w-0 flex-col gap-3")
    .children(SectionTitle(h, title), ...children);

/** One line of links to other kit pages. `on` is what the pills sit on. */
export const PageLinks = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly label: string;
    readonly on: "card" | "page";
    readonly pages: readonly KitPage[];
  }
) =>
  options.pages.length === 0
    ? null
    : h.div.class("flex min-w-0 items-start gap-3").children(
        h.p
          .class("m-0 w-18 shrink-0 py-1.5 text-sm text-muted-foreground")
          .children(options.label),
        h.div.class("flex min-w-0 flex-1 flex-wrap gap-2").children(
          Arr.map(options.pages, (page) =>
            ButtonLink(h, {
              href: kitHref(page),
              size: "pill-sm",
              variant: options.on === "card" ? "track" : "surface",
            })
              .key(`${page.level}/${page.id}`)
              .children(LucideIcon(h, { icon: page.icon }), page.title)
          )
        )
      );
