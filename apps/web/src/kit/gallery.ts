import {
  Device,
  FocusById,
  Settings,
  UpdatePreferences,
  isCompactRail,
  shellModeFor,
} from "@ns-effect-ui/shared";
import type {
  DeviceModel,
  PreferencesModel,
  ShellMode,
  ShellModeInput,
} from "@ns-effect-ui/shared";
import {
  Shell,
  SheetDialog,
  SheetHeader,
  isBranchExpanded,
  resolveNav,
  searchKeyBuffer,
} from "@ns-effect-ui/shared/kit";
import type { ShellBranchState, ShellMessages } from "@ns-effect-ui/shared/kit";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Component, Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";

import {
  kitMenuSpace,
  kitPageById,
  kitTitleFor,
  levelOf,
  shellOptionsFor,
} from "./kit-menu.ts";
import type { KitPageRef } from "./kit-menu.ts";
import { KitRoute, pushForKitPage } from "./kit-routes.ts";
import type { KitLevelId } from "./kit-routes.ts";
import {
  followLook,
  LookControl,
  LookPanel,
  LookValueSchema,
  readLook,
  writeLook,
} from "./look.ts";
import {
  KitHome,
  KitMissing,
  KitPageView,
  KitShelf,
  KitUnused,
} from "./page-view.ts";

export const GalleryMessageSchema = UiSchema.TaggedEnum({
  BranchToggled: { branchId: Schema.String },
  ClosedOverSidebar: {},
  ClosedRailStack: {},
  ClosedSearch: {},
  ClosedSheetMenu: {},
  ClosedWorkspaceSwitcher: {},
  LookPicked: { value: LookValueSchema },
  LookToggled: { open: Schema.Boolean },
  Navigated: { page: Schema.String },
  OpenedRailStack: { branchId: Schema.String },
  OpenedSearch: { triggerId: Schema.String },
  OpenedWorkspaceSwitcher: {},
  RouteChanged: { route: KitRoute },
  SearchActivated: {
    href: Schema.NullOr(Schema.String),
    id: Schema.String,
    kind: Schema.Literals(["page"]),
    label: Schema.String,
    page: Schema.NullOr(Schema.String),
    projectId: Schema.optional(Schema.String),
    tenantId: Schema.NullOr(Schema.String),
  },
  SearchQueryUpdated: { value: Schema.String },
  SheetMenuToggled: {},
  SidebarToggled: {},
});

type GalleryMessage = typeof GalleryMessageSchema.Type;

const GalleryModelSchema = Schema.Struct({
  branchClosedIds: Schema.Array(Schema.String),
  branchOpenIds: Schema.Array(Schema.String),
  look: LookValueSchema,
  lookOpen: Schema.Boolean,
  menuSheetOpen: Schema.Boolean,
  railStackOpenId: Schema.NullOr(Schema.String),
  route: KitRoute,
  searchOpen: Schema.Boolean,
  searchQuery: Schema.String,
  searchTriggerId: Schema.String,
  sidebarOverOpen: Schema.Boolean,
  switcherOpen: Schema.Boolean,
});

type GalleryModel = typeof GalleryModelSchema.Type;

const without = (id: string) => (ids: readonly string[]) =>
  Arr.filter(ids, (hidden) => hidden !== id);

const shortcut = { mod: true, shift: false, whileTyping: true };

const shellShortcuts = [
  {
    ...shortcut,
    key: "k",
    message: GalleryMessageSchema.OpenedSearch({ triggerId: "" }),
  },
  {
    ...shortcut,
    key: "K",
    message: GalleryMessageSchema.OpenedSearch({ triggerId: "" }),
  },
  { ...shortcut, key: "b", message: GalleryMessageSchema.SidebarToggled() },
  { ...shortcut, key: "B", message: GalleryMessageSchema.SidebarToggled() },
];

const modeInputOf = (
  model: Pick<GalleryModel, "sidebarOverOpen">,
  device: DeviceModel,
  settings: PreferencesModel
): ShellModeInput => ({
  height: device.viewportHeight,
  isNative: device.viewportNative,
  sidebarClosed: settings.sidebarClosed,
  sidebarOverOpen: model.sidebarOverOpen,
  width: device.viewportWidth,
});

const closedOverlays = {
  menuSheetOpen: false,
  railStackOpenId: null,
  searchOpen: false,
  sidebarOverOpen: false,
  switcherOpen: false,
} as const;

