import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

import { AppRoute } from "../shared/routes/index.ts";
import { AppPageSchema } from "./navigation/spaces.ts";

export const AppModelSchema = Schema.Struct({
  route: AppRoute,
  taskError: Schema.String,
  workspaceFailed: Schema.Boolean,
});

export type AppModel = typeof AppModelSchema.Type;

export const AppMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  ChangedRoute: { route: AppRoute },
  ClickedOpenMembers: {},
  ClosedProjectForm: {
    page: Schema.Literals([
      "ProjectMoneyInvoices",
      "ProjectOverview",
      "ProjectPlanBoard",
    ]),
    projectId: Schema.String,
  },
  ClosedTaskDetail: { view: Schema.String },
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  Navigated: {
    page: AppPageSchema,
    projectId: Schema.optional(Schema.String),
    travel: Schema.Boolean,
  },
  NewTaskRequested: {},
  OpenedTaskDetail: { id: Schema.String, view: Schema.String },
  WorkspaceSwitchFailed: {},
  WorkspaceSwitchRequested: { tenantId: Schema.String },
  WorkspaceSwitched: { deletedId: Schema.NullOr(Schema.String) },
  InviteAccepted: {},
  PasswordResetFinished: {},
  RequestedCloseComposer: {},
  RequestedReload: {},
  RequestedCloseInvite: {},
  RequestedForgotPassword: {},
  RequestedSignIn: {},
  RequestedSignOut: {},
  RequestedSignUp: {},
  UpdatedTask: {},
  ReturnedToSignIn: {},
  SignedOut: {},
});

export type AppMessage = typeof AppMessageSchema.Type;
