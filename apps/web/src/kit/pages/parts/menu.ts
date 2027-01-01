import { LucideIcon } from "@ns-effect-ui/shared/kit";
import {
  MenuCheckboxItem,
  MenuChevron,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuLinkItem,
  MenuPositioner,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSubTrigger,
  MenuTrigger,
} from "@ns-effect-ui/shared/ui/menu";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Menu } from "effect/ui/kit";
import { Ellipsis, Share, Trash2 } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const MenuMessage = UiSchema.TaggedEnum({
  CheckedToggled: { value: Schema.String },
  Closed: {},
  Opened: {},
  Picked: { value: Schema.String },
  ShareClosed: {},
  ShareOpened: {},
  SharePicked: { value: Schema.String },
});

const MenuModel = Schema.Struct({
  last: Schema.String,
  open: Schema.Boolean,
  share: Schema.Boolean,
  shareText: Schema.Boolean,
  sort: Schema.String,
  wrap: Schema.Boolean,
});

const MenuComponent = Html.component({
  message: MenuMessage,
  model: MenuModel,
  name: "MenuSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    last: "",
    open: false,
    share: false,
    shareText: false,
    sort: "newest",
    wrap: true,
  }),
  update: {
    CheckedToggled: ($, { value }) =>
      value === "wrap"
        ? $.evolve({ wrap: (wrap) => !wrap })
        : $.evolve({ shareText: (shareText) => !shareText }),
    Closed: ($) => $.evolve({ open: false }),
    Opened: ($) => $.evolve({ open: true }),
    Picked: ($, { value }) =>
      value === "sort-newest" || value === "sort-amount"
        ? $.evolve({ last: value, sort: Str.replace(value, "sort-", "") })
        : $.evolve({ last: value }),
    ShareClosed: ($) => $.evolve({ share: false }),
    ShareOpened: ($) => $.evolve({ share: true }),
    SharePicked: ($, { value }) => $.evolve({ last: value, share: false }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-3").children(
      Menu(h, {
        key: "menu-actions",
        onEmit: {
          Highlighted: (): undefined => undefined,
          Picked: ({ value }) => MenuMessage.Picked({ value }),
          RequestedClose: () => MenuMessage.Closed(),
          RequestedOpen: () => MenuMessage.Opened(),
          RequestedQuery: (): undefined => undefined,
          Settled: (): undefined => undefined,
        },
        props: {
          items: [
            { label: "Download", value: "download" },
            { label: "Share", value: "share" },
            { label: "Wrap lines", value: "wrap", checked: model.wrap },
            { label: "Delete", value: "delete" },
          ],
          open: model.open,
        },
        view: (menu) =>
          h.div.class("flex flex-col items-start gap-2").children(
            MenuTrigger(h, menu, { size: "touch-icon", variant: "ghost" })
              .attr("aria-label", "Actions for Rumah Lestari")
              .children(LucideIcon(h, { icon: Share })),
            MenuPositioner(h, menu).children(
              MenuPopup(h, menu).children(
                MenuItem(h, menu, { value: "download" }).children("Download"),
                Menu(h, {
                  key: "menu-share",
                  onEmit: {
                    Highlighted: (): undefined => undefined,
                    Picked: ({ value }) => MenuMessage.SharePicked({ value }),
                    RequestedClose: () => MenuMessage.ShareClosed(),
                    RequestedOpen: () => MenuMessage.ShareOpened(),
                    RequestedQuery: (): undefined => undefined,
                    Settled: (): undefined => undefined,
                  },
                  props: {
                    items: [
                      { label: "Copy link", value: "copy-link" },
                      { label: "Send to Pak Asep", value: "send-asep" },
                      {
                        label: "Share as text",
                        value: "share-text",
                        checked: model.shareText,
                      },
                    ],
                    open: model.share,
                    parentItem: "share",
                  },
                  view: (submenu) =>
                    h.div.children(
                      MenuSubTrigger(h, menu, submenu, {
                        value: "share",
                      }).children("Share"),
                      MenuPositioner(h, submenu).children(
                        MenuPopup(h, submenu).children(
                          MenuItem(h, submenu, { value: "copy-link" }).children(
                            "Copy link"
                          ),
                          MenuItem(h, submenu, { value: "send-asep" }).children(
                            "Send to Pak Asep"
                          ),
                          MenuCheckboxItem(h, submenu, {
                            value: "share-text",
                          }).children("Share as text")
                        )
                      )
                    ),
                }),
                MenuCheckboxItem(h, menu, { value: "wrap" }).children(
                  "Wrap lines"
                ),
                MenuSeparator(h, menu),
                MenuItem(h, menu, {
                  variant: "destructive",
                  value: "delete",
                }).children(LucideIcon(h, { icon: Trash2 }), "Delete")
              )
            ),
            model.last === ""
              ? null
              : h.p
                  .class("m-0 text-sm text-muted-foreground")
                  .children(`Picked ${model.last}.`)
          ),
      })
    ),
});

