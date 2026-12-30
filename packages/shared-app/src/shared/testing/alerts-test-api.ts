import { AlertsRpc } from "@ns-effect-ui/contracts";
import type { AlertItem, AlertPrefs } from "@ns-effect-ui/domain";
import { Forbidden } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import type { HttpClient } from "effect/http";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Ref from "effect/Ref";
import { RpcServer } from "effect/rpc";

import { AlertsQuery } from "../api/alerts-query.ts";
import { ApiBaseUrl } from "../api/api-base-url.ts";
import { ApiClient } from "../api/api-client.ts";
import { RetryAlerts } from "../api/retry-alerts.ts";
import { SetAlertPrefs } from "../api/set-alert-prefs.ts";
import { TokenStore } from "../auth/token-store.ts";
import { testApiHttp } from "./test-api.ts";

export interface AlertsTestOptions {
  readonly failGetTimes?: number | undefined;
  readonly failSetPrefs?: boolean | undefined;
  readonly items?: readonly AlertItem[] | undefined;
  readonly prefs?: AlertPrefs | undefined;
}

const prefKeyByKind: Readonly<
  Record<AlertItem["kind"], "tasksDue" | "invites" | "invoices">
> = {
  invoice: "invoices",
  invite: "invites",
  task: "tasksDue",
};

const kindFor = (kind: AlertItem["kind"]) => prefKeyByKind[kind];

export const alertsTestApi = (options: AlertsTestOptions = {}) =>
  testApiHttp({
    rpc: RpcServer.layerHttp({
      group: AlertsRpc,
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        AlertsRpc.toLayer(
          Effect.gen(function* buildAlerts() {
            const prefs = yield* Ref.make<AlertPrefs>(
              options.prefs ?? {
                invoices: true,
                invites: true,
                tasksDue: true,
              }
            );

            const getCalls = yield* Ref.make(0);
            const items = options.items ?? [];

            return {
              "alerts.get": () =>
                Effect.gen(function* getAlerts() {
                  const calls = yield* Ref.updateAndGet(
                    getCalls,
                    Num.increment
                  );

                  if (
                    options.failGetTimes !== undefined &&
                    calls <= options.failGetTimes
                  ) {
                    return yield* new Forbidden({
                      decisionId: "test",
                      message: "Alerts are unavailable.",
                      rules: ["test"],
                    });
                  }

                  const current = yield* Ref.get(prefs);

                  return {
                    counts: {
                      invoices: Arr.length(
                        Arr.filter(items, (item) => item.kind === "invoice")
                      ),
                      invites: Arr.length(
                        Arr.filter(items, (item) => item.kind === "invite")
                      ),
                      openTasks: Arr.length(
                        Arr.filter(items, (item) => item.kind === "task")
                      ),
                    },
                    items: Arr.filter(
                      items,
                      (item) => current[kindFor(item.kind)]
                    ),
                    prefs: current,
                  };
                }),
              "alerts.setPrefs": (patch) =>
                Effect.gen(function* setPrefs() {
                  if (options.failSetPrefs === true) {
                    return yield* new Forbidden({
                      decisionId: "test",
                      message: "You may not change these alerts.",
                      rules: ["scope"],
                    });
                  }

                  const next = {
                    ...(yield* Ref.get(prefs)),
                    ...patch,
                  };

                  yield* Ref.set(prefs, next);

                  return next;
                }),
            };
          })
        )
      )
    ),
  });

export const alertsTestLayer = (api: Layer.Layer<HttpClient.HttpClient>) => {
  const client = ApiClient.layer.pipe(
    Layer.provide(api),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test")),
    Layer.provide(TokenStore.layerMemory)
  );

  return Layer.mergeAll(
    AlertsQuery.layer,
    RetryAlerts.layer,
    SetAlertPrefs.layer
  ).pipe(Layer.provide(client));
};
