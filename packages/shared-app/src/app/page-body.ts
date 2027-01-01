import type { ProjectSummary } from "@ns-effect-ui/domain";
import * as Match from "effect/Match";
import * as Predicate from "effect/Predicate";
import type * as AsyncResult from "effect/reactivity/AsyncResult";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { AccountPageNoDeps } from "../pages/account/index.ts";
import { AlertsPageNoDeps } from "../pages/alerts/index.ts";
import { ChartsPage } from "../pages/charts/index.ts";
import { LookPageNoDeps } from "../pages/look/index.ts";
import { MembersPageNoDeps } from "../pages/members/index.ts";
import {
  InvoicesPageNoDeps,
  MoneyReportsPageNoDeps,
  MoneySummaryPageNoDeps,
} from "../pages/money/index.ts";
import { ProjectFilesPageNoDeps } from "../pages/project-files/index.ts";
import {
  ProjectBoardPageNoDeps,
  ProjectOverviewPageNoDeps,
  ProjectTeamPageNoDeps,
  ProjectTimelinePageNoDeps,
} from "../pages/project/index.ts";
import {
  ProjectNewPageNoDeps,
  ProjectsPageNoDeps,
} from "../pages/projects/index.ts";
import {
  SecurityDevicesPageNoDeps,
  SecuritySignInPageNoDeps,
} from "../pages/security/index.ts";
import { SignInPageNoDeps } from "../pages/sign-in/index.ts";
import { SignUpPageNoDeps } from "../pages/sign-up/index.ts";
import { SpacesPageNoDeps } from "../pages/spaces/index.ts";
import { TasksPageNoDeps } from "../pages/tasks/index.ts";
import type { TaskView } from "../pages/tasks/index.ts";
import { WorkspaceSettingsPageNoDeps } from "../pages/workspace-settings/index.ts";
import { isPhoneDevice } from "../shared/device/index.ts";
import type { DeviceModel } from "../shared/device/index.ts";
import { AppRoute } from "../shared/routes/index.ts";
import { AppMessageSchema } from "./app-schema.ts";
import type { AppMessage, AppModel } from "./app-schema.ts";
import { authPage } from "./auth-page.ts";
import { loadFailed } from "./load-failed.ts";
import { notFoundBody } from "./not-found-page.ts";
import { projectGate } from "./project-gate.ts";

const taskViewFor = (view: string): TaskView =>
  Match.value(view).pipe(
    Match.when("all", () => "all" as const),
    Match.when("done", () => "done" as const),
    Match.when("today", () => "today" as const),
    Match.when("upcoming", () => "upcoming" as const),
    Match.orElse(() => "home" as const)
  );

type AccountSectionName = "profile" | "settings" | "spaces";

const accountEmits = () => ({
  RequestedMembers: () => AppMessageSchema.ClickedOpenMembers(),
  RequestedSignOut: () => AppMessageSchema.RequestedSignOut(),
  RequestedWorkspaceSwitch: ({ tenantId }: { readonly tenantId: string }) =>
    AppMessageSchema.WorkspaceSwitchRequested({ tenantId }),
});

const tasksPage = (
  h: Html.H<AppMessage>,
  model: AppModel,
  device: DeviceModel,
  view: TaskView,
  composerOpen: boolean,
  tenantId: string,
  selectedTaskId: string | null = null
) =>
  TasksPageNoDeps(h, {
    fallback: loadFailed(h, AppMessageSchema.RequestedReload()),
    key: "tasks",
    onEmit: {
      ClickedOpenComposer: () => AppMessageSchema.NewTaskRequested(),
      CreatedTask: () => AppMessageSchema.CreatedTask(),
      ClosedTaskDetail: () => AppMessageSchema.ClosedTaskDetail({ view }),
      DeletedTask: ({ id, title }) =>
        AppMessageSchema.DeletedTask({ id, title }),
      FailedTask: ({ reason }) => AppMessageSchema.FailedTask({ reason }),
      OpenedTaskDetail: ({ id }: { readonly id: string }) =>
        AppMessageSchema.OpenedTaskDetail({ id, view }),
      RequestedCloseComposer: () => AppMessageSchema.RequestedCloseComposer(),
      UpdatedTask: () => AppMessageSchema.UpdatedTask(),
    },
    props: {
      composerOpen,
      insetBottom: device.insetBottom,
      insetTop: device.insetTop,
      newInHeader: !isPhoneDevice(device),
      selectedTaskId,
      taskError: model.taskError,
      tenantId,
      view,
    },
  });

interface ProjectRoute {
  readonly params: { readonly projectId: string };
}

