import { expect, it } from "@effect/vitest";
import { Unauthorized } from "@ns-effect-ui/domain";
import { Effect, Layer, Option, Predicate, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

import { TokenStore } from "../auth/token-store.ts";
import { AccessClient } from "./access-client.ts";
import type { AccessApiFailure } from "./access-client.ts";
import { ApiBaseUrl } from "./api-base-url.ts";

type FetchFn = (
  input: URL | RequestInfo,
  init?: RequestInit
) => Promise<Response>;

const unauthorizedFetch: FetchFn = () =>
  Promise.resolve(
    Response.json(
      Schema.encodeOption(Unauthorized)(
        Unauthorized.make({ message: "Unauthorized" })
      ).pipe(Option.getOrElse(() => ({}))),
      { status: 401 }
    )
  );

const serverErrorFetch: FetchFn = () =>
  Promise.resolve(new Response("", { status: 500 }));

const transportFetch: FetchFn = () =>
  Promise.reject(new TypeError("fetch failed"));

const messageOf = (fetchFn: FetchFn) =>
  Effect.gen(function* readMessage() {
    const client = yield* AccessClient;
    const result = yield* Effect.result(client.listMembers);

    if (!Predicate.isTagged("Failure")(result)) {
      return "no failure";
    }

    const failure: AccessApiFailure = result.failure;

    return `${failure.code}: ${failure.message}`;
  }).pipe(
    Effect.provide(
      AccessClient.layer.pipe(
        Layer.provideMerge(TokenStore.layerMemory),
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetchFn)),
        Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
      )
    )
  );

it.effect("asks to sign in again when the session has expired", () =>
  Effect.gen(function* test() {
    expect(yield* messageOf(unauthorizedFetch)).toBe(
      "unauthorized: Sign in again to continue."
    );
  })
);

it.effect("does not blame the connection when the server fails", () =>
  Effect.gen(function* test() {
    expect(yield* messageOf(serverErrorFetch)).toBe(
      "unknown: Something went wrong. Try again."
    );
  })
);

it.effect("blames the connection only when the request cannot be sent", () =>
  Effect.gen(function* test() {
    expect(yield* messageOf(transportFetch)).toBe(
      "network: Cannot reach the server. Check your connection."
    );
  })
);
