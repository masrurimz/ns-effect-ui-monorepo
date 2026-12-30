import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

import { AppPageSchema } from "../navigation/spaces.ts";
import { AppRoute } from "../routes.ts";

export const AppShellModelSchema = Schema.Struct({
  branchClosedIds: Schema.Array(Schema.String),
  branchOpenIds: Schema.Array(Schema.String),
  menuSheetOpen: Schema.Boolean,
  railStackOpenId: Schema.NullOr(Schema.String),
  searchActiveIndex: Schema.Finite,
  searchOpen: Schema.Boolean,
  searchQuery: Schema.String,
  searchTriggerId: Schema.String,
  sidebarClosed: Schema.Boolean,
  sidebarOverOpen: Schema.Boolean,
  switcherOpen: Schema.Boolean,
});

export type AppShellModel = typeof AppShellModelSchema.Type;

export const AppShellPropsSchema = Schema.Struct({
  hapticsEnabled: Schema.Boolean,
  route: AppRoute,
  shown: Schema.Boolean,
  user: Schema.Struct({
    email: Schema.String,
    initials: Schema.String,
    name: Schema.String,
    unverified: Schema.Boolean,
  }),
  workspaceCycle: Schema.Finite,
  workspaceFailed: Schema.Boolean,
  workspaces: Schema.NullOr(
    Schema.Array(
      Schema.Struct({
        current: Schema.Boolean,
        hue: Schema.Literals([
          "hue-blue",
          "hue-honey",
          "hue-indigo",
          "hue-plum",
          "hue-slate",
          "hue-violet",
        ]),
        name: Schema.String,
        role: Schema.String,
        tenantId: Schema.String,
      })
    )
  ),
});

export type AppShellProps = typeof AppShellPropsSchema.Type;

export const AppShellMessageSchema = UiSchema.TaggedEnum({
  BranchToggled: { branchId: Schema.String },
  ClosedOverSidebar: {},
  ClosedRailStack: {},
  ClosedSearch: {},
  ClosedSheetMenu: {},
  ClosedWorkspaceSwitcher: {},
  Navigated: { page: AppPageSchema },
  NewTaskRequested: {},
  OpenedRailStack: { branchId: Schema.String },
  OpenedSearch: { triggerId: Schema.String },
  OpenedWorkspaceSwitcher: {},
  RouteChanged: {},
  SearchActivated: {
    href: Schema.NullOr(Schema.String),
    id: Schema.String,
    kind: Schema.Literals(["new-task", "page", "sign-out", "workspace"]),
    label: Schema.String,
    page: Schema.NullOr(AppPageSchema),
    tenantId: Schema.NullOr(Schema.String),
  },
  SearchMoved: { delta: Schema.Finite },
  SearchQueryUpdated: { value: Schema.String },
  SheetMenuToggled: {},
  SidebarClosedChanged: { closed: Schema.Boolean },
  SidebarToggled: {},
  SwitchWorkspaceRequested: { tenantId: Schema.String },
});

export type AppShellMessage = typeof AppShellMessageSchema.Type;

export const AppShellEventsSchema = UiSchema.TaggedEnum({
  Navigated: { page: AppPageSchema, travel: Schema.Boolean },
  RequestedNewTask: {},
  RequestedSignOut: {},
  RequestedSwitchWorkspace: { tenantId: Schema.String },
});