const escapeMessageFor = (
  model: GalleryModel,
  shellMode: ShellMode
): GalleryMessage | null => {
  if (model.searchOpen) {
    return GalleryMessageSchema.ClosedSearch();
  }

  if (model.switcherOpen) {
    return GalleryMessageSchema.ClosedWorkspaceSwitcher();
  }

  if (model.railStackOpenId !== null) {
    return GalleryMessageSchema.ClosedRailStack();
  }

  if (model.menuSheetOpen) {
    return GalleryMessageSchema.ClosedSheetMenu();
  }

  if (model.lookOpen) {
    return GalleryMessageSchema.LookToggled({ open: false });
  }

  return shellMode === "over" ? GalleryMessageSchema.ClosedOverSidebar() : null;
};

const pageRefOf = (route: typeof KitRoute.Type): KitPageRef =>
  Match.value(route).pipe(
    Match.tag("Kit", () => "overview"),
    Match.tag("KitLevel", (levelRoute) => levelRoute.params.level),
    Match.tag(
      "KitLevelId",
      (levelIdRoute) => `${levelIdRoute.params.level}/${levelIdRoute.params.id}`
    ),
    Match.exhaustive
  );

const KitBodyEvents = UiSchema.TaggedEnum({
  LookOpenChanged: { open: Schema.Boolean },
  LookPicked: { value: LookValueSchema },
});

const KitBody = Html.component({
  events: KitBodyEvents,
  message: KitBodyEvents,
  model: Schema.Struct({}),
  name: "KitBody",
  props: Schema.Struct({
    look: Schema.NullOr(
      Schema.Struct({ open: Schema.Boolean, value: LookValueSchema })
    ),
    route: KitRoute,
  }),
}).make({
  init: () => ({}),
  update: {
    LookOpenChanged: ($, { open }) =>
      $.emit(KitBodyEvents.LookOpenChanged({ open })),
    LookPicked: ($, { value }) => $.emit(KitBodyEvents.LookPicked({ value })),
  },
  view: (h) => {
    const { look } = h.props;

    const column = h.div
      .id("main-content")
      .class(
        "relative mx-auto flex w-full min-w-0 max-w-265 flex-col gap-5.5 px-4 pt-3.5 pb-0 min-[600px]:pb-16 sm:px-6 sm:pt-6.5 lg:gap-6 lg:px-9 lg:pt-7.5"
      );

    const body = Match.value(h.props.route).pipe(
      Match.tag("Kit", () => KitHome(h)),
      Match.tag("KitLevel", ({ params }) => {
        const level = levelOf(params.level);

        return level === null || level === "style"
          ? KitMissing(h)
          : KitShelf(h, level);
      }),
      Match.tag("KitLevelId", ({ params }) => {
        if (params.level === "parts" && params.id === "unused") {
          return KitUnused(h);
        }

        const page = kitPageById(params.level, params.id);

        return page === undefined ? KitMissing(h) : KitPageView(h, page);
      }),
      Match.exhaustive
    );

    return column.children(
      look === null
        ? null
        : h.div
            .class("absolute end-6 top-6.5 z-20 lg:end-9 lg:top-7.5")
            .children(
              LookControl(h, {
                onOpenChange: (open) => KitBodyEvents.LookOpenChanged({ open }),
                onPicked: (value) => KitBodyEvents.LookPicked({ value }),
                open: look.open,
                value: look.value,
              })
            ),
      body
    );
  },
});

const titleFor = (route: typeof KitRoute.Type): string =>
  Match.value(route).pipe(
    Match.tag("Kit", () => "Kit · UI kit"),
    Match.tag("KitLevel", (levelRoute) => {
      const level = levelOf(levelRoute.params.level);

      return level === null
        ? "Not found · UI kit"
        : `${levelLabelFor(level)} · UI kit`;
    }),
    Match.tag("KitLevelId", (levelIdRoute) => {
      const { id, level } = levelIdRoute.params;

      if (level === "parts" && id === "unused") {
        return "Not used yet · UI kit";
      }

      return `${kitTitleFor(level, id)} · UI kit`;
    }),
    Match.exhaustive
  );

const levelLabelFor = (level: KitLevelId): string =>
  Match.value(level).pipe(
    Match.when("blocks", () => "Blocks"),
    Match.when("examples", () => "Examples"),
    Match.when("parts", () => "Parts"),
    Match.when("style", () => "Style"),
    Match.exhaustive
  );

