import { expect, it } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { FetchHttpClient } from "effect/http";
import * as Redacted from "effect/Redacted";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { AuthClient } from "./auth-client.ts";
import { TokenStore } from "./token-store.ts";

it.effect("clears the token and stored workspace on sign out", () =>
  Effect.gen(function* test() {
    const authClient = yield* AuthClient;
    const tokenStore = yield* TokenStore;

    yield* tokenStore.set(Option.some(Redacted.make("test-token")));
    yield* authClient.signOut();

    expect(Option.isNone(yield* tokenStore.get)).toBe(true);
    expect(Option.isNone(yield* tokenStore.getTenant)).toBe(true);
  }).pipe(
    Effect.provide(
      AuthClient.layer.pipe(
        Layer.provideMerge(TokenStore.layerTest("tenant-chair")),
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(
          Layer.succeed(FetchHttpClient.Fetch, () =>
            Promise.resolve(new Response("", { status: 200 }))
          )
        ),
        Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
      )
    )
  )
);
