import {
  AvatarCount,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
  AvatarRoot,
  AvatarStatus,
} from "@ns-effect-ui/shared/ui/avatar";
import type {
  AvatarShape,
  AvatarSize,
  AvatarStatusValue,
  AvatarVariant,
} from "@ns-effect-ui/shared/ui/avatar";
import * as Arr from "effect/Array";
import { Avatar } from "effect/ui/kit";
import { CircleUserRound } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const avatarSizes: readonly AvatarSize[] = ["xs", "sm", "md", "lg", "xl"];

const avatarShapes: readonly AvatarShape[] = ["circle", "rounded", "square"];

const avatarVariants: readonly AvatarVariant[] = ["default", "brand"];

const avatarStatuses: readonly AvatarStatusValue[] = [
  "online",
  "away",
  "offline",
];

const portrait =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E" +
  "%3Crect width='96' height='96' fill='%237c6bd9'/%3E" +
  "%3Ctext x='48' y='61' font-size='34' font-family='sans-serif' fill='white' text-anchor='middle'%3EPA%3C/text%3E%3C/svg%3E";

const sizes: KitView = (h) =>
  h.div.class("flex flex-wrap items-end gap-3").children(
    Arr.map(avatarSizes, (size) =>
      Avatar(h, {
        key: `avatar-size-${size}`,
        props: {},
        view: (avatar) =>
          AvatarRoot(h, avatar, { size }).children(
            AvatarFallback(h, avatar)?.children("PA") ?? null
          ),
      })
    )
  );

const shapes: KitView = (h) =>
  h.div.class("flex flex-wrap items-end gap-3").children(
    Arr.map(avatarShapes, (shape) =>
      Avatar(h, {
        key: `avatar-shape-${shape}`,
        props: {},
        view: (avatar) =>
          AvatarRoot(h, avatar, { shape, size: "lg" }).children(
            AvatarFallback(h, avatar)?.children("DL") ?? null
          ),
      })
    )
  );

const variants: KitView = (h) =>
  h.div.class("flex flex-wrap items-center gap-3").children(
    Arr.map(avatarVariants, (variant) =>
      Avatar(h, {
        key: `avatar-variant-${variant}`,
        props: {},
        view: (avatar) =>
          AvatarRoot(h, avatar, { size: "lg", variant }).children(
            AvatarFallback(h, avatar)?.children("PA") ?? null
          ),
      })
    )
  );

const imageAndFallback: KitView = (h) =>
  h.div.class("flex flex-wrap items-center gap-3").children(
    Avatar(h, {
      key: "avatar-image-loaded",
      props: { src: portrait },
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "lg" }).children(
          AvatarImage(h, avatar, { alt: "Pak Asep" }),
          AvatarFallback(h, avatar)?.children("PA") ?? null
        ),
    }),
    Avatar(h, {
      key: "avatar-image-fallback",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "lg" }).children(
          AvatarFallback(h, avatar)?.children("PA") ?? null
        ),
    })
  );

const status: KitView = (h) =>
  h.div.class("flex flex-wrap items-center gap-3").children(
    Arr.map(avatarStatuses, (value) =>
      Avatar(h, {
        key: `avatar-status-${value}`,
        props: {},
        view: (avatar) =>
          AvatarRoot(h, avatar, { size: "lg", variant: "brand" }).children(
            AvatarFallback(h, avatar)?.children("PA") ?? null,
            AvatarStatus(h, { status: value })
          ),
      })
    )
  );

const groupAndCount: KitView = (h) =>
  AvatarGroup(h).children(
    Avatar(h, {
      key: "avatar-group-pak-asep",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "sm", variant: "brand" }).children(
          AvatarFallback(h, avatar)?.children("PA") ?? null
        ),
    }),
    Avatar(h, {
      key: "avatar-group-dewi-lestari",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "sm", variant: "brand" }).children(
          AvatarFallback(h, avatar)?.children("DL") ?? null
        ),
    }),
    Avatar(h, {
      key: "avatar-group-budi-utomo",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "sm", variant: "brand" }).children(
          AvatarFallback(h, avatar)?.children("BU") ?? null
        ),
    }),
    AvatarCount(h, { count: 3, size: "sm", variant: "brand" })
  );

const cover: KitView = (h) =>
  AvatarGroup(h).children(
    Avatar(h, {
      key: "avatar-cover-pak-asep",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "sm", variant: "brand" }).children(
          AvatarFallback(h, avatar)?.children("PA") ?? null
        ),
    }),
    Avatar(h, {
      key: "avatar-cover-dewi-lestari",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "sm", variant: "brand" }).children(
          AvatarFallback(h, avatar)?.children("DL") ?? null
        ),
    }),
    Avatar(h, {
      key: "avatar-cover-budi-utomo",
      props: {},
      view: (avatar) =>
        AvatarRoot(h, avatar, { size: "sm", variant: "brand" }).children(
          AvatarFallback(h, avatar)?.children("BU") ?? null
        ),
    }),
    AvatarCount(h, { count: 3, size: "sm", variant: "brand" })
  );

export const avatarPage: PartPage = {
  cover,
  files: ["avatar"],
  group: "Display",
  icon: CircleUserRound,
  id: "avatar",
  level: "parts",
  specimens: [
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "shapes", title: "Shapes", view: shapes },
    { name: "variants", title: "Variants", view: variants },
    {
      name: "imageAndFallback",
      note: "The picture shows once it loads. Until then, or without one, the initials show.",
      title: "Image and fallback",
      view: imageAndFallback,
    },
    { name: "status", title: "Status", view: status },
    { name: "groupAndCount", title: "Group and count", view: groupAndCount },
  ],
  summary: "A person, shown by photo or initials.",
  title: "Avatar",
  usage: [
    {
      good: true,
      text: "Show initials when there is no photo.",
      view: (h) =>
        Avatar(h, {
          key: "avatar-usage-good",
          props: {},
          view: (avatar) =>
            AvatarRoot(h, avatar, { variant: "brand" }).children(
              AvatarFallback(h, avatar)?.children("PA") ?? null
            ),
        }),
    },
    {
      good: false,
      text: "A blank circle says nothing.",
      view: (h) =>
        Avatar(h, {
          key: "avatar-usage-bad",
          props: {},
          view: (avatar) => AvatarRoot(h, avatar, { variant: "brand" }),
        }),
    },
  ],
};