const actionsMenu: KitView = (h) =>
  MenuComponent(h, { key: "menu-specimen", props: {} });

const kind: KitView = (h) =>
  Menu(h, {
    key: "menu-trigger-variants",
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      RequestedQuery: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      items: [
        { label: "Edit", value: "edit" },
        { label: "Delete", value: "delete" },
      ],
      open: false,
    },
    view: (menu) =>
      h.div.class("flex flex-wrap items-center gap-2").children(
        MenuTrigger(h, menu, { variant: "outline" }).children("Actions"),
        MenuTrigger(h, menu, { variant: "secondary" }).children(
          "Actions",
          MenuChevron(h)
        ),
        MenuTrigger(h, menu, { variant: "ghost", size: "sm" })
          .attr("aria-label", "More actions")
          .children(LucideIcon(h, { icon: Ellipsis }))
      ),
  });

const groupsAndShortcuts: KitView = (h) =>
  Menu(h, {
    key: "menu-groups",
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      RequestedQuery: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      items: [
        { label: "Save", value: "save" },
        { label: "Newest", value: "sort-newest", checked: true },
        { label: "Amount", value: "sort-amount" },
        { label: "House rules", value: "rules" },
      ],
      open: false,
    },
    view: (menu) =>
      h.div.class("flex flex-col items-start gap-2").children(
        MenuTrigger(h, menu, { size: "touch" }).children(
          "File",
          MenuChevron(h)
        ),
        MenuPositioner(h, menu).children(
          MenuPopup(h, menu).children(
            MenuItem(h, menu, { value: "save" }).children(
              "Save",
              MenuShortcut(h).children("Ctrl S")
            ),
            MenuGroup(h, menu, { group: "sort" })
              .children(
                MenuLabel(h, menu, { group: "sort" }).children("Sort by")
              )
              .children(
                MenuRadioGroup(h, menu, { label: "Sort by" }).children(
                  MenuRadioItem(h, menu, { value: "sort-newest" }).children(
                    "Newest"
                  ),
                  MenuRadioItem(h, menu, { value: "sort-amount" }).children(
                    "Amount"
                  )
                )
              ),
            MenuSeparator(h, menu),
            MenuLinkItem(h, menu, {
              value: "rules",
              href: "#menu-rules",
            }).children("House rules")
          )
        )
      ),
  });

const cover: KitView = (h) =>
  Menu(h, {
    key: "menu-cover",
    onEmit: {
      Highlighted: (): undefined => undefined,
      Picked: (): undefined => undefined,
      RequestedClose: (): undefined => undefined,
      RequestedOpen: (): undefined => undefined,
      RequestedQuery: (): undefined => undefined,
      Settled: (): undefined => undefined,
    },
    props: {
      items: [
        { label: "Download", value: "download" },
        { label: "Delete", value: "delete" },
      ],
      open: true,
    },
    view: (menu) =>
      h.div.class("flex flex-col items-start gap-2").children(
        MenuTrigger(h, menu, { variant: "secondary" }).children("Actions"),
        MenuPositioner(h, menu).children(
          MenuPopup(h, menu).children(
            MenuItem(h, menu, { value: "download" }).children("Download"),
            MenuItem(h, menu, {
              variant: "destructive",
              value: "delete",
            }).children("Delete")
          )
        )
      ),
  });

export const menuPage: PartPage = {
  cover,
  coverFramed: true,
  files: ["menu"],
  group: "Actions",
  icon: Ellipsis,
  id: "menu",
  level: "parts",
  specimens: [
    {
      name: "actionsMenu",
      note: "Open the menu. The picked item and the checked item show the state.",
      title: "Actions",
      view: actionsMenu,
    },
    {
      name: "kind",
      note: "The trigger takes any button look and size.",
      title: "Trigger looks",
      view: kind,
    },
    {
      name: "groupsAndShortcuts",
      title: "Groups and shortcuts",
      view: groupsAndShortcuts,
    },
  ],
  summary: "A small list of actions opened from one button.",
  title: "Menu",
  usage: [
    {
      good: true,
      text: "Actions that belong to one record go in one menu.",
      view: (h) =>
        h.span.class("rounded-md bg-muted px-3 py-2 text-sm").children("Menu"),
    },
    {
      good: false,
      text: "A menu of everything on the page hides what it does.",
      view: (h) =>
        h.span.class("rounded-md bg-muted px-3 py-2 text-sm").children("Menu"),
    },
  ],
};
