import { AppRpc } from "@ns-effect-ui/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import { RpcClient, RpcSerialization } from "effect/rpc";
import type { RpcClientError } from "effect/rpc";
import { Query } from "effect/ui";

import { SessionQuery } from "../auth/session.ts";
import { TokenStore } from "../auth/token-store.ts";
import { ApiBaseUrl, normalizeApiBaseUrl } from "./api-base-url.ts";
import { recoverProtocol } from "./recover-protocol.ts";
import { ensureWorkspace, fetchWorkspaces } from "./workspace-retry.ts";

export type AppRpcClient = RpcClient.FromGroup<
  typeof AppRpc,
  RpcClientError.RpcClientError
>;

export class ApiClient extends Context.Service<ApiClient, AppRpcClient>()(
  "shared/ApiClient"
) {
  static readonly layer = Layer.effect(
    ApiClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;
      const httpClient = yield* HttpClient.HttpClient;
      const baseUrl = normalizeApiBaseUrl(yield* ApiBaseUrl);

      const clearSession = Effect.gen(function* clearSession() {
        yield* tokenStore.set(Option.none());
        yield* tokenStore.setTenant(Option.none());

        const cache = yield* Effect.serviceOption(Query.Cache);

        if (Option.isSome(cache)) {
          yield* SessionQuery.invalidate().pipe(
            Effect.provideService(Query.Cache, cache.value)
          );
        }
      });

      const protocol = RpcClient.layerProtocolHttp({
        transformClient: HttpClient.mapRequestEffect((request) =>
          Effect.gen(function* addAuthHeaders() {
            const token = yield* tokenStore.get;
            const tenant = yield* tokenStore.getTenant;

            const authorized = Option.match(token, {
              onNone: () => request,
              onSome: (value) => HttpClientRequest.bearerToken(request, value),
            });

            return Option.match(tenant, {
              onNone: () => authorized,
              onSome: (value) =>
                HttpClientRequest.setHeader(
                  authorized,
                  "x-tenant-id",
                  Redacted.value(value)
                ),
            });
          })
        ),
        url: `${baseUrl}/rpc`,
      }).pipe(Layer.provide(RpcSerialization.layerJson));

      const recovered = Layer.effect(
        RpcClient.Protocol,
        recoverProtocol({
          onTenantMissing: ensureWorkspace(
            tokenStore,
            fetchWorkspaces(tokenStore, httpClient, baseUrl)
          ),
          onUnauthorized: clearSession,
        })
      ).pipe(Layer.provide(protocol));

      return yield* RpcClient.make(AppRpc).pipe(Effect.provide(recovered));
    })
  );
}
