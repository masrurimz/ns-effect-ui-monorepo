import { LucideIcon } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@ns-effect-ui/shared/ui/empty";
import type {
  EmptyMediaVariant,
  EmptySize,
  EmptyVariant,
} from "@ns-effect-ui/shared/ui/empty";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Inbox, PackageOpen, SearchX } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const emptyVariants: readonly EmptyVariant[] = ["default", "outline"];
const emptySizes: readonly EmptySize[] = ["default", "sm"];
const mediaVariants: readonly EmptyMediaVariant[] = ["default", "icon"];

const EmptySearchMessageSchema = UiSchema.TaggedEnum({
  Searched: { query: Schema.String },
  ResetSearch: {},
});

const EmptySearchModelSchema = Schema.Struct({
  query: Schema.String,
});

const EmptySearchComponent = Html.component({
  message: EmptySearchMessageSchema,
  model: EmptySearchModelSchema,
  name: "EmptySearch",
  props: Schema.Struct({}),
}).make({
  init: () => ({ query: "lampu" }),
  update: {
    ResetSearch: ($) => $.evolve({ query: "" }),
    Searched: ($, { query }) => $.evolve({ query }),
  },
  view: (h, model) =>
    model.query === ""
      ? h.p
          .class("m-0 text-sm text-muted-foreground")
          .children("Type a search word above.")
      : Empty(h).children(
          EmptyHeader(h).children(
            EmptyMedia(h).children(LucideIcon(h, { icon: SearchX })),
            EmptyTitle(h).children("No results for your search"),
            EmptyDescription(h).children(
              `Nothing matches "${model.query}". Try another word, or clear the search.`
            )
          ),
          EmptyContent(h).children(
            Button(h, {
              onPress: EmptySearchMessageSchema.ResetSearch(),
              variant: "secondary",
            }).children("Clear search")
          )
        ),
});

const defaultEmpty: KitView = (h) =>
  Empty(h).children(
    EmptyHeader(h).children(
      EmptyMedia(h).children(LucideIcon(h, { icon: Inbox })),
      EmptyTitle(h).children("No invoices yet"),
      EmptyDescription(h).children(
        "When an invoice arrives it shows here. Add the first one."
      )
    ),
    EmptyContent(h).children(
      Button(h, { variant: "brand-solid" }).children("Add invoice")
    )
  );

const variants: KitView = (h) =>
  h.div
    .class("grid gap-3 sm:grid-cols-2")
    .children(
      Arr.map(emptyVariants, (variant) =>
        Empty(h, { variant }).children(
          EmptyHeader(h).children(
            EmptyMedia(h).children(LucideIcon(h, { icon: Inbox })),
            EmptyTitle(h).children("No invoices yet"),
            EmptyDescription(h).children("Add the first one.")
          ),
          EmptyContent(h).children(
            Button(h, { variant: "brand-solid" }).children("Add invoice")
          )
        )
      )
    );

const sizes: KitView = (h) =>
  h.div
    .class("flex flex-col gap-3")
    .children(
      Arr.map(emptySizes, (size) =>
        Empty(h, { size }).children(
          EmptyHeader(h).children(
            EmptyMedia(h).children(LucideIcon(h, { icon: PackageOpen })),
            EmptyTitle(h).children("No files yet"),
            EmptyDescription(h).children("Upload a receipt or a photo.")
          ),
          EmptyContent(h).children(
            Button(h, { variant: "secondary" }).children("Upload")
          )
        )
      )
    );

const media: KitView = (h) =>
  h.div
    .class("grid gap-3 sm:grid-cols-2")
    .children(
      Arr.map(mediaVariants, (variant) =>
        Empty(h).children(
          EmptyHeader(h).children(
            EmptyMedia(h, { variant }).children(
              LucideIcon(h, { icon: PackageOpen })
            ),
            EmptyTitle(h).children("No files yet"),
            EmptyDescription(h).children("Upload a receipt or a photo.")
          )
        )
      )
    );

const noActions: KitView = (h) =>
  Empty(h, { size: "sm" }).children(
    EmptyHeader(h).children(
      EmptyMedia(h, { variant: "icon" }).children(
        LucideIcon(h, { icon: SearchX })
      ),
      EmptyTitle(h).children("No tasks today"),
      EmptyDescription(h).children("All caught up. New tasks show here.")
    )
  );

const liveSearch: KitView = (h) =>
  EmptySearchComponent(h, { key: "empty-search", props: {} });

const cover: KitView = (h) =>
  Empty(h, { size: "sm" }).children(
    EmptyHeader(h).children(
      EmptyMedia(h).children(LucideIcon(h, { icon: Inbox })),
      EmptyTitle(h).children("No invoices yet"),
      EmptyDescription(h).children("Add the first one.")
    ),
    EmptyContent(h).children(
      Button(h, { variant: "brand-solid" }).children("Add invoice")
    )
  );

export const emptyPage: PartPage = {
  cover,
  files: ["empty"],
  group: "Display",
  icon: Inbox,
  id: "empty",
  level: "parts",
  specimens: [
    { name: "defaultEmpty", title: "Default", view: defaultEmpty },
    { name: "variants", title: "Variants", view: variants },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "media", title: "Media", view: media },
    { name: "noActions", title: "No actions", view: noActions },
    {
      name: "liveSearch",
      note: "The search word is fixed in this specimen. A real page sends the typed word.",
      title: "Search with no results",
      view: liveSearch,
    },
  ],
  summary: "What a list or page shows when it has nothing.",
  title: "Empty",
  usage: [
    {
      good: true,
      text: "Say what is missing and what to do.",
      view: (h) =>
        Empty(h, { size: "sm" }).children(
          EmptyHeader(h).children(
            EmptyTitle(h).children("No invoices yet"),
            EmptyDescription(h).children("Add the first one.")
          )
        ),
    },
    {
      good: false,
      text: "A blank box says nothing.",
      view: (h) =>
        h.div
          .class("flex h-24 items-center justify-center border border-dashed")
          .children(""),
    },
  ],
};
