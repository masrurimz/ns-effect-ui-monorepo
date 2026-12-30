import * as Layer from "effect/Layer";

import { ResendVerification } from "./features/resend-verification/index.ts";
import { RequestPasswordReset } from "./pages/forgot-password/index.ts";
import { AcceptInvite, InvitePreviewQuery } from "./pages/invite/index.ts";
import { InviteMember, RevokeInvite } from "./pages/members/index.ts";
import { ResetPassword } from "./pages/reset-password/index.ts";
import {
  CreateTaskCommand,
  DeleteTaskCommand,
  FlushThenSignOut,
  FlushThenSwitch,
  RefreshTasksCommand,
  ToggleTaskCommand,
} from "./pages/tasks/index.ts";
import { VerifyEmailQuery } from "./pages/verify-email/index.ts";
import {
  AccessClient,
  MembersQuery,
  PendingInvitesQuery,
  SwitchWorkspace,
  TasksQuery,
  WorkspacesQuery,
} from "./shared/api/index.ts";
import {
  Authenticate,
  CurrentUserQuery,
  RefreshCurrentUser,
  RequestCode,
  SessionQuery,
  SetName,
  SignInWithCode,
  SignOut,
} from "./shared/auth/index.ts";
import {
  FetchSnapshot,
  FocusById,
  ScrollShellTop,
  SetSidebarClosed,
  TriggerHaptic,
} from "./shared/device/index.ts";

export { APP_TITLE } from "./shared/ui/blocks/index.ts";

export {
  MeasureChartWidth,
  ReadChartColors,
} from "./shared/ui/blocks/chart/chart.ts";

export { FetchSnapshot } from "./shared/device/snapshot.ts";

export { TriggerHaptic } from "./shared/device/haptic.ts";

export { SidebarPreference } from "./shared/device/sidebar-preference.ts";

export { Viewport } from "./shared/device/viewport.ts";

export type { ViewportState } from "./shared/device/viewport.ts";

export { Insets } from "./shared/device/insets.ts";

export type { WindowInsetsState } from "./shared/device/insets.ts";

export {
  Keyboard,
  keyboardLayerWeb,
  makeTestKeyboard,
} from "./shared/device/keyboard.ts";

export type { KeyboardState } from "./shared/device/keyboard.ts";

export { ApiBaseUrl, normalizeApiBaseUrl } from "./shared/api/api-base-url.ts";

export { ApiClient } from "./shared/api/api-client.ts";

export type { TasksRpcClient } from "./shared/api/api-client.ts";

export { AuthClient } from "./shared/auth/auth-client.ts";

export type {
  AuthClientService,
  AuthCredentials,
  CodeSignInInput,
  CodeSignInResult,
  SignUpCredentials,
} from "./shared/auth/auth-client.ts";

export {
  AuthFailure,
  AuthFailureReasonSchema,
} from "./shared/auth/auth-failure.ts";

export type { AuthFailureReason } from "./shared/auth/auth-failure.ts";

export { decodeStoredToken, TokenStore } from "./shared/auth/token-store.ts";

export type { TokenStoreService } from "./shared/auth/token-store.ts";

export { Authenticate } from "./shared/auth/index.ts";

export { RequestCode } from "./shared/auth/index.ts";

export { SetName } from "./shared/auth/index.ts";

export { SignInWithCode } from "./shared/auth/index.ts";

export { SessionQuery } from "./shared/auth/index.ts";

export {
  AccessApiFailure,
  AccessClient,
  MembersQuery,
  PendingInvitesQuery,
  SwitchWorkspace,
  TasksQuery,
  TasksTag,
  WorkspacesQuery,
} from "./shared/api/index.ts";

export { InvitePreviewQuery } from "./pages/invite/index.ts";

export { CreateTaskCommand } from "./pages/tasks/index.ts";

export { ToggleTaskCommand } from "./pages/tasks/index.ts";

export { DeleteTaskCommand } from "./pages/tasks/index.ts";

export { RefreshTasksCommand } from "./pages/tasks/index.ts";

export type { Snapshot } from "./shared/device/snapshot.ts";

export { initialTasks, PrioritySchema, TaskSchema } from "@ns-effect-ui/domain";

export type { Priority, Task } from "@ns-effect-ui/domain";

export { App } from "./app/app.ts";

export { AppMessageSchema, AppModelSchema } from "./app/app-schema.ts";

export { AppRoute } from "./app/routes.ts";

export type { AppMessage, AppModel } from "./app/app-schema.ts";

const sharedDomainLayers = Layer.mergeAll(
  FetchSnapshot.layer,
  TriggerHaptic.layer,
  FocusById.layer,
  ScrollShellTop.layer,
  SetSidebarClosed.layer,
  SessionQuery.layer,
  TasksQuery.layer,
  WorkspacesQuery.layer,
  MembersQuery.layer,
  PendingInvitesQuery.layer,
  SwitchWorkspace.layer,
  Authenticate.layer,
  RequestCode.layer,
  SignInWithCode.layer,
  SetName.layer,
  RequestPasswordReset.layer,
  ResetPassword.layer,
  ResendVerification.layer,
  SignOut.layer,
  RefreshCurrentUser.layer,
  VerifyEmailQuery.layer,
  InvitePreviewQuery.layer,
  InviteMember.layer,
  RevokeInvite.layer,
  AcceptInvite.layer,
  CurrentUserQuery.layer,
  CreateTaskCommand.layer,
  ToggleTaskCommand.layer,
  DeleteTaskCommand.layer,
  RefreshTasksCommand.layer
);

export const SharedDomainLayer = Layer.mergeAll(
  sharedDomainLayers,
  FlushThenSwitch.layer.pipe(Layer.provide(sharedDomainLayers)),
  FlushThenSignOut.layer.pipe(Layer.provide(sharedDomainLayers))
).pipe(Layer.provideMerge(AccessClient.layer));
