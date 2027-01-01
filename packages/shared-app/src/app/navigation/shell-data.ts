import type { AlertsView, ProjectSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { badgesForAlerts } from "../../shared/api/index.ts";
import type { ShellBadgeCounts } from "../../shared/api/index.ts";
import { projectHue } from "../../shared/lib/hue.ts";
import type { ShellProject } from "./spaces.ts";

export interface ShellPermissions {
  readonly createInvoice: boolean;
  readonly createProject: boolean;
  readonly invite: boolean;
}

export interface ShellData {
  readonly badges: ShellBadgeCounts;
  readonly can: ShellPermissions;
  readonly projects: readonly ShellProject[];
}

export const shellDataFor = (
  alertsResult: AsyncResult.AsyncResult<AlertsView, unknown>,
  projectsResult: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>,
  moneyResult: AsyncResult.AsyncResult<
    { readonly canCreateInvoice: boolean },
    unknown
  >,
  workspaceResult: AsyncResult.AsyncResult<
    { readonly can: { readonly createProject: boolean } },
    unknown
  >,
  membersResult: AsyncResult.AsyncResult<
    { readonly invitePlaces: readonly unknown[] },
    unknown
  >
): ShellData => {
  const alertsView = AsyncResult.match(alertsResult, {
    onFailure: () => null,
    onInitial: () => null,
    onSuccess: ({ value }) => value,
  });

  const summaries = AsyncResult.match(projectsResult, {
    onFailure: () => [],
    onInitial: () => [],
    onSuccess: ({ value }) => value,
  });

  const createInvoice = AsyncResult.match(moneyResult, {
    onFailure: () => false,
    onInitial: () => false,
    onSuccess: ({ value }) => value.canCreateInvoice,
  });

  const createProject = AsyncResult.match(workspaceResult, {
    onFailure: () => false,
    onInitial: () => false,
    onSuccess: ({ value }) => value.can.createProject,
  });

  const invite = AsyncResult.match(membersResult, {
    onFailure: () => false,
    onInitial: () => false,
    onSuccess: ({ value }) => value.invitePlaces.length > 0,
  });

  return {
    badges: badgesForAlerts(alertsView),
    can: { createInvoice, createProject, invite },
    projects: Arr.map(summaries, (project) => ({
      canMoney: project.can.money,
      hue: projectHue(project),
      id: project.id,
      invoicesWaiting: project.invoicesWaiting,
      name: project.name,
      note: project.note,
    })),
  };
};
