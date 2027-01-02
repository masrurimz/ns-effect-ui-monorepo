import * as Layer from "effect/Layer";

import { ResendVerification } from "./features/resend-verification/index.ts";
import { AcceptInvite, InvitePreviewQuery } from "./pages/invite/index.ts";
import {
  InviteMember,
  RetryMembers,
  RevokeInvite,
} from "./pages/members/index.ts";
import { ResetPassword } from "./pages/reset-password/index.ts";
import {
  CreateTaskCommand,
  DeleteTaskCommand,
  FlushThenSignOut,
  FlushThenSwitch,
  RefreshTasksCommand,
  ToggleTaskCommand,
  UpdateTaskCommand,
} from "./pages/tasks/index.ts";
import { VerifyEmail } from "./pages/verify-email/index.ts";
import {
  AccessClient,
  ChangePassword,
  DeleteFileCommand,
  DownloadFileRpcCommand,
  FilesQuery,
  UploadFileCommand,
  CreateInvoiceCommand,
  DecideInvoiceCommand,
  InvoicesQuery,
  MoneySummaryQuery,
  PasswordStatusQuery,
  RefreshProjectTasksCommand,
  RefreshProjectsCommand,
  RetryAlerts,
  RetryTeam,
  RetryFiles,
  RetryInvoices,
  RetryMoneySummary,
  RevokeOtherSessions,
  RevokeSession,
  SessionsQuery,
  AddTeamMemberCommand,
  SetTeamRoleCommand,
  RemoveTeamMemberCommand,
  InviteTeamMemberCommand,
  DownloadFile,
  AlertsQuery,
  ArchiveProjectCommand,
  CreateProjectCommand,
  MembersQuery,
  PendingInvitesQuery,
  ProjectsQuery,
  RequestPasswordReset,
  RetryWorkspaces,
  RetryWorkspaceView,
  SetAlertPrefs,
  SwitchWorkspace,
  TasksQuery,
  TeamQuery,
  UpdateProjectCommand,
  UpdateWorkspace,
  WorkspacesQuery,
  WorkspaceViewQuery,
} from "./shared/api/index.ts";
import {
  Authenticate,
  CurrentUserQuery,
  RefreshCurrentUser,
  RequestCode,
  SecurityClient,
  SessionQuery,
  SetName,
  SignInWithCode,
  SignOut,
} from "./shared/auth/index.ts";
import {
  FocusById,
  ScrollShellTop,
  TriggerHaptic,
  UpdatePreferences,
} from "./shared/device/index.ts";

export { APP_TITLE } from "./shared/ui/blocks/index.ts";

export {
  MeasureChartWidth,
  ReadChartColors,
} from "./shared/ui/blocks/chart/chart.ts";

export { WheelScroll } from "./shared/ui/wheel.ts";

export { TriggerHaptic } from "./shared/device/haptic.ts";

export { Preferences } from "./shared/device/index.ts";

export { Device, Settings } from "./shared/device/index.ts";

export {
  FocusById,
  UpdatePreferences,
  isCompactRail,
  shellModeFor,
} from "./shared/device/index.ts";

export type {
  Appearance,
  DeviceModel,
  PreferencesModel,
  ShellMode,
  ShellModeInput,
} from "./shared/device/index.ts";

export { Viewport } from "./shared/device/viewport.ts";

export type { ViewportState } from "./shared/device/viewport.ts";

export { Insets } from "./shared/device/insets.ts";

export type { WindowInsetsState } from "./shared/device/insets.ts";

export {
  Keyboard,
  keyboardLayerWeb,
  testKeyboard,
} from "./shared/device/keyboard.ts";

export type { KeyboardState } from "./shared/device/keyboard.ts";

export { ApiBaseUrl, normalizeApiBaseUrl } from "./shared/api/api-base-url.ts";

