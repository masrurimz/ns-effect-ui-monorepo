import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import { Html } from "effect/ui/html";

import {
  Device,
  FocusById,
  SetSidebarClosed,
  shellModeFor,
  watchKeyboardShortcuts,
  watchSidebarPreference,
} from "../../shared/device/index.ts";
import { ScrollView } from "../../shared/ui/blocks/index.ts";
import { resolveNav } from "../navigation/nav-model.ts";
import type { ShellBranchState } from "../navigation/shell-view.ts";
import {
  initialSearchIndex,
  isBranchExpanded,
  moveSearchIndex,
  searchItemsMatching,
} from "../navigation/shell-view.ts";
import { pageOf, spaces } from "../navigation/spaces.ts";
import {
  AppShellEventsSchema,
  AppShellMessageSchema,
  AppShellModelSchema,
  AppShellPropsSchema,
} from "./app-shell-schema.ts";
import {
  closedOverlays,
  modeInputOf,
  searchGroupsOf,
  shellElementFor,
} from "./shell-build.ts";

const without = (id: string) => (ids: readonly string[]) =>
  Arr.filter(ids, (hidden) => hidden !== id);

export const AppShell = Html.component({
  events: AppShellEventsSchema,
  message: AppShellMessageSchema,
  model: AppShellModelSchema,
  name: "AppShell",
  props: AppShellPropsSchema,
  reads: { device: Device },
  slots: ["page"],
}).make({
  init: () => ({
    branchClosedIds: [],
    branchOpenIds: [],
    menuSheetOpen: false,
    railStackOpenId: null,
    searchActiveIndex: -1,
    searchOpen: false,
    searchQuery: "",
    searchTriggerId: "",
    sidebarClosed: false,
    sidebarOverOpen: false,
    switcherOpen: false,
  }),
  onPropsChange: (props, previous) =>
    props.route === previous.route &&
    props.workspaceCycle === previous.workspaceCycle
      ? undefined
      : AppShellMessageSchema.RouteChanged(),
  subscriptions: () => [
    watchSidebarPreference((closed) =>
      AppShellMessageSchema.SidebarClosedChanged({ closed })
    ),
    watchKeyboardShortcuts((key) =>
      key === "k"
        ? AppShellMessageSchema.OpenedSearch({ triggerId: "" })
        : AppShellMessageSchema.SidebarToggled()
    ),
  ],
  update: {
    BranchToggled: ($, { branchId }) => {
      const resolved = Option.getOrUndefined(
        resolveNav(spaces, pageOf($.props.route._tag))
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

      return shellModeFor(modeInputOf($.model, $.reads.device)) === "bar"
        ? step.run(FocusById.make({ id: "phone-menu-trigger" }))
        : step;
    },

    Navigated: ($, { page }) =>
      $.evolve(closedOverlays).emit(
        AppShellEventsSchema.Navigated({ page, travel: true })
      ),

    NewTaskRequested: ($) => {
      const step = $.evolve({ searchOpen: false });

      return Predicate.isTagged("NewTask")($.props.route)
        ? step
        : step.emit(AppShellEventsSchema.RequestedNewTask());
    },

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
        shellModeFor(modeInputOf($.model, $.reads.device)) === "bar"
          ? "phone-search-trigger"
          : "shell-search-trigger";

      const count = searchItemsMatching(searchGroupsOf($.props), "").length;

      return $.evolve({
        searchActiveIndex: initialSearchIndex(count),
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
        const step = $.evolve(closedOverlays);

        return Predicate.isTagged("NewTask")($.props.route)
          ? step
          : step.emit(AppShellEventsSchema.RequestedNewTask());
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
            AppShellEventsSchema.Navigated({ page: item.page, travel: false })
          );
    },

    SearchMoved: ($, { delta }) => {
      const count = searchItemsMatching(
        searchGroupsOf($.props),
        $.model.searchQuery
      ).length;

      return $.evolve({
        searchActiveIndex: moveSearchIndex(
          $.model.searchActiveIndex,
          count,
          delta
        ),
      });
    },

    SearchQueryUpdated: ($, { value }) => {
      const count = searchItemsMatching(searchGroupsOf($.props), value).length;

      return $.evolve({
        searchActiveIndex: initialSearchIndex(count),
        searchQuery: value,
      });
    },

    SheetMenuToggled: ($) =>
      $.evolve({ menuSheetOpen: !$.model.menuSheetOpen }),

    SidebarClosedChanged: ($, { closed }) => {
      const input = modeInputOf($.model, $.reads.device);
      const before = shellModeFor(input);
      const after = shellModeFor({ ...input, sidebarClosed: closed });
      const step = $.evolve({ sidebarClosed: closed });

      return before === after || $.reads.device.reducedMotion
        ? step
        : step.viewTransition(["sidebar-toggle"]);
    },

    SidebarToggled: ($) => {
      if (!$.props.shown) {
        return $.model;
      }

      const mode = shellModeFor(modeInputOf($.model, $.reads.device));

      if (mode === "open") {
        return $.run(SetSidebarClosed.make({ closed: true }));
      }

      if (mode === "rail") {
        if (
          $.reads.device.viewportWidth >= 1024 &&
          $.reads.device.viewportHeight >= 480
        ) {
          return $.run(SetSidebarClosed.make({ closed: false }));
        }

        const opened = $.evolve({ sidebarOverOpen: true });

        return $.reads.device.reducedMotion
          ? opened
          : opened.viewTransition(["sidebar-over"]);
      }

      if (mode === "over") {
        return $.reads.device.reducedMotion
          ? $.evolve({ sidebarOverOpen: false })
          : $.evolve({ sidebarOverOpen: false }).viewTransition([
              "sidebar-over",
            ]);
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

    return shellElementFor(h, model, h.props, h.reads.device, h.slots.page);
  },
});
