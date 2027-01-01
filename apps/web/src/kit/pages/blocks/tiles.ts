import {
  HuePicker,
  IconTile,
  LucideIcon,
  PersonAvatar,
  WorkspaceTile,
} from "@ns-effect-ui/shared/kit";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Calendar,
  Check,
  FileText,
  Home,
  Image as ImageIcon,
  Layers,
} from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const iconTiles: KitView = (h) =>
  h.div.class("flex min-w-0 flex-wrap items-center gap-3").children(
    IconTile(h, { icon: FileText }),
    IconTile(h, { icon: ImageIcon }),
    IconTile(h, { icon: Calendar }),
    h.span
      .class("inline-flex items-center gap-2 text-sm text-muted-foreground")
      .children(
        LucideIcon(h, { icon: Check }),
        "A plain icon uses the default size."
      ),
    LucideIcon(h, {
      class: "size-6 shrink-0 text-brand",
      icon: Home,
    })
  );

const workspaceTiles: KitView = (h) =>
  h.div.class("flex min-w-0 flex-wrap items-center gap-3").children(
    WorkspaceTile(h, {
      hue: "hue-violet",
      name: "Rumah Lestari",
      size: "xs",
    }),
    WorkspaceTile(h, {
      hue: "hue-violet",
      name: "Rumah Lestari",
      size: "sm",
    }),
    WorkspaceTile(h, {
      hue: "hue-blue",
      name: "Toko Bangunan Jaya",
      size: "md",
    }),
    WorkspaceTile(h, { hue: "hue-honey", name: "Granito Jaya", size: "lg" })
  );

const people: KitView = (h) =>
  h.div
    .class("flex min-w-0 flex-wrap items-center gap-3")
    .children(
      PersonAvatar(h, { id: "sari", name: "Sari Agung" }),
      PersonAvatar(h, { id: "budi", name: "Budi Utomo", size: "md" }),
      PersonAvatar(h, { id: "dewi", name: "Dewi", size: "lg" }),
      PersonAvatar(h, { id: "asep", name: "Pak Asep", size: "xl" })
    );

const TilesHueMessage = UiSchema.TaggedEnum({
  HuePicked: {
    hue: Schema.Literals([
      "blue",
      "honey",
      "indigo",
      "plum",
      "slate",
      "violet",
    ]),
  },
});

const TilesHueExample = Html.component({
  message: TilesHueMessage,
  model: Schema.Struct({
    hue: Schema.NullOr(
      Schema.Literals(["blue", "honey", "indigo", "plum", "slate", "violet"])
    ),
  }),
  name: "TilesHueExample",
  props: Schema.Struct({
    variant: Schema.Literals(["compact", "tiles"]),
  }),
}).make({
  init: () => ({ hue: "violet" }),
  update: {
    HuePicked: ($, { hue }) => $.evolve({ hue }),
  },
  view: (h, model) =>
    HuePicker(h, {
      label: "Project colour",
      name: `tiles-hue-${h.props.variant}`,
      onPicked: (hue) => TilesHueMessage.HuePicked({ hue }),
      shapeOf: "Rumah Lestari",
      value: model.hue,
      variant: h.props.variant === "compact" ? "compact" : undefined,
    }),
});

const hueTiles: KitView = (h) =>
  TilesHueExample(h, { key: "hue-tiles", props: { variant: "tiles" } });

const compactHues: KitView = (h) =>
  TilesHueExample(h, { key: "hue-compact", props: { variant: "compact" } });

const tilesCover: KitView = (h) =>
  h.div.class("flex min-w-0 flex-wrap items-center gap-3").children(
    WorkspaceTile(h, {
      hue: "hue-violet",
      name: "Rumah Lestari",
      size: "sm",
    }),
    PersonAvatar(h, { id: "sari", name: "Sari Agung" }),
    IconTile(h, { icon: FileText })
  );

export const tilesPage: BlockPage = {
  cover: tilesCover,
  exports: [
    "LucideIcon",
    "IconTile",
    "WorkspaceTile",
    "PersonAvatar",
    "HuePicker",
  ],
  group: "Layout",
  icon: Layers,
  id: "tiles",
  level: "blocks",
  specimens: [
    {
      name: "iconTiles",
      note: "Tiles lead a row. Plain icons carry the small marks.",
      title: "Icons",
      view: iconTiles,
    },
    {
      name: "workspaceTiles",
      note: "One shape per workspace, from extra small to large.",
      title: "Workspaces",
      view: workspaceTiles,
    },
    {
      name: "people",
      note: "Initials from the name, at every size.",
      title: "People",
      view: people,
    },
    {
      name: "hueTiles",
      note: "Six colours with names under them.",
      title: "Hue tiles",
      view: hueTiles,
    },
    {
      name: "compactHues",
      note: "Six 26px shapes in one row, no names under them.",
      title: "Compact hues",
      view: compactHues,
    },
  ],
  summary: "Tiles and avatars for workspaces, people and icons.",
  title: "Tiles",
};
