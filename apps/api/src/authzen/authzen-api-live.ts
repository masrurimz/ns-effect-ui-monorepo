import { AuthZenApi } from "@ns-effect-ui/contracts";
import { Config, Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { subjectRunner } from "../access/request-services.ts";
import {
  authZenConfiguration,
  evaluate,
  evaluateMany,
} from "./authzen-handlers.ts";

export const authZenHandlersLive = HttpApiBuilder.group(
  AuthZenApi,
  "authzen",
  Effect.fn(function* buildAuthZenHandlers(handlers) {
    const withSubject = yield* subjectRunner;

    return handlers.handleAll({
      evaluation: ({ payload }) =>
        withSubject(evaluate(payload)).pipe(
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      evaluations: ({ payload }) =>
        withSubject(evaluateMany(payload)).pipe(
          Effect.catchTag("DatabaseError", Effect.die)
        ),
    });
  })
);

export const authZenMetadataLive = HttpApiBuilder.group(
  AuthZenApi,
  "metadata",
  Effect.fn(function* buildAuthZenMetadata(handlers) {
    const url = yield* Config.URL("BETTER_AUTH_URL");
    const configuration = authZenConfiguration(url.origin);

    return handlers.handleAll({
      configuration: () => Effect.succeed(configuration),
    });
  })
);

export const authZenApiLive = HttpApiBuilder.layer(AuthZenApi).pipe(
  Layer.provide(authZenHandlersLive),
  Layer.provide(authZenMetadataLive)
);
