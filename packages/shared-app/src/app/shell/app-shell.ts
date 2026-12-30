import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import { Html, HtmlSubscription } from "effect/ui/html";

import {
  Device,
  FocusById,
  Settings,
  UpdatePreferences,
  shellModeFor,
} from "../../shared/device/index.ts";
import { ScrollView } from "../../shared/ui/blocks/index.ts";
import { resolveNav } from "../navigation/nav-model.ts";
import type { ShellBranchState } from "../navigation/shell-view.ts";
import { isBranchExpanded } from "../navigation/shell-view.ts";
import { menuPageOf, projectIdOf } from "../navigation/spaces.ts";
import {
  AppShellEventsSchema,
  AppShellMessageSchema,
  AppShellModelSchema,
  AppShellPropsSchema,
} from "./app-shell-schema.ts";
import {
  closedOverlays,
  modeInputOf,
  navSpacesOf,
  shellElementFor,
} from "./shell-build.ts";

const without = (id: string) => (ids: readonly string[]) =>
  Arr.filter(ids, (hidden) => hidden !== id);

const shortcut = { mod: true, shift: false, whileTyping: true };

const openSearch = AppShellMessageSchema.OpenedSearch({ triggerId: "" });

const toggleSidebar = AppShellMessageSchema.SidebarToggled();

const shellShortcuts = [
  { ...shortcut, key: "k", message: openSearch },
  { ...shortcut, key: "K", message: openSearch },
  { ...shortcut, key: "b", message: toggleSidebar },
  { ...shortcut, key: "B", message: toggleSidebar },
];

export const AppShell = Html.component({
  events: AppShellEventsSchema,
  message: AppShellMessageSchema,
  model: AppShellModelSchema,
  name: "AppShell",
  props: AppShellPropsSchema,
  reads: { device: Device, settings: Settings },
  slots: ["page"],
}).make({
  init: () => ({
    branchClosedIds: [],
    branchOpenIds: [],
    menuSheetOpen: false,
    railStackOpenId: null,
    searchOpen: false,
    searchQuery: "",
    searchTriggerId: "",
    sidebarOverOpen: false,
    switcherOpen: false,
  }),
  onPropsChange: (props, previous) =>
    props.route === previous.route
      ? undefined
      : AppShellMessageSchema.RouteChanged(),
  subscriptions: ({ props }) =>
    props.shown ? [HtmlSubscription.shortcuts(shellShortcuts)] : [],
  update: {
    BranchToggled: ($, { branchId }) => {
      const resolved = Option.getOrUndefined(
        resolveNav(
          navSpacesOf($.props),
          menuPageOf($.props.route) ?? "Home",
          projectIdOf($.props.route)
        )
      );

      if (resolved === undefined) {
        return $.model;
      }

      const state: ShellBranchState = {
        closedIds: $.model.branchClosedIds,
        openIds: $.model.branchOpenIds,
      };

      return isBranchExpanded(resolved, branchId, state)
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

    ClosedWorkspaceSwitcher: ($) => {
      const step = $.evolve({ switcherOpen: false });

      return shellModeFor(
        modeInputOf($.model, $.reads.device, $.reads.settings)
      ) === "bar"
        ? step.run(FocusById.make({ id: "phone-menu-trigger" }))
        : step;
    },

    Navigated: ($, { page, projectId }) =>
      $.evolve(closedOverlays).emit(
        AppShellEventsSchema.Navigated({ page, projectId, travel: true })
      ),

    NewTaskRequested: ($) =>
      $.evolve({ searchOpen: false }).emit(
        AppShellEventsSchema.RequestedNewTask()
      ),

    OpenedRailStack: ($, { branchId }) =>
      $.evolve({
        railStackOpenId: branchId,
        switcherOpen: false,
      }),

    OpenedSearch: ($) => {
      if (!$.props.shown) {
        return $.model;
      }

      const triggerId =
        shellModeFor(modeInputOf($.model, $.reads.device, $.reads.settings)) ===
        "bar"
          ? "phone-search-trigger"
          : "shell-search-trigger";

      return $.evolve({
        searchOpen: true,
        searchQuery: "",
        searchTriggerId: triggerId,
      });
    },

    OpenedWorkspaceSwitcher: ($) =>
      $.evolve({ menuSheetOpen: false, switcherOpen: true }),

    RouteChanged: ($) => $.evolve(closedOverlays),

    SearchActivated: ($, item) => {
      if (item.kind === "new-task") {
        return $.evolve(closedOverlays).emit(
          AppShellEventsSchema.RequestedNewTask()
        );
      }

      if (item.kind === "sign-out") {
        return $.evolve(closedOverlays).emit(
          AppShellEventsSchema.RequestedSignOut()
        );
      }

      if (item.kind === "workspace" && item.tenantId !== null) {
        return $.evolve(closedOverlays).emit(
          AppShellEventsSchema.RequestedSwitchWorkspace({
            tenantId: item.tenantId,
          })
        );
      }

      const step = $.evolve(closedOverlays);

      return item.page === null
        ? step
        : step.emit(
            AppShellEventsSchema.Navigated({
              page: item.page,
              projectId: item.projectId,
              travel: false,
            })
          );
    },

    SearchQueryUpdated: ($, { value }) => $.evolve({ searchQuery: value }),

    SheetMenuToggled: ($) =>
      $.evolve({ menuSheetOpen: !$.model.menuSheetOpen }),

    SidebarToggled: ($) => {
      if (!$.props.shown) {
        return $.model;
      }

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

    SwitchWorkspaceRequested: ($, { tenantId }) =>
      $.emit(AppShellEventsSchema.RequestedSwitchWorkspace({ tenantId })),
  },
  view: (h, model) => {
    if (!h.props.shown) {
      return ScrollView(h, {
        insetBottom: h.reads.device.insetBottom,
        insetTop: h.reads.device.insetTop,
      }).children(h.slots.page);
    }

    return shellElementFor(
      h,
      model,
      h.props,
      h.reads.device,
      h.reads.settings,
      h.slots.page
    );
  },
});