export { ApiClient } from "./shared/api/api-client.ts";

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
  AlertsQuery,
  AlertsTag,
  badgesForAlerts,
  MembersQuery,
  PendingInvitesQuery,
  SetAlertPrefs,
  SwitchWorkspace,
  TasksQuery,
  TasksTag,
  UpdateWorkspace,
  WorkspacesQuery,
  WorkspaceTag,
  WorkspaceViewQuery,
  RetryWorkspaces,
  ArchiveProjectCommand,
  CreateProjectCommand,
  ProjectsQuery,
  TeamQuery,
  UpdateProjectCommand,
} from "./shared/api/index.ts";

export type { ShellBadgeCounts } from "./shared/api/index.ts";

export { InvitePreviewQuery } from "./pages/invite/index.ts";

export { CreateTaskCommand } from "./pages/tasks/index.ts";

export { ToggleTaskCommand } from "./pages/tasks/index.ts";

export { UpdateTaskCommand } from "./pages/tasks/index.ts";

export { DeleteTaskCommand } from "./pages/tasks/index.ts";

export { RefreshTasksCommand } from "./pages/tasks/index.ts";

export { initialTasks, PrioritySchema, TaskSchema } from "@ns-effect-ui/domain";

export type { Priority, Task } from "@ns-effect-ui/domain";

export { App } from "./app/app.ts";

export { AppMessageSchema, AppModelSchema } from "./app/app-schema.ts";

export { AppRoute } from "./shared/routes/index.ts";

export type { AppMessage, AppModel } from "./app/app-schema.ts";

const sharedDomainLayers = Layer.mergeAll(
  TriggerHaptic.layer,
  FocusById.layer,
  ScrollShellTop.layer,
  UpdatePreferences.layer,
  SessionQuery.layer,
  TasksQuery.layer,
  AlertsQuery.layer,
  SetAlertPrefs.layer,
  UpdateWorkspace.layer,
  ProjectsQuery.layer,
  TeamQuery.layer,
  CreateProjectCommand.layer,
  UpdateProjectCommand.layer,
  ArchiveProjectCommand.layer,
  WorkspacesQuery.layer,
  RetryTeam.layer,
  RetryAlerts.layer,
  RetryWorkspaces.layer,
  RetryWorkspaceView.layer,
  WorkspaceViewQuery.layer,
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
  VerifyEmail.layer,
  InvitePreviewQuery.layer,
  InviteMember.layer,
  RetryMembers.layer,
  RevokeInvite.layer,
  AcceptInvite.layer,
  CurrentUserQuery.layer,
  CreateTaskCommand.layer,
  ToggleTaskCommand.layer,
  UpdateTaskCommand.layer,
  DeleteTaskCommand.layer,
  RefreshTasksCommand.layer,
  ChangePassword.layer,
  DeleteFileCommand.layer,
  DownloadFileRpcCommand.layer,
  FilesQuery.layer,
  UploadFileCommand.layer,
  CreateInvoiceCommand.layer,
  DecideInvoiceCommand.layer,
  InvoicesQuery.layer,
  MoneySummaryQuery.layer,
  PasswordStatusQuery.layer,
  RefreshProjectTasksCommand.layer,
  RefreshProjectsCommand.layer,
  RetryFiles.layer,
  RetryInvoices.layer,
  RetryMoneySummary.layer,
  RevokeOtherSessions.layer,
  RevokeSession.layer,
  SessionsQuery.layer,
  AddTeamMemberCommand.layer,
  SetTeamRoleCommand.layer,
  RemoveTeamMemberCommand.layer,
  InviteTeamMemberCommand.layer,
  DownloadFile.layer.pipe(Layer.provide(DownloadFileRpcCommand.layer))
);

/** Every query and command of the app, without the clients that reach a server. */
export const AppFeaturesLayer = Layer.mergeAll(
  sharedDomainLayers,
  FlushThenSwitch.layer.pipe(Layer.provide(sharedDomainLayers)),
  FlushThenSignOut.layer.pipe(Layer.provide(sharedDomainLayers))
);

export const SharedDomainLayer = AppFeaturesLayer.pipe(
  Layer.provideMerge(Layer.merge(AccessClient.layer, SecurityClient.layer))
);