const shellBodyFor = (
  h: Html.H<AppMessage>,
  model: AppModel,
  device: DeviceModel,
  route: typeof AppRoute.Type,
  tenantId: string,
  projects: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>
) => {
  const fallback = loadFailed(h, AppMessageSchema.RequestedReload());

  const belowStatusBar = <R>(page: View.Content<AppMessage, R>) =>
    h.div.style({ paddingTop: `${device.insetTop}px` }).children(page);

  const shell = <R>(page: View.Content<AppMessage, R>) => ({
    body: belowStatusBar(page),
    inShell: true,
  });

  const notFound = () => ({ body: notFoundBody(h), inShell: true });

  const account = (key: string, section: AccountSectionName) =>
    shell(
      AccountPageNoDeps(h, {
        fallback,
        key,
        onEmit: accountEmits(),
        props: { section },
      })
    );

  const tasks = (
    view: TaskView,
    composerOpen: boolean,
    selectedTaskId: string | null = null
  ) =>
    shell(
      tasksPage(h, model, device, view, composerOpen, tenantId, selectedTaskId)
    );

  const invoicesPage = (r: ProjectRoute, adding: boolean) =>
    shell(
      projectGate(h, projects, r.params.projectId, () =>
        InvoicesPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(
            AppRoute.ProjectMoneyInvoices({ params: r.params })
          ),
          onEmit: {
            ClosedForm: () =>
              AppMessageSchema.ClosedProjectForm({
                page: "ProjectMoneyInvoices",
                projectId: r.params.projectId,
              }),
            RequestedHome: () =>
              AppMessageSchema.Navigated({ page: "Home", travel: false }),
          },
          props: { adding, projectId: r.params.projectId, tenantId },
        })
      )
    );

  const overviewPage = (r: ProjectRoute, editing: boolean) =>
    shell(
      projectGate(h, projects, r.params.projectId, () =>
        ProjectOverviewPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(
            AppRoute.ProjectOverview({ params: r.params })
          ),
          onEmit: {
            ClosedForm: () =>
              AppMessageSchema.ClosedProjectForm({
                page: "ProjectOverview",
                projectId: r.params.projectId,
              }),
            Archived: () =>
              AppMessageSchema.Navigated({
                page: "Projects",
                travel: false,
              }),
          },
          props: { editing, projectId: r.params.projectId, tenantId },
        })
      )
    );

  return AppRoute.match(route, {
    Account: () => account("account", "profile"),
    AccountAlerts: (r) =>
      shell(
        AlertsPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { tenantId },
        })
      ),
    AccountLook: () =>
      shell(
        LookPageNoDeps(h, {
          fallback,
          key: "look",
        })
      ),
    AccountSecurityDevices: () =>
      shell(
        SecurityDevicesPageNoDeps(h, {
          fallback,
          key: "security-devices",
        })
      ),
    AccountSecuritySignIn: () =>
      shell(
        SecuritySignInPageNoDeps(h, {
          fallback,
          key: "security-sign-in",
        })
      ),
    AccountSpaces: (r) =>
      shell(
        SpacesPageNoDeps(h, {
          props: { switchFailed: model.workspaceFailed },
          fallback,
          key: AppRoute.printPath(r),
          onEmit: {
            RequestedWorkspaceSwitch: ({ tenantId: nextTenantId }) =>
              AppMessageSchema.WorkspaceSwitchRequested({
                tenantId: nextTenantId,
              }),
          },
        })
      ),
    ChartsBars: (r) =>
      shell(
        ChartsPage(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { view: "bars" },
        })
      ),
    ChartsLines: (r) =>
      shell(
        ChartsPage(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { view: "lines" },
        })
      ),
    ChartsShares: (r) =>
      shell(
        ChartsPage(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { view: "shares" },
        })
      ),
    ForgotPassword: notFound,
    Home: () => tasks("home", false),
    Invite: notFound,
    MembersInvites: (r) =>
      shell(
        MembersPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { section: "invites" },
        })
      ),
    MembersPeople: (r) =>
      shell(
        MembersPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { section: "people" },
        })
      ),
    EditProject: (r) => overviewPage(r, true),
    NewInvoice: (r) => invoicesPage(r, true),
    NewProject: (r) =>
      shell(
        ProjectNewPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(r),
          onEmit: {
            Cancelled: () =>
              AppMessageSchema.Navigated({ page: "Projects", travel: false }),
            Created: ({ id }) =>
              AppMessageSchema.Navigated({
                page: "ProjectOverview",
                projectId: id,
                travel: false,
              }),
          },
          props: { tenantId },
        })
      ),
    NewTask: () => tasks("home", true),
    NotFound: notFound,
    ProjectFiles: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          ProjectFilesPageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(r),
            onEmit: {
              RequestedHome: () =>
                AppMessageSchema.Navigated({ page: "Home", travel: false }),
            },
            props: {
              projectId: r.params.projectId,
              tenantId,
            },
          })
        )
      ),
    ProjectMoneyInvoices: (r) => invoicesPage(r, false),
    ProjectMoneyReportsMonthly: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          MoneyReportsPageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(r),
            onEmit: {
              RequestedHome: () =>
                AppMessageSchema.Navigated({ page: "Home", travel: false }),
            },
            props: {
              projectId: r.params.projectId,
              tenantId,
              view: "monthly",
            },
          })
        )
      ),
    ProjectMoneyReportsSuppliers: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          MoneyReportsPageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(r),
            onEmit: {
              RequestedHome: () =>
                AppMessageSchema.Navigated({ page: "Home", travel: false }),
            },
            props: {
              projectId: r.params.projectId,
              tenantId,
              view: "suppliers",
            },
          })
        )
      ),
    ProjectMoneySummary: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          MoneySummaryPageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(r),
            onEmit: {
              RequestedHome: () =>
                AppMessageSchema.Navigated({ page: "Home", travel: false }),
            },
            props: {
              projectId: r.params.projectId,
              tenantId,
            },
          })
        )
      ),
    ProjectOverview: (r) => overviewPage(r, false),
    ProjectPlanBoard: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          ProjectBoardPageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(
              AppRoute.ProjectPlanBoard({ params: r.params })
            ),
            onEmit: {
              ClosedForm: () =>
                AppMessageSchema.ClosedProjectForm({
                  page: "ProjectPlanBoard",
                  projectId: r.params.projectId,
                }),
            },
            props: {
              adding: r.search.new !== undefined,
              projectId: r.params.projectId,
              tenantId,
            },
          })
        )
      ),
    ProjectPlanTimeline: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          ProjectTimelinePageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(r),
            props: { projectId: r.params.projectId, tenantId },
          })
        )
      ),
    ProjectTeam: (r) =>
      shell(
        projectGate(h, projects, r.params.projectId, () =>
          ProjectTeamPageNoDeps(h, {
            fallback,
            key: AppRoute.printPath(r),
            props: { projectId: r.params.projectId, tenantId },
          })
        )
      ),
    Projects: (r) =>
      shell(
        ProjectsPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { tenantId },
        })
      ),
    ResetPassword: notFound,
    Settings: (r) =>
      shell(
        WorkspaceSettingsPageNoDeps(h, {
          fallback,
          key: AppRoute.printPath(r),
          props: { tenantId },
        })
      ),
    SignIn: () => tasks("home", false),
    SignUp: () => tasks("home", false),
    TaskDetail: (r) =>
      tasks(taskViewFor(r.params.view), false, r.params.taskId),
    TasksAll: () => tasks("all", false),
    TasksDone: () => tasks("done", false),
    TasksToday: () => tasks("today", false),
    TasksUpcoming: () => tasks("upcoming", false),
    VerifyEmail: notFound,
  });
};

