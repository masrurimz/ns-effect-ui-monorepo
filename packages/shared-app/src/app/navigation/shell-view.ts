import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";
import { Building2, LogOut, Plus } from "lucide";

import type { WorkspacesView } from "../../shared/api/index.ts";
import type { SessionUser } from "../../shared/auth/index.ts";
import { hueClassFor } from "../../shared/lib/hue.ts";
import {
  initialsFor,
  isBranch,
  openTarget,
  roleLabel,
  spaceItems,
} from "../../shared/ui/blocks/index.ts";
import type {
  NavNode,
  NavSpace,
  ShellSearchGroup,
  ShellSearchItem,
  ShellUser,
  ShellWorkspaceOption,
} from "../../shared/ui/blocks/index.ts";
import type { AppPage } from "./spaces.ts";
import { spacesFor } from "./spaces.ts";

const hrefs: Readonly<Partial<Record<AppPage, string>>> = {
  Account: "/account",
  AccountAlerts: "/account/alerts",
  AccountLook: "/account/look",
  AccountSecurityDevices: "/account/security/devices",
  AccountSecuritySignIn: "/account/security/sign-in",
  AccountSpaces: "/account/spaces",
  ChartsBars: "/charts/bars",
  ChartsLines: "/charts/lines",
  ChartsShares: "/charts/shares",
  Home: "/",
  MembersInvites: "/members/invites",
  MembersPeople: "/members/people",
  Projects: "/projects",
  Settings: "/settings",
  TasksAll: "/tasks/all",
  TasksDone: "/tasks/done",
  TasksToday: "/tasks/today",
  TasksUpcoming: "/tasks/upcoming",
};

const projectHrefs: Readonly<Partial<Record<AppPage, string>>> = {
  ProjectFiles: "/files",
  ProjectMoneyInvoices: "/money/invoices",
  ProjectMoneyReportsMonthly: "/money/reports/monthly",
  ProjectMoneyReportsSuppliers: "/money/reports/suppliers",
  ProjectMoneySummary: "/money/summary",
  ProjectOverview: "/overview",
  ProjectPlanBoard: "/plan/board",
  ProjectPlanTimeline: "/plan/timeline",
  ProjectTeam: "/team",
};

export const hrefForPage = (page: AppPage, projectId?: string): string => {
  const projectSuffix = projectHrefs[page];

  return projectSuffix === undefined
    ? (hrefs[page] ?? "")
    : `/projects/${projectId ?? ""}${projectSuffix}`;
};

const pageItemFor = (
  node: NavNode<AppPage>,
  path: readonly string[]
): ShellSearchItem<AppPage> => {
  const target = openTarget(node);
  const label = Arr.join([...path, node.label], " · ");

  return {
    badge: node.badge,
    href: hrefForPage(target.page, target.projectId),
    icon: node.icon,
    id: `page-${target.projectId ?? "own"}/${Arr.join([...path, node.id], "/")}`,
    kind: "page",
    label,
    page: target.page,
    projectId: target.projectId,
    tenantId: null,
  };
};

const pageItemsFor = (
  nodes: readonly NavNode<AppPage>[],
  path: readonly string[]
): readonly ShellSearchItem<AppPage>[] =>
  Arr.flatMap(nodes, (node) =>
    isBranch(node)
      ? pageItemsFor(node.children, [...path, node.label])
      : [pageItemFor(node, path)]
  );

const withDistinctLabels = (
  groups: readonly ShellSearchGroup<AppPage>[]
): readonly ShellSearchGroup<AppPage>[] => {
  const taken = new Set<string>();

  const distinct = (label: string): string => {
    let candidate = label;

    for (let copy = 2; taken.has(candidate); copy += 1) {
      candidate = `${label} (${copy})`;
    }

    taken.add(candidate);

    return candidate;
  };

  return Arr.map(groups, (group) => ({
    ...group,
    items: Arr.map(group.items, (item) => ({
      ...item,
      label: distinct(item.label),
    })),
  }));
};

export const searchGroupsFor = (
  workspaceName: string,
  workspaces: readonly ShellWorkspaceOption[],
  navSpaces: readonly NavSpace<AppPage>[] = spacesFor([], {
    invitesWaiting: 0,
    openTasks: 0,
  })
): readonly ShellSearchGroup<AppPage>[] => {
  const firstSpace = Option.getOrUndefined(Arr.get(navSpaces, 0));

  const ownPages =
    firstSpace === undefined ? [] : pageItemsFor(spaceItems(firstSpace), []);

  const youPages = Arr.flatMap(Arr.drop(navSpaces, 1), (space) =>
    pageItemsFor(spaceItems(space), space.name === null ? [] : [space.name])
  );

  return withDistinctLabels([
    { items: ownPages, label: `In ${workspaceName}` },
    {
      items: [
        {
          href: "/tasks/new",
          icon: Plus,
          id: "new-task",
          kind: "new-task",
          label: "New task",
          page: null,
          projectId: undefined,
          tenantId: null,
        },
        {
          href: null,
          icon: LogOut,
          id: "sign-out",
          kind: "sign-out",
          label: "Sign out",
          page: null,
          projectId: undefined,
          tenantId: null,
        },
      ],
      label: "Do",
    },
    {
      items: [
        ...Arr.map(workspaces, (workspace) => ({
          href: null,
          icon: Building2,
          id: `workspace-${workspace.tenantId}`,
          kind: "workspace" as const,
          label: workspace.name,
          page: null,
          hue: workspace.hue,
          projectId: undefined,
          tenantId: workspace.tenantId,
        })),
        ...youPages,
      ],
      label: "Go to",
    },
  ]);
};

export const workspaceOptionsFor = (
  view: WorkspacesView | null
): readonly ShellWorkspaceOption[] | null =>
  view === null
    ? null
    : Arr.map(view.workspaces, (workspace) => ({
        current: workspace.tenantId === view.currentTenantId,
        hue: hueClassFor(workspace),
        name: workspace.name,
        role: roleLabel(workspace.roleKey),
        tenantId: workspace.tenantId,
      }));

export const shellUserFor = (user: SessionUser | null): ShellUser => {
  if (user === null) {
    return {
      email: "",
      initials: "?",
      name: "Your account",
      unverified: false,
    };
  }

  const name = Str.trim(user.name) === "" ? user.email : user.name;

  return {
    email: user.email,
    initials: initialsFor(name),
    name,
    unverified: !user.emailVerified,
  };
};
