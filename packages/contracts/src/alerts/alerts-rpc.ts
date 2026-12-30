import {
  AlertPrefsSchema,
  AlertsViewSchema,
  Forbidden,
  NotFound,
  SetAlertPrefsSchema,
  TenantSelectionRequired,
} from "@ns-effect-ui/domain";
import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { CurrentUserRpc } from "../current-user/current-user.ts";

const errors = Schema.Union([Forbidden, NotFound, TenantSelectionRequired]);

export const AlertsRpc = RpcGroup.make(
  Rpc.make("alerts.get", {
    error: errors,
    success: AlertsViewSchema,
  }),
  Rpc.make("alerts.setPrefs", {
    error: errors,
    payload: SetAlertPrefsSchema,
    success: AlertPrefsSchema,
  })
).middleware(CurrentUserRpc);
