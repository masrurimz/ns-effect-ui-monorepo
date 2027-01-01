import * as Schema from "effect/Schema";
import { Route } from "effect/ui";

const projectParams = {
  params: { projectId: Schema.String },
};

const routes = {
  Account: Route.make("/account"),
  AccountAlerts: Route.make("/account/alerts"),
  AccountLook: Route.make("/account/look"),
  AccountSecurityDevices: Route.make("/account/security/devices"),
  AccountSecuritySignIn: Route.make("/account/security/sign-in"),
  AccountSpaces: Route.make("/account/spaces"),
  ChartsBars: Route.make("/charts/bars"),
  ChartsLines: Route.make("/charts/lines"),
  ChartsShares: Route.make("/charts/shares"),
  EditProject: Route.make("/projects/:projectId/edit", projectParams),
  ForgotPassword: Route.make("/forgot-password"),
  Home: Route.make("/"),
  Invite: Route.make("/invite", {
    search: { token: Schema.optional(Schema.String) },
  }),
  MembersInvites: Route.make("/members/invites"),
  MembersPeople: Route.make("/members/people"),
  NewInvoice: Route.make(
    "/projects/:projectId/money/invoices/new",
    projectParams
  ),
  NewProject: Route.make("/projects/new"),
  NewTask: Route.make("/tasks/new"),
  NotFound: Route.make("/*"),
  ProjectFiles: Route.make("/projects/:projectId/files", projectParams),
  ProjectMoneyInvoices: Route.make(
    "/projects/:projectId/money/invoices",
    projectParams
  ),
  ProjectMoneyReportsMonthly: Route.make(
    "/projects/:projectId/money/reports/monthly",
    projectParams
  ),
  ProjectMoneyReportsSuppliers: Route.make(
    "/projects/:projectId/money/reports/suppliers",
    projectParams
  ),
  ProjectMoneySummary: Route.make(
    "/projects/:projectId/money/summary",
    projectParams
  ),
  ProjectOverview: Route.make("/projects/:projectId/overview", projectParams),
  ProjectPlanBoard: Route.make("/projects/:projectId/plan/board", {
    params: { projectId: Schema.String },
    search: { new: Schema.optional(Schema.String) },
  }),
  ProjectPlanTimeline: Route.make(
    "/projects/:projectId/plan/timeline",
    projectParams
  ),
  ProjectTeam: Route.make("/projects/:projectId/team", projectParams),
  Projects: Route.make("/projects"),
  ResetPassword: Route.make("/reset-password", {
    search: { token: Schema.optional(Schema.String) },
  }),
  Settings: Route.make("/settings"),
  SignIn: Route.make("/sign-in"),
  SignUp: Route.make("/sign-up"),
  TaskDetail: Route.make("/tasks/:view/:taskId", {
    params: { taskId: Schema.String, view: Schema.String },
  }),
  TasksAll: Route.make("/tasks/all"),
  TasksDone: Route.make("/tasks/done"),
  TasksToday: Route.make("/tasks/today"),
  TasksUpcoming: Route.make("/tasks/upcoming"),
  VerifyEmail: Route.make("/verify-email", {
    search: { token: Schema.optional(Schema.String) },
  }),
};

const BaseRoute = Route.union(routes);

export const AppRoute = Route.union(
  routes,
  Route.redirect("/charts", () => BaseRoute.ChartsBars()),
  Route.redirect("/members", () => BaseRoute.MembersPeople()),
  Route.redirect("/projects/:projectId", (params) =>
    BaseRoute.ProjectOverview({ params: { projectId: params.projectId } })
  )
);

export type AppRouteValue = typeof AppRoute.Type;
