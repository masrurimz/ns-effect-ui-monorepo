import { TestPlatform } from "@effect/ui-nativescript/testing";
import type {
  MembersViewSchema,
  WaitingInviteSchema,
} from "@ns-effect-ui/contracts";
import { initialTasks } from "@ns-effect-ui/domain";
import type { Hue } from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Ref from "effect/Ref";
import { RouterStack } from "effect/ui";
import { TestGlobalEvents } from "effect/ui/html/testing";
import { TestHost } from "effect/ui/testing";

import { ResendVerification } from "../features/resend-verification/index.ts";
import { AcceptInvite, InvitePreviewQuery } from "../pages/invite/index.ts";
import { RevokeInvite } from "../pages/members/index.ts";
import { ResetPassword } from "../pages/reset-password/index.ts";
import {
  FlushThenSignOut,
  FlushThenSwitch,
  RefreshTasksCommand,
  ToggleTaskCommand,
} from "../pages/tasks/index.ts";
import { VerifyEmail } from "../pages/verify-email/index.ts";
import {
  ApiBaseUrl,
  AccessApiFailure,
  AccessClient,
  AlertsQuery,
  ApiClient,
  InvoicesQuery,
  MoneySummaryQuery,
  ProjectsQuery,
  PendingInvitesQuery,
  RequestPasswordReset,
  WorkspaceViewQuery,
  WorkspacesQuery,
} from "../shared/api/index.ts";
import {
  AuthFailure,
  CurrentUserQuery,
  NetworkReasonSchema,
  RefreshCurrentUser,
  RequestCode,
  SessionQuery,
  SetName,
  SignInWithCode,
  SignOut,
} from "../shared/auth/index.ts";
import {
  Insets,
  Preferences,
  ScrollShellTop,
  TriggerHaptic,
  UpdatePreferences,
} from "../shared/device/index.ts";
import { AppRoute } from "../shared/routes/index.ts";
import { invoiceSeed, testTasksHttp } from "../shared/testing/index.ts";
import {
  authenticateLayer,
  authClientLayer,
  createTaskLayerFor,
  deleteTaskLayerFor,
  focusLayerFor,
  inviteMemberLayerFor,
  membersQueryLayer,
  tasksQueryLayerFor,
  tokenStoreLayer,
  workspaceSwitchLayer,
} from "./app-test-factories.ts";
import { hapticsLog, keyboard, viewport } from "./app-test-helpers.ts";

const projectsOption = (
  options:
    | {
        readonly projects?: readonly {
          readonly can: {
            readonly archive: boolean;
            readonly invite: boolean;
            readonly money: boolean;
            readonly update: boolean;
          };
          readonly doneTasks: number;
          readonly endsOn: string | null;
          readonly hue: Hue | null;
          readonly id: string;
          readonly invoicesWaiting: number;
          readonly name: string;
          readonly note: string;
          readonly startsOn: string | null;
          readonly totalTasks: number;
        }[];
      }
    | undefined
) => options?.projects ?? [];