export const pageBodyFor = (
  h: Html.H<AppMessage>,
  model: AppModel,
  device: DeviceModel,
  signedIn: boolean | null,
  needsName: boolean,
  tenantId: string,
  projects: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>
) => {
  const fallback = loadFailed(h, AppMessageSchema.RequestedReload());

  const { route } = model;

  const bare = authPage(h, route);

  if (bare !== null) {
    return { body: bare, inShell: false };
  }

  if (signedIn === null) {
    return { body: null, inShell: false };
  }

  if (needsName) {
    return {
      body: SignInPageNoDeps(h, {
        fallback,
        key: "sign-in",
        onEmit: {
          Authenticated: () => AppMessageSchema.Authenticated(),
          RequestedForgotPassword: () =>
            AppMessageSchema.RequestedForgotPassword(),
          RequestedSignUp: () => AppMessageSchema.RequestedSignUp(),
        },
      }),
      inShell: false,
    };
  }

  if (!signedIn && Predicate.isTagged("SignUp")(route)) {
    return {
      body: SignUpPageNoDeps(h, {
        fallback,
        key: "sign-up",
        onEmit: {
          Authenticated: () => AppMessageSchema.Authenticated(),
          RequestedSignIn: () => AppMessageSchema.ReturnedToSignIn(),
        },
      }),
      inShell: false,
    };
  }

  if (!signedIn) {
    return {
      body: SignInPageNoDeps(h, {
        fallback,
        key: "sign-in",
        onEmit: {
          Authenticated: () => AppMessageSchema.Authenticated(),
          RequestedForgotPassword: () =>
            AppMessageSchema.RequestedForgotPassword(),
          RequestedSignUp: () => AppMessageSchema.RequestedSignUp(),
        },
      }),
      inShell: false,
    };
  }

  return shellBodyFor(h, model, device, route, tenantId, projects);
};