const shellMessages: ShellMessages<GalleryMessage> = {
  onActivateSearchItem: (item) =>
    item.page === null
      ? GalleryMessageSchema.ClosedSearch()
      : GalleryMessageSchema.SearchActivated({
          href: item.href,
          id: item.id,
          kind: "page",
          label: item.label,
          page: item.page,
          projectId: item.projectId,
          tenantId: item.tenantId,
        }),
  onCloseOver: GalleryMessageSchema.ClosedOverSidebar(),
  onCloseRailStack: GalleryMessageSchema.ClosedRailStack(),
  onCloseSearch: GalleryMessageSchema.ClosedSearch(),
  onCloseSheetMenu: GalleryMessageSchema.ClosedSheetMenu(),
  onCloseWorkspaceSwitcher: GalleryMessageSchema.ClosedWorkspaceSwitcher(),
  onNavigate: (page) => GalleryMessageSchema.Navigated({ page }),
  onNewTask: GalleryMessageSchema.LookToggled({ open: true }),
  onOpenRailStack: (branchId) =>
    GalleryMessageSchema.OpenedRailStack({ branchId }),
  onOpenSearch: (triggerId) => GalleryMessageSchema.OpenedSearch({ triggerId }),
  onOpenWorkspaceSwitcher: GalleryMessageSchema.OpenedWorkspaceSwitcher(),
  onSearchQuery: (value) => GalleryMessageSchema.SearchQueryUpdated({ value }),
  onSwitchWorkspace: () => GalleryMessageSchema.ClosedWorkspaceSwitcher(),
  onToggleBranch: (branchId) =>
    GalleryMessageSchema.BranchToggled({ branchId }),
  onToggleSheetMenu: GalleryMessageSchema.SheetMenuToggled(),
  onToggleSidebar: GalleryMessageSchema.SidebarToggled(),
};

const GalleryDef = Html.component({
  message: GalleryMessageSchema,
  model: GalleryModelSchema,
  name: "KitGallery",
  props: Schema.Struct({ route: KitRoute }),
  reads: { device: Device, settings: Settings },
});

