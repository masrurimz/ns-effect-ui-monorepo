import { AlertsRpc } from "@ns-effect-ui/contracts";
import { UiRpc } from "effect/ui";

import { AlertsTag } from "./alerts-query.ts";
import { ApiClient } from "./api-client.ts";

export class SetAlertPrefs extends UiRpc.CommandService<SetAlertPrefs>()(
  "app/SetAlertPrefs",
  {
    client: ApiClient,
    group: AlertsRpc,
    invalidates: () => [AlertsTag],
    tag: "alerts.setPrefs",
  }
) {}
