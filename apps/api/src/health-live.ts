import { Api } from "@ns-effect-ui/contracts";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

export const healthLive = HttpApiBuilder.group(Api, "health", (endpoints) =>
  endpoints.handle("health", () => Effect.succeed({ status: "ok" as const }))
);
