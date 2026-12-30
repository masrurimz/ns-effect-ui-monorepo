import type { AlertsView, ProjectSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { badgesForAlerts } from "../../shared/api/index.ts";
import type { ShellBadgeCounts } from "../../shared/api/index.ts";
import { projectHue } from "../../shared/lib/hue.ts";
import type { ShellProject } from "./spaces.ts";

export interface ShellData {
  readonly badges: ShellBadgeCounts;
  readonly projects: readonly ShellProject[];
}

export const shellDataFor = (
  alertsResult: AsyncResult.AsyncResult<AlertsView, unknown>,
  projectsResult: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>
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

  return {
    badges: badgesForAlerts(alertsView),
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
