import { AlertsRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import { getHandler, setPrefsHandler } from "./handlers.ts";

export const alertsRpcLive = AlertsRpc.toLayer(
  Effect.gen(function* buildAlertsRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "alerts.get": () => withSubject(getHandler()),
      "alerts.setPrefs": (payload) => withSubject(setPrefsHandler(payload)),
    };
  })
);