export const makeAppTestLayer = (options?: {
  readonly can?: {
    readonly createInvoice?: boolean;
    readonly createProject?: boolean;
    readonly invite?: boolean;
  };
  readonly confirmsByLink?: boolean;
  readonly focusLog?: string[];
  readonly garbleRpcReply?: (body: string) => boolean;
  readonly deleteLog?: string[];
  readonly delayCreateMs?: number;
  readonly delayDeleteMs?: number;
  readonly delayMembersMs?: number;
  readonly delaySwitchMs?: number;
  readonly delayTasksMs?: number;
  readonly delayWorkspacesMs?: number;
  readonly failDeletes?: boolean;
  readonly failAuthentication?: boolean;
  readonly failFirstInvite?: boolean;
  readonly failFirstRevoke?: boolean;
  readonly failFirstTasksFetch?: boolean;
  readonly failPasswordReset?: boolean;
  readonly initialUrl?: string;
  readonly inviteEmails?: string[];
  readonly members?: typeof MembersViewSchema.Type;
  readonly membersError?: AccessApiFailure;
  readonly pendingError?: AccessApiFailure;
  readonly pendingInvites?: readonly (typeof WaitingInviteSchema.Type)[];
  readonly failWorkspaceSwitch?: boolean;
  readonly sidebarClosed?: boolean;
  readonly staleTenantId?: string;
  readonly signUpNames?: string[];
  readonly projects?: readonly {
    readonly can: {
      readonly archive: boolean;
      readonly invite: boolean;
      readonly money: boolean;
      readonly update: boolean;
    };
    readonly doneTasks: number;
    readonly endsOn: string | null;
    readonly hue: Hue | null;
    readonly id: string;
    readonly invoicesWaiting: number;
    readonly name: string;
    readonly note: string;
    readonly startsOn: string | null;
    readonly totalTasks: number;
  }[];
  readonly tasksFetchLog?: string[];
  readonly testUserEmail?: string;
  readonly unverifiedUser?: boolean;
  readonly workspaces?: readonly {
    readonly hue: null;
    readonly tenantId: string;
    readonly name: string;
    readonly roleKey: string;
  }[];
  readonly workspacesByEmail?:
    | Readonly<
        Record<
          string,
          readonly {
            readonly hue: null;
            readonly tenantId: string;
            readonly name: string;
            readonly roleKey: string;
          }[]
        >
      >
    | undefined;
  readonly workspacesFailTimes?: number;
}) => {
  const platform = TestPlatform.layer({
    device: {
      isNative: true,
      model: "iPhone Duo",
      osVersion: "iOS 27",
      platform: "ios",
    },
    haptics: hapticsLog,
  });

  const tokenStore = tokenStoreLayer(options);

  const accessClient = AccessClient.layerTest({
    members: options?.members,
    membersError: options?.membersError,
    pendingError: options?.pendingError,
    pendingInvites: options?.pendingInvites,
    workspaces: options?.workspaces ?? [],
    workspacesByEmail: options?.workspacesByEmail,
    workspacesDelayMs: options?.delayWorkspacesMs,
    workspacesFailTimes: options?.workspacesFailTimes,
  }).pipe(Layer.provide(tokenStore));

  const apiClient = ApiClient.layer.pipe(
    Layer.provide(
      testTasksHttp(
        initialTasks,
        options?.workspaces ?? [],
        options?.garbleRpcReply,
        projectsOption(options)
      )
    ),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

  const authClient = authClientLayer(options);

  const domain = Layer.mergeAll(
    TriggerHaptic.layer,
    UpdatePreferences.layer,
    focusLayerFor(options),
    ScrollShellTop.layer,
    keyboard.layer,
    Insets.layerTest,
    SessionQuery.layer,
    AlertsQuery.layer,
    ProjectsQuery.layer,
    MoneySummaryQuery.toLayer(() =>
      Effect.succeed({
        budget: null,
        byMonth: [],
        bySupplier: [],
        canCreateInvoice: options?.can?.createInvoice === true,
        left: null,
        spent: 0,
        waiting: 12_400_000,
      })
    ),
    InvoicesQuery.toLayer(() =>
      Effect.succeed([invoiceSeed({ id: "inv-1", projectId: "p1" })])
    ),
    WorkspaceViewQuery.toLayer(() =>
      Effect.succeed({
        can: {
          createProject: options?.can?.createProject ?? true,
          update: true,
        },
        hue: null,
        name: "Workspace",
        tenantId: "tenant-1",
      })
    ),
    tasksQueryLayerFor(options),
    authenticateLayer(options),
    RequestCode.layer,
    SignInWithCode.layer,
    SetName.layer,
    options?.failPasswordReset === true
      ? RequestPasswordReset.toLayer(() =>
          Effect.fail(
            new AuthFailure({
              cause: "offline",
              reason: NetworkReasonSchema.make({ cause: "offline" }),
            })
          )
        )
      : RequestPasswordReset.layer,
    ResetPassword.layer,
    ResendVerification.layer,
    SignOut.layer,
    RefreshCurrentUser.layer,
    VerifyEmail.layer,
    InvitePreviewQuery.layer,
    WorkspacesQuery.layer,
    membersQueryLayer(options),
    PendingInvitesQuery.layer,
    workspaceSwitchLayer(options),
    inviteMemberLayerFor(options),
    options?.failFirstRevoke === true
      ? RevokeInvite.toLayer(
          Effect.gen(function* buildFailingRevoke() {
            const attempts = yield* Ref.make(0);

            return () =>
              Effect.gen(function* runRevoke() {
                const attempt = yield* Ref.updateAndGet(
                  attempts,
                  Num.increment
                );

                if (attempt === 1) {
                  return yield* new AccessApiFailure({
                    code: "forbidden",
                    message: "You are not allowed to do that.",
                  });
                }

                return true;
              });
          })
        )
      : RevokeInvite.layer,
    AcceptInvite.layer,
    CurrentUserQuery.layer,
    createTaskLayerFor(options),
    ToggleTaskCommand.layer,
    deleteTaskLayerFor(options),
    RefreshTasksCommand.layer
  ).pipe(
    Layer.provide(accessClient),
    Layer.provideMerge(apiClient),
    Layer.provide(authClient),
    Layer.provide(tokenStore),
    Layer.provideMerge(
      Preferences.layerTest({ sidebarClosed: options?.sidebarClosed ?? false })
    ),
    Layer.provideMerge(viewport.layer),
    Layer.provide(platform)
  );

  const withFlush = Layer.mergeAll(
    domain,
    FlushThenSwitch.layer.pipe(Layer.provide(domain)),
    FlushThenSignOut.layer.pipe(Layer.provide(domain))
  );

  return Layer.mergeAll(
    platform,
    withFlush.pipe(Layer.provideMerge(TestHost.layer())),
    TestGlobalEvents.layer,
    authClient.pipe(Layer.provide(tokenStore)),
    accessClient,
    tokenStore,
    RouterStack.layer({ routes: AppRoute, url: options?.initialUrl })
  );
};
