import { expect, it } from "@effect/vitest";
import { Effect, Layer, Option, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import * as Redacted from "effect/Redacted";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { AuthClient } from "./auth-client.ts";
import { TokenStore } from "./token-store.ts";

it.effect("sends the trimmed name on sign-up and no name on sign-in", () => {
  const bodies: string[] = [];

  const layer = AuthClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerTest()),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(
      Layer.succeed(FetchHttpClient.Fetch, (request, init) =>
        new Request(request, init).text().then((text) => {
          bodies.push(text);

          return Response.json(
            {
              token: "test-token",
              user: {
                email: "dewi@example.com",
                id: "user-1",
                name: "Dewi Lestari",
              },
            },
            { status: 200 }
          );
        })
      )
    ),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

  return Effect.gen(function* test() {
    const authClient = yield* AuthClient;

    yield* authClient.signUp({
      email: "dewi@example.com",
      name: "  Dewi Lestari  ",
      password: Redacted.make("password-123"),
    });
    yield* authClient.signIn({
      email: "dewi@example.com",
      password: Redacted.make("password-123"),
    });

    expect(bodies).toHaveLength(2);

    const firstBody: unknown = yield* Schema.decodeEffect(
      Schema.fromJsonString(Schema.Unknown)
    )(bodies[0] ?? "");

    const secondBody: unknown = yield* Schema.decodeEffect(
      Schema.fromJsonString(Schema.Unknown)
    )(bodies[1] ?? "");

    expect(firstBody).toMatchObject({
      email: "dewi@example.com",
      name: "Dewi Lestari",
      password: "password-123",
    });
    expect(secondBody).not.toHaveProperty("name");
  }).pipe(Effect.provide(layer));
});

it.effect("clears the token and stored workspace on sign out", () =>
  Effect.gen(function* test() {
    const authClient = yield* AuthClient;
    const tokenStore = yield* TokenStore;

    yield* tokenStore.set(Option.some(Redacted.make("test-token")));
    yield* authClient.signOut;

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