const GalleryNoDeps = GalleryDef.make({
  head: ({ model }) => [Head.title(titleFor(model.route))],
  init: ($) => ({
    branchClosedIds: [],
    branchOpenIds: [],
    look: readLook(),
    lookOpen: false,
    menuSheetOpen: false,
    railStackOpenId: null,
    route: $.props.route,
    searchOpen: false,
    searchQuery: "",
    searchTriggerId: "",
    sidebarOverOpen: false,
    switcherOpen: false,
  }),
  subscriptions: ({ model }) => [
    Router.subscription(KitRoute, model.route, (route) =>
      GalleryMessageSchema.RouteChanged({ route })
    ),
    HtmlSubscription.shortcuts(shellShortcuts),
    searchKeyBuffer,
    followLook(model.look),
  ],
  update: {
    BranchToggled: ($, { branchId }) => {
      const resolved = Option.getOrUndefined(
        resolveNav([kitMenuSpace()], pageRefOf($.props.route))
      );

      if (resolved === undefined) {
        return $.model;
      }

      const state: ShellBranchState = {
        closedIds: $.model.branchClosedIds,
        openIds: $.model.branchOpenIds,
      };

      const expanded = isBranchExpanded(resolved, branchId, state);

      return expanded
        ? $.evolve({
            branchClosedIds: [...state.closedIds, branchId],
            branchOpenIds: without(branchId)(state.openIds),
          })
        : $.evolve({
            branchClosedIds: without(branchId)(state.closedIds),
            branchOpenIds: [...state.openIds, branchId],
          });
    },

    ClosedOverSidebar: ($) =>
      $.evolve({ sidebarOverOpen: false }).run(
        FocusById.make({ id: "shell-sidebar-toggle" })
      ),

    ClosedRailStack: ($) => $.evolve({ railStackOpenId: null }),

    ClosedSearch: ($) =>
      $.evolve({ searchOpen: false }).run(
        FocusById.make({ id: $.model.searchTriggerId })
      ),

    ClosedSheetMenu: ($) =>
      $.evolve({ menuSheetOpen: false }).run(
        FocusById.make({ id: "phone-menu-trigger" })
      ),

    ClosedWorkspaceSwitcher: ($) =>
      $.evolve({ switcherOpen: false }).run(
        FocusById.make({ id: "phone-menu-trigger" })
      ),

    LookPicked: ($, { value }) => {
      writeLook(value);

      return $.evolve({ look: value });
    },

    LookToggled: ($, { open }) => $.evolve({ lookOpen: open }),

    Navigated: ($, { page }) =>
      $.evolve(closedOverlays).run(pushForKitPage(page)),

    OpenedRailStack: ($, { branchId }) =>
      $.evolve({ railStackOpenId: branchId, switcherOpen: false }),

    OpenedSearch: ($) => {
      const triggerId =
        shellModeFor(modeInputOf($.model, $.reads.device, $.reads.settings)) ===
        "bar"
          ? "phone-menu-trigger"
          : "shell-search-trigger";

      return $.evolve({
        menuSheetOpen: false,
        searchOpen: true,
        searchQuery: "",
        searchTriggerId: triggerId,
      });
    },

    OpenedWorkspaceSwitcher: ($) =>
      $.evolve({ menuSheetOpen: false, switcherOpen: true }),

    RouteChanged: ($, { route }) => $.evolve({ route, ...closedOverlays }),

    SearchActivated: ($, item) => {
      if (item.page === null) {
        return $.evolve(closedOverlays);
      }

      return $.evolve(closedOverlays).run(pushForKitPage(item.page));
    },

    SearchQueryUpdated: ($, { value }) => $.evolve({ searchQuery: value }),

    SheetMenuToggled: ($) =>
      $.evolve({ menuSheetOpen: !$.model.menuSheetOpen }),

    SidebarToggled: ($) => {
      const mode = shellModeFor(
        modeInputOf($.model, $.reads.device, $.reads.settings)
      );

      if (mode === "open") {
        return $.run(UpdatePreferences.make({ sidebarClosed: true }));
      }

      if (mode === "rail") {
        if (
          $.reads.device.viewportWidth >= 1024 &&
          $.reads.device.viewportHeight >= 480
        ) {
          return $.run(UpdatePreferences.make({ sidebarClosed: false }));
        }

        const opened = $.evolve({ sidebarOverOpen: true });

        return $.reads.device.reducedMotion
          ? opened
          : opened.viewTransition(["sidebar-over"]);
      }

      if (mode === "over") {
        const step = $.evolve({ sidebarOverOpen: false }).run(
          FocusById.make({ id: "shell-sidebar-toggle" })
        );

        return $.reads.device.reducedMotion
          ? step
          : step.viewTransition(["sidebar-over"]);
      }

      return $.model;
    },
  },
  view: (h, model) => {
    const shellMode = shellModeFor(
      modeInputOf(model, h.reads.device, h.reads.settings)
    );

    const space = kitMenuSpace();
    const ref = pageRefOf(model.route);

    const resolved = Option.getOrElse(resolveNav([space], ref), () =>
      Option.getOrThrow(resolveNav([space], "overview"))
    );

    const branchState: ShellBranchState = {
      closedIds: model.branchClosedIds,
      openIds: model.branchOpenIds,
    };

    const shellOptions = shellOptionsFor(
      {
        body: KitBody(h, {
          key: "kit-body",
          onEmit: {
            LookOpenChanged: ({ open }) =>
              GalleryMessageSchema.LookToggled({ open }),
            LookPicked: ({ value }) =>
              GalleryMessageSchema.LookPicked({ value }),
          },
          props: {
            look:
              shellMode === "bar"
                ? null
                : { open: model.lookOpen, value: model.look },
            route: model.route,
          },
        }),
        compact: isCompactRail(
          modeInputOf(model, h.reads.device, h.reads.settings)
        ),
        escapeMessage: escapeMessageFor(model, shellMode),
        insetBottom: h.reads.device.insetBottom,
        keyboardOpen: h.reads.device.keyboardVisible,
        menuSheetOpen: model.menuSheetOpen,
        railStackOpenId: model.railStackOpenId,
        searchOpen: model.searchOpen,
        searchQuery: model.searchQuery,
        searchTriggerId: model.searchTriggerId,
        switcherOpen: model.switcherOpen,
        touchTargets:
          h.reads.device.viewportNative ||
          h.reads.device.viewportCoarse ||
          h.reads.device.viewportWidth < 1024,
        viewportNative: h.reads.device.viewportNative,
        mode: shellMode,
      },
      resolved,
      branchState,
      shellMessages
    );

    const lookSheet =
      shellMode === "bar" && model.lookOpen
        ? SheetDialog(h, {
            edgeToEdge: h.reads.device.viewportNative,
            insetBottom: h.reads.device.insetBottom,
            label: "Look",
            onCancel: GalleryMessageSchema.LookToggled({ open: false }),
            open: true,
          }).children(
            SheetHeader(h, {
              label: "Look",
              onClose: GalleryMessageSchema.LookToggled({ open: false }),
            }),
            LookPanel(h, {
              onPicked: (value) => GalleryMessageSchema.LookPicked({ value }),
              value: model.look,
            })
          )
        : null;

    return h.div
      .class("relative h-full w-full")
      .children(Shell(h, shellOptions), lookSheet);
  },
});

export const Gallery = GalleryNoDeps.pipe(
  Component.provide([Device, Settings])
);
