import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import {
  Bell,
  CalendarDays,
  ChartColumn,
  ChartGantt,
  ChartLine,
  ChartPie,
  CircleCheck,
  CircleUserRound,
  Files,
  FolderKanban,
  House,
  KeyRound,
  Layers,
  LayoutDashboard,
  ListChecks,
  Mail,
  MonitorSmartphone,
  Palette,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  SquareKanban,
  Store,
  Sun,
  UsersRound,
  Wallet,
} from "lucide";
import type { IconNode } from "lucide";

import type { HueClass } from "../../shared/lib/hue.ts";
import type { AppRouteValue } from "../../shared/routes/index.ts";
import type {
  NavBadge,
  NavBranch,
  NavLeaf,
  NavNode,
  NavSpace,
} from "../../shared/ui/blocks/index.ts";

export const AppPageSchema = Schema.Literals([
  "Account",
  "AccountAlerts",
  "AccountLook",
  "AccountSecurityDevices",
  "AccountSecuritySignIn",
  "AccountSpaces",
  "ChartsBars",
  "ChartsLines",
  "ChartsShares",
  "Home",
  "MembersInvites",
  "MembersPeople",
  "ProjectFiles",
  "ProjectMoneyInvoices",
  "ProjectMoneyReportsMonthly",
  "ProjectMoneyReportsSuppliers",
  "ProjectMoneySummary",
  "ProjectOverview",
  "ProjectPlanBoard",
  "ProjectPlanTimeline",
  "ProjectTeam",
  "Projects",
  "Settings",
  "TasksAll",
  "TasksDone",
  "TasksToday",
  "TasksUpcoming",
]);

export type AppPage = typeof AppPageSchema.Type;

export interface ShellProject {
  readonly canMoney: boolean;
  readonly hue: HueClass;
  readonly id: string;
  readonly invoicesWaiting: number;
  readonly name: string;
  readonly note: string;
}

export interface ShellBadges {
  readonly invitesWaiting: number;
  readonly openTasks: number;
}

const countBadge = (count: number, word: string): NavBadge | undefined =>
  count <= 0 ? undefined : { count, kind: "count" as const, word };

const leaf = (
  id: string,
  label: string,
  icon: IconNode,
  page: AppPage,
  options: {
    readonly badge?: NavBadge | undefined;
    readonly detail?: string | undefined;
    readonly projectId?: string | undefined;
    readonly tabLabel?: string | undefined;
    readonly tileHue?: HueClass | undefined;
  } = {}
): NavLeaf<AppPage> => ({
  badge: options.badge,
  detail: options.detail,
  icon,
  id,
  label,
  page,
  projectId: options.projectId,
  tabLabel: options.tabLabel,
  tileHue: options.tileHue,
});

const branch = (
  id: string,
  label: string,
  icon: IconNode,
  children: Arr.NonEmptyReadonlyArray<NavNode<AppPage>>,
  options: {
    readonly badge?: NavBadge | undefined;
    readonly projectId?: string | undefined;
  } = {}
): NavBranch<AppPage> => ({
  badge: options.badge,
  children,
  icon,
  id,
  label,
  projectId: options.projectId,
});

const projectSpace = (project: ShellProject): NavSpace<AppPage> => {
  const moneyBadge = countBadge(project.invoicesWaiting, "waiting");

  const money = project.canMoney
    ? [
        branch(
          "money",
          "Money",
          Wallet,
          [
            leaf("summary", "Summary", Wallet, "ProjectMoneySummary", {
              projectId: project.id,
            }),
            leaf("invoices", "Invoices", ReceiptText, "ProjectMoneyInvoices", {
              badge: moneyBadge,
              projectId: project.id,
            }),
            branch(
              "reports",
              "Reports",
              ChartColumn,
              [
                leaf(
                  "monthly",
                  "Monthly",
                  CalendarDays,
                  "ProjectMoneyReportsMonthly",
                  { projectId: project.id }
                ),
                leaf(
                  "suppliers",
                  "Suppliers",
                  Store,
                  "ProjectMoneyReportsSuppliers",
                  { projectId: project.id }
                ),
              ],
              { projectId: project.id }
            ),
          ],
          { badge: moneyBadge, projectId: project.id }
        ),
      ]
    : [];

  return {
    groups: [
      {
        items: [
          leaf("overview", "Overview", LayoutDashboard, "ProjectOverview", {
            projectId: project.id,
          }),
          branch(
            "plan",
            "Plan",
            SquareKanban,
            [
              leaf("board", "Board", SquareKanban, "ProjectPlanBoard", {
                projectId: project.id,
              }),
              leaf("timeline", "Timeline", ChartGantt, "ProjectPlanTimeline", {
                projectId: project.id,
              }),
            ],
            { projectId: project.id }
          ),
          ...money,
        ],
        label: null,
      },
      {
        items: [
          leaf("team", "Team", UsersRound, "ProjectTeam", {
            projectId: project.id,
          }),
          leaf("files", "Files", Files, "ProjectFiles", {
            projectId: project.id,
          }),
        ],
        label: "Shared",
      },
    ],
    hue: project.hue,
    id: `project:${project.id}`,
    kind: "Project",
    name: project.name,
    parent: { id: "workspace", page: "Projects" },
  };
};

