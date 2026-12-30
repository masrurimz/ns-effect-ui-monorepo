import * as Predicate from "effect/Predicate";
import { Command, Router } from "effect/ui";

import { AppRoute } from "../../shared/routes/index.ts";
import type { AppPage } from "./spaces.ts";

export const AppNavigation = Router.navigable(AppRoute);

type ProjectPage = Extract<
  AppPage,
  | "ProjectFiles"
  | "ProjectMoneyInvoices"
  | "ProjectMoneyReportsMonthly"
  | "ProjectMoneyReportsSuppliers"
  | "ProjectMoneySummary"
  | "ProjectOverview"
  | "ProjectPlanBoard"
  | "ProjectPlanTimeline"
  | "ProjectTeam"
>;

type AnyPush = Command.Issued<
  Router.Outcome,
  Router.Push,
  Router.Outcome,
  "Effect"
>;

const projectPushes: Readonly<Record<ProjectPage, (id: string) => AnyPush>> = {
  ProjectFiles: (id) =>
    AppNavigation.ProjectFiles.push({ params: { projectId: id } }),
  ProjectMoneyInvoices: (id) =>
    AppNavigation.ProjectMoneyInvoices.push({ params: { projectId: id } }),
  ProjectMoneyReportsMonthly: (id) =>
    AppNavigation.ProjectMoneyReportsMonthly.push({
      params: { projectId: id },
    }),
  ProjectMoneyReportsSuppliers: (id) =>
    AppNavigation.ProjectMoneyReportsSuppliers.push({
      params: { projectId: id },
    }),
  ProjectMoneySummary: (id) =>
    AppNavigation.ProjectMoneySummary.push({ params: { projectId: id } }),
  ProjectOverview: (id) =>
    AppNavigation.ProjectOverview.push({ params: { projectId: id } }),
  ProjectPlanBoard: (id) =>
    AppNavigation.ProjectPlanBoard.push({ params: { projectId: id } }),
  ProjectPlanTimeline: (id) =>
    AppNavigation.ProjectPlanTimeline.push({ params: { projectId: id } }),
  ProjectTeam: (id) =>
    AppNavigation.ProjectTeam.push({ params: { projectId: id } }),
};

const isProjectPage = (page: AppPage): page is ProjectPage =>
  Predicate.hasProperty(projectPushes, page);

const plainPushes: Readonly<Record<Exclude<AppPage, ProjectPage>, AnyPush>> = {
  Account: AppNavigation.Account.push(undefined),
  AccountAlerts: AppNavigation.AccountAlerts.push(undefined),
  AccountLook: AppNavigation.AccountLook.push(undefined),
  AccountSecurityDevices: AppNavigation.AccountSecurityDevices.push(undefined),
  AccountSecuritySignIn: AppNavigation.AccountSecuritySignIn.push(undefined),
  AccountSpaces: AppNavigation.AccountSpaces.push(undefined),
  ChartsBars: AppNavigation.ChartsBars.push(undefined),
  ChartsLines: AppNavigation.ChartsLines.push(undefined),
  ChartsShares: AppNavigation.ChartsShares.push(undefined),
  Home: AppNavigation.Home.push(undefined),
  MembersInvites: AppNavigation.MembersInvites.push(undefined),
  MembersPeople: AppNavigation.MembersPeople.push(undefined),
  Projects: AppNavigation.Projects.push(undefined),
  Settings: AppNavigation.Settings.push(undefined),
  TasksAll: AppNavigation.TasksAll.push(undefined),
  TasksDone: AppNavigation.TasksDone.push(undefined),
  TasksToday: AppNavigation.TasksToday.push(undefined),
  TasksUpcoming: AppNavigation.TasksUpcoming.push(undefined),
};

const pushFor = (page: AppPage, projectId: string | undefined) => {
  if (isProjectPage(page)) {
    return projectId === undefined
      ? AppNavigation.NotFound.push({ params: { "*": "" } })
      : projectPushes[page](projectId);
  }

  return plainPushes[page];
};

export const pushPage = (page: AppPage, projectId?: string) =>
  pushFor(page, projectId).pipe(Command.asNoop);
