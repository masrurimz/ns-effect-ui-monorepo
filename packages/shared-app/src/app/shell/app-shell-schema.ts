import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

import { hueClasses } from "../../shared/lib/hue.ts";
import { AppRoute } from "../../shared/routes/index.ts";
import { AppPageSchema } from "../navigation/spaces.ts";

export const AppShellModelSchema = Schema.Struct({
  branchClosedIds: Schema.Array(Schema.String),
  branchOpenIds: Schema.Array(Schema.String),
  menuSheetOpen: Schema.Boolean,
  railStackOpenId: Schema.NullOr(Schema.String),
  searchOpen: Schema.Boolean,
  searchQuery: Schema.String,
  searchTriggerId: Schema.String,
  sidebarOverOpen: Schema.Boolean,
  switcherOpen: Schema.Boolean,
});

export type AppShellModel = typeof AppShellModelSchema.Type;

const HueClassSchema = Schema.Literals(hueClasses);

export const AppShellPropsSchema = Schema.Struct({
  badges: Schema.Struct({
    invitesWaiting: Schema.Finite,
    openTasks: Schema.Finite,
  }),
  can: Schema.Struct({
    createInvoice: Schema.Boolean,
    createProject: Schema.Boolean,
    invite: Schema.Boolean,
  }),
  projects: Schema.Array(
    Schema.Struct({
      canMoney: Schema.Boolean,
      hue: HueClassSchema,
      id: Schema.String,
      invoicesWaiting: Schema.Finite,
      name: Schema.String,
      note: Schema.String,
    })
  ),
  route: AppRoute,
  shown: Schema.Boolean,
  user: Schema.Struct({
    email: Schema.String,
    initials: Schema.String,
    name: Schema.String,
    unverified: Schema.Boolean,
  }),
  workspaceFailed: Schema.Boolean,
  workspaces: Schema.NullOr(
    Schema.Array(
      Schema.Struct({
        current: Schema.Boolean,
        hue: HueClassSchema,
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
  Navigated: {
    page: AppPageSchema,
    projectId: Schema.optional(Schema.String),
  },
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
    projectId: Schema.optional(Schema.String),
    tenantId: Schema.NullOr(Schema.String),
  },
  SearchQueryUpdated: { value: Schema.String },
  SheetMenuToggled: {},
  SidebarToggled: {},
  SwitchWorkspaceRequested: { tenantId: Schema.String },
});

export type AppShellMessage = typeof AppShellMessageSchema.Type;

export const AppShellEventsSchema = UiSchema.TaggedEnum({
  Navigated: {
    page: AppPageSchema,
    projectId: Schema.optional(Schema.String),
    travel: Schema.Boolean,
  },
  RequestedNewTask: {},
  RequestedSignOut: {},
  RequestedSwitchWorkspace: { tenantId: Schema.String },
});