export const spacesFor = (
  projects: readonly ShellProject[],
  badges: ShellBadges
): readonly NavSpace<AppPage>[] => {
  const tasksBadge = countBadge(badges.openTasks, "open");
  const invitesBadge = countBadge(badges.invitesWaiting, "waiting");

  return [
    {
      groups: [
        {
          items: [
            leaf("home", "Home", House, "Home"),
            branch(
              "tasks",
              "Tasks",
              ListChecks,
              [
                leaf("today", "Today", Sun, "TasksToday"),
                leaf("upcoming", "Upcoming", CalendarDays, "TasksUpcoming"),
                leaf("all", "All", Layers, "TasksAll"),
                leaf("done", "Done", CircleCheck, "TasksDone"),
              ],
              { badge: tasksBadge }
            ),
            branch("charts", "Charts", ChartColumn, [
              leaf("bars", "Bars", ChartColumn, "ChartsBars"),
              leaf("lines", "Lines", ChartLine, "ChartsLines"),
              leaf("shares", "Shares", ChartPie, "ChartsShares"),
            ]),
          ],
          label: null,
        },
        {
          items: Arr.append(
            Arr.map(Arr.take(projects, 3), (project) =>
              leaf(project.id, project.name, FolderKanban, "ProjectOverview", {
                badge: countBadge(project.invoicesWaiting, "waiting"),
                detail: project.note === "" ? undefined : project.note,
                projectId: project.id,
                tileHue: project.hue,
              })
            ),
            leaf("projects", "All projects", FolderKanban, "Projects", {
              tabLabel: "Projects",
            })
          ),
          label: "Projects",
        },
        {
          items: [
            branch(
              "members",
              "Members",
              UsersRound,
              [
                leaf("people", "People", UsersRound, "MembersPeople"),
                leaf("invites", "Invites", Mail, "MembersInvites", {
                  badge: invitesBadge,
                }),
              ],
              { badge: invitesBadge }
            ),
            leaf("settings", "Settings", SlidersHorizontal, "Settings"),
          ],
          label: "Manage",
        },
      ],
      hue: null,
      id: "workspace",
      kind: "Workspace",
      name: null,
      parent: null,
    },
    ...Arr.map(projects, projectSpace),
    {
      groups: [
        {
          items: [
            leaf("profile", "Profile", CircleUserRound, "Account"),
            branch("security", "Security", ShieldCheck, [
              leaf("sign-in", "Sign-in", KeyRound, "AccountSecuritySignIn"),
              leaf(
                "devices",
                "Devices",
                MonitorSmartphone,
                "AccountSecurityDevices"
              ),
            ]),
            leaf("alerts", "Alerts", Bell, "AccountAlerts"),
            leaf("spaces", "Spaces", Layers, "AccountSpaces"),
          ],
          label: null,
        },
        {
          items: [leaf("look", "Look", Palette, "AccountLook")],
          label: "On this device",
        },
      ],
      hue: "hue-slate",
      id: "you",
      kind: "Your account",
      name: null,
      parent: { id: "workspace", page: "Home" },
    },
  ];
};

export const emptyBadges: ShellBadges = {
  invitesWaiting: 0,
  openTasks: 0,
};

export const pageOf = (tag: string): AppPage | null =>
  Option.getOrUndefined(Schema.decodeUnknownOption(AppPageSchema)(tag)) ?? null;

export const projectIdOf = (route: AppRouteValue): string | undefined =>
  Match.value(route).pipe(
    Match.when(Predicate.isTagged("EditProject"), (r) => r.params.projectId),
    Match.when(Predicate.isTagged("NewInvoice"), (r) => r.params.projectId),
    Match.when(Predicate.isTagged("ProjectFiles"), (r) => r.params.projectId),
    Match.when(
      Predicate.isTagged("ProjectMoneyInvoices"),
      (r) => r.params.projectId
    ),
    Match.when(
      Predicate.isTagged("ProjectMoneyReportsMonthly"),
      (r) => r.params.projectId
    ),
    Match.when(
      Predicate.isTagged("ProjectMoneyReportsSuppliers"),
      (r) => r.params.projectId
    ),
    Match.when(
      Predicate.isTagged("ProjectMoneySummary"),
      (r) => r.params.projectId
    ),
    Match.when(
      Predicate.isTagged("ProjectOverview"),
      (r) => r.params.projectId
    ),
    Match.when(
      Predicate.isTagged("ProjectPlanBoard"),
      (r) => r.params.projectId
    ),
    Match.when(
      Predicate.isTagged("ProjectPlanTimeline"),
      (r) => r.params.projectId
    ),
    Match.when(Predicate.isTagged("ProjectTeam"), (r) => r.params.projectId),
    Match.orElse(() => Option.getOrUndefined(Option.none<string>()))
  );

export const menuPageOf = (route: AppRouteValue): AppPage | null =>
  Match.value(route).pipe(
    Match.when(
      Predicate.isTagged("EditProject"),
      () => "ProjectOverview" as const
    ),
    Match.when(
      Predicate.isTagged("NewInvoice"),
      () => "ProjectMoneyInvoices" as const
    ),
    Match.when(Predicate.isTagged("NewProject"), () => "Projects" as const),
    Match.when(Predicate.isTagged("TaskDetail"), ({ params }) =>
      Match.value(params.view).pipe(
        Match.when("done", () => "TasksDone" as const),
        Match.when("today", () => "TasksToday" as const),
        Match.when("upcoming", () => "TasksUpcoming" as const),
        Match.when("home", () => "Home" as const),
        Match.orElse(() => "TasksAll" as const)
      )
    ),
    Match.orElse(({ _tag }) => pageOf(_tag))
  );
