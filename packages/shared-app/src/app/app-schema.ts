import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";

import { AppPageSchema } from "./navigation/spaces.ts";
import { AppRoute } from "./routes.ts";

export const AppModelSchema = Schema.Struct({
  compactMode: Schema.Boolean,
  hapticsEnabled: Schema.Boolean,
  route: AppRoute,
  syncCycle: Schema.Finite,
  taskError: Schema.String,
  workspaceCycle: Schema.Finite,
  workspaceFailed: Schema.Boolean,
});

export type AppModel = typeof AppModelSchema.Type;

export const AppMessageSchema = UiSchema.TaggedEnum({
  Authenticated: {},
  ChangedRoute: { route: AppRoute },
  ClickedOpenMembers: {},
  ClickedSyncFeed: {},
  ClickedUndo: {},
  CreatedTask: {},
  DeletedTask: { id: Schema.String, title: Schema.String },
  FailedTask: { reason: Schema.String },
  Navigated: { page: AppPageSchema, travel: Schema.Boolean },
  NewTaskRequested: {},
  WorkspaceSwitchFailed: {},
  WorkspaceSwitchRequested: { tenantId: Schema.String },
  WorkspaceSwitched: {},
  InviteAccepted: {},
  PasswordResetFinished: {},
  RequestedCloseComposer: {},
  RequestedCloseInvite: {},
  RequestedForgotPassword: {},
  RequestedSignIn: {},
  RequestedSignOut: {},
  RequestedSignUp: {},
  ToggledCompactMode: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  UpdatedTask: {},
  ReturnedToSignIn: {},
  SignedOut: {},
});

export type AppMessage = typeof AppMessageSchema.Type;
