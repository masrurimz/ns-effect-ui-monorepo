import { WorkspaceRpc } from "@ns-effect-ui/contracts";
import type { WorkspaceView } from "@ns-effect-ui/domain";
import { DatabaseError, Forbidden } from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import type { HttpClient } from "effect/http";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Ref from "effect/Ref";
import { RpcServer } from "effect/rpc";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { ApiClient } from "../api/api-client.ts";
import { RetryWorkspaceView } from "../api/retry-workspace-view.ts";
import { UpdateWorkspace } from "../api/update-workspace.ts";
import { WorkspaceViewQuery } from "../api/workspace-query.ts";
import { TokenStore } from "../auth/token-store.ts";
import { testApiHttp } from "./test-api.ts";

export interface WorkspaceTestOptions {
  readonly failGetTimes?: number | undefined;
  readonly failUpdate?: boolean | undefined;
  readonly neverGet?: boolean | undefined;
  readonly view?: WorkspaceView | undefined;
}

export const defaultWorkspaceView: WorkspaceView = {
  can: { createProject: true, update: true },
  hue: "blue",
  name: "Studio Ruang",
  tenantId: "tenant-1",
};

export const workspaceTestApi = (options: WorkspaceTestOptions = {}) =>
  testApiHttp({
    rpc: RpcServer.layerHttp({
      group: WorkspaceRpc,
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        WorkspaceRpc.toLayer(
          Effect.gen(function* buildWorkspace() {
            const view = yield* Ref.make<WorkspaceView>(
              options.view ?? defaultWorkspaceView
            );

            const getCalls = yield* Ref.make(0);

            return {
              "workspace.get": () =>
                options.neverGet === true
                  ? Effect.never
                  : Effect.gen(function* getWorkspace() {
                      const calls = yield* Ref.updateAndGet(
                        getCalls,
                        Num.increment
                      );

                      if (
                        options.failGetTimes !== undefined &&
                        calls <= options.failGetTimes
                      ) {
                        return yield* new DatabaseError({
                          cause: "offline",
                        });
                      }

                      return yield* Ref.get(view);
                    }),
              "workspace.update": (patch) =>
                Effect.gen(function* updateWorkspace() {
                  if (options.failUpdate === true) {
                    return yield* new Forbidden({
                      decisionId: "test",
                      message: "You may not change this workspace.",
                      rules: ["scope"],
                    });
                  }

                  const current = yield* Ref.get(view);

                  const next: WorkspaceView = {
                    ...current,
                    hue: patch.hue ?? current.hue,
                    name: patch.name ?? current.name,
                  };

                  yield* Ref.set(view, next);

                  return {
                    hue: next.hue,
                    name: next.name,
                    roleKey: "member",
                    tenantId: next.tenantId,
                  };
                }),
            };
          })
        )
      )
    ),
  });

export const workspaceTestLayer = (api: Layer.Layer<HttpClient.HttpClient>) => {
  const client = ApiClient.layer.pipe(
    Layer.provide(api),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test")),
    Layer.provide(TokenStore.layerMemory)
  );

  return Layer.mergeAll(
    WorkspaceViewQuery.layer,
    RetryWorkspaceView.layer,
    UpdateWorkspace.layer
  ).pipe(Layer.provide(client));
};
