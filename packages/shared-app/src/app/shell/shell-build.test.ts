import { assert, it } from "@effect/vitest";
import { Plus, UserRoundPlus } from "lucide";
import type { IconNode } from "lucide";

import { AppRoute } from "../../shared/routes/index.ts";
import type { AppShellProps } from "./app-shell-schema.ts";
import type { MainAction } from "./shell-build.ts";
import { mainActionFor } from "./shell-build.ts";

const propsFor = (
  can: Partial<AppShellProps["can"]>,
  route: typeof AppRoute.Type = AppRoute.Home()
): AppShellProps => ({
  badges: { invitesWaiting: 0, openTasks: 0 },
  can: { createInvoice: false, createProject: false, invite: false, ...can },
  projects: [],
  route,
  shown: true,
  user: {
    email: "user@example.com",
    initials: "U",
    name: "User",
    unverified: false,
  },
  workspaceFailed: false,
  workspaces: null,
});

const hrefOf = (action: MainAction) =>
  action === null || !("href" in action) ? null : action.href;

const iconName = (icon: IconNode): string => {
  if (icon === Plus) {
    return "Plus";
  }

  return icon === UserRoundPlus ? "UserRoundPlus" : "unknown";
};

const fieldsOf = (action: MainAction) =>
  action === null
    ? null
    : {
        ariaLabel: action.ariaLabel ?? null,
        icon: iconName(action.icon),
        id: action.id,
        label: action.label,
      };

it("gives the phone bar one main button per page and permission", () => {
  const cases = [
    {
      can: {},
      page: "Home" as const,
      projectId: undefined,
      expected: {
        ariaLabel: "New task details",
        icon: "Plus",
        id: "new-task-btn",
        label: "New",
      },
    },
    {
      can: { createInvoice: true },
      page: "ProjectMoneyInvoices" as const,
      projectId: "p1",
      expected: {
        ariaLabel: "Add invoice",
        icon: "Plus",
        id: "add-invoice-btn",
        label: "Add",
      },
    },
    {
      can: { createInvoice: false },
      page: "ProjectMoneyInvoices" as const,
      projectId: "p1",
      expected: null,
    },
    {
      can: { createProject: true },
      page: "Projects" as const,
      projectId: undefined,
      expected: {
        ariaLabel: "New project",
        icon: "Plus",
        id: "new-project-btn",
        label: "New",
      },
    },
    {
      can: { createProject: false },
      page: "Projects" as const,
      projectId: undefined,
      expected: null,
    },
    {
      can: { invite: true },
      page: "MembersPeople" as const,
      projectId: undefined,
      expected: {
        ariaLabel: null,
        icon: "UserRoundPlus",
        id: "invite-link",
        label: "Invite",
      },
    },
    {
      can: { invite: false },
      page: "MembersPeople" as const,
      projectId: undefined,
      expected: null,
    },
    {
      can: {},
      page: "ProjectPlanBoard" as const,
      projectId: "p1",
      expected: {
        ariaLabel: "New task",
        icon: "Plus",
        id: "board-add-btn",
        label: "New",
      },
    },
    {
      can: {},
      page: "ChartsBars" as const,
      projectId: undefined,
      expected: null,
    },
  ];

  for (const testCase of cases) {
    const action = mainActionFor(
      propsFor(testCase.can),
      testCase.page,
      testCase.projectId
    );

    assert.deepStrictEqual(fieldsOf(action), testCase.expected);
  }
});

it("hides the board button while the ?new form is open", () => {
  const action = mainActionFor(
    propsFor(
      {},
      AppRoute.ProjectPlanBoard({
        params: { projectId: "p1" },
        search: { new: "1" },
      })
    ),
    "ProjectPlanBoard",
    "p1"
  );

  assert.strictEqual(action, null);
});

it("points the board button at the same board with ?new", () => {
  const action = mainActionFor(propsFor({}), "ProjectPlanBoard", "p1");

  assert.strictEqual(hrefOf(action), "/projects/p1/plan/board?new=1");
});

it("points the projects and people buttons at their targets", () => {
  assert.strictEqual(
    hrefOf(
      mainActionFor(propsFor({ createProject: true }), "Projects", undefined)
    ),
    AppRoute.NewProject.href()
  );
  assert.strictEqual(
    hrefOf(
      mainActionFor(propsFor({ invite: true }), "MembersPeople", undefined)
    ),
    AppRoute.MembersInvites.href()
  );
  assert.strictEqual(
    hrefOf(
      mainActionFor(
        propsFor({ createInvoice: true }),
        "ProjectMoneyInvoices",
        "p1"
      )
    ),
    AppRoute.NewInvoice.href({ params: { projectId: "p1" } })
  );
});
