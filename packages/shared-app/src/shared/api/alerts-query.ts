import { AlertsRpc } from "@ns-effect-ui/contracts";
import type { AlertsView } from "@ns-effect-ui/domain";
import * as Schema from "effect/Schema";
import { Query, UiRpc } from "effect/ui";

import { UserScopedTag } from "../auth/user-scoped-tag.ts";
import { ApiClient } from "./api-client.ts";

export const AlertsTag = Query.Tag("app/alerts");

export class AlertsQuery extends UiRpc.QueryService<AlertsQuery>()(
  "app/Alerts",
  {
    args: { tenantId: Schema.String },
    client: ApiClient,
    group: AlertsRpc,
    request: () => ({}),
    staleTime: "30 seconds",
    tag: "alerts.get",
    tags: [AlertsTag, UserScopedTag],
  }
) {}

export interface ShellBadgeCounts {
  readonly invitesWaiting: number;
  readonly openTasks: number;
}

export const badgesForAlerts = (
  view: AlertsView | null | undefined
): ShellBadgeCounts =>
  view === null || view === undefined
    ? { invitesWaiting: 0, openTasks: 0 }
    : {
        invitesWaiting: view.prefs.invites ? view.counts.invites : 0,
        openTasks: view.prefs.tasksDue ? view.counts.openTasks : 0,
      };
