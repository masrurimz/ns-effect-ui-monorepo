import {
  AuthBackendError,
  CurrentUser,
  RequestedTenant,
  Unauthorized,
} from "@ns-effect-ui/domain";
import { Effect, Layer, Option, Schema } from "effect";
import { RpcMiddleware } from "effect/rpc";

import { CurrentUserProvider } from "./current-user-provider.ts";

export class CurrentUserRpc extends RpcMiddleware.Service<
  CurrentUserRpc,
  {
    readonly provides: CurrentUser | RequestedTenant;
    readonly requires: CurrentUserProvider;
  }
>()("contracts/CurrentUserRpc", {
  error: Schema.Union([Unauthorized, AuthBackendError]),
}) {}

export const CurrentUserRpcLive = Layer.effect(
  CurrentUserRpc,
  Effect.gen(function* makeCurrentUserRpc() {
    const provider = yield* CurrentUserProvider;

    return CurrentUserRpc.of((effect, options) =>
      Effect.gen(function* runCurrentUserRpc() {
        const user = yield* provider.get(options.headers);

        return yield* Effect.provideService(
          Effect.provideService(effect, CurrentUser, user),
          RequestedTenant,
          Option.fromUndefinedOr(options.headers["x-tenant-id"])
        ).pipe(Effect.annotateLogs({ "user.id": user.id }));
      })
    );
  })
);
