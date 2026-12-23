import {
  AuthBackendError,
  CurrentUser,
  RequestedTenant,
  Unauthorized,
} from "@ns-effect-ui/domain";
import { Effect, Layer, Option } from "effect";
import { HttpServerRequest } from "effect/http";
import { HttpApiMiddleware, HttpApiSecurity } from "effect/http-api";

import { CurrentUserProvider } from "./current-user-provider.ts";

export class CurrentUserHttp extends HttpApiMiddleware.Service<
  CurrentUserHttp,
  {
    readonly provides: CurrentUser | RequestedTenant;
    readonly requires: CurrentUserProvider;
  }
>()("contracts/CurrentUserHttp", {
  error: [Unauthorized, AuthBackendError],
  security: { bearer: HttpApiSecurity.bearer },
}) {}

export const CurrentUserHttpLive = Layer.effect(
  CurrentUserHttp,
  Effect.gen(function* makeCurrentUserHttp() {
    const provider = yield* CurrentUserProvider;

    return CurrentUserHttp.of({
      bearer: (httpEffect) =>
        Effect.gen(function* runCurrentUserHttp() {
          const request = yield* HttpServerRequest.HttpServerRequest;
          const user = yield* provider.get(request.headers);

          return yield* Effect.provideService(
            Effect.provideService(httpEffect, CurrentUser, user),
            RequestedTenant,
            Option.fromUndefinedOr(request.headers["x-tenant-id"])
          ).pipe(Effect.annotateLogs({ "user.id": user.id }));
        }),
    });
  })
);
