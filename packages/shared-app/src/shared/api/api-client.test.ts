import { expect, it } from "@effect/vitest";
import { Unauthorized } from "@ns-effect-ui/domain";
import { Effect, Layer, Option, Predicate } from "effect";
import { FetchHttpClient } from "effect/http";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";
import { TestQuery } from "effect/ui/testing";

import { AuthClient } from "../auth/auth-client.ts";
import { SessionQuery } from "../auth/session.ts";
import { TokenStore } from "../auth/token-store.ts";
import { ApiBaseUrl } from "./api-base-url.ts";
import { ApiClient } from "./api-client.ts";

type FetchFn = (
  input: URL | RequestInfo,
  init?: RequestInit
) => Promise<Response>;

const RpcRequestSchema = Schema.Struct({ id: Schema.Finite });

const FailCauseSchema = Schema.TaggedStruct("Fail", { error: Unauthorized });

const FailureExitSchema = Schema.TaggedStruct("Failure", {
  cause: Schema.Array(FailCauseSchema),
});

const ExitEnvelopeSchema = Schema.TaggedStruct("Exit", {
  exit: FailureExitSchema,
  requestId: Schema.Finite,
});

const unauthorizedFetch: FetchFn = (input, init) =>
  new Request(input, init).text().then((bodyText) => {
    const parsed: unknown = Option.getOrUndefined(
      Schema.decodeOption(Schema.fromJsonString(Schema.Unknown))(bodyText)
    );

    const requestId = Schema.decodeUnknownOption(RpcRequestSchema)(parsed).pipe(
      Option.map((request) => request.id),
      Option.getOrElse(() => 0)
    );

    const envelope = ExitEnvelopeSchema.make({
      exit: FailureExitSchema.make({
        cause: [
          FailCauseSchema.make({
            error: new Unauthorized({ message: "Unauthorized" }),
          }),
        ],
      }),
      requestId,
    });

    const body = Schema.encodeOption(ExitEnvelopeSchema)(envelope).pipe(
      Option.getOrElse(() => ({}))
    );

    return Response.json(body);
  });

const serverErrorFetch: FetchFn = () =>
  Promise.resolve(new Response("", { status: 500 }));

const makeStaleSessionClients = (fetchFn: FetchFn) =>
  Layer.mergeAll(ApiClient.layer, SessionQuery.layer).pipe(
    Layer.provideMerge(TokenStore.layerMemory),
    Layer.provideMerge(TestQuery.layer()),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetchFn)),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

it.effect("sends the token obtained after the RPC client is built", () => {
  const authorization: (string | null)[] = [];

  const fetchLayer = Layer.succeed(FetchHttpClient.Fetch, (input, init) => {
    const request = new Request(input, init);
    authorization.push(request.headers.get("authorization"));

    if (Str.endsWith(request.url, "/api/auth/sign-in/email")) {
      return Promise.resolve(
        Response.json(
          {
            user: {
              email: "user@example.com",
              id: "1",
              name: "user@example.com",
            },
          },
          {
            headers: { "set-auth-token": "test-token-user@example.com" },
            status: 200,
          }
        )
      );
    }

    return Promise.resolve(new Response("", { status: 401 }));
  });

  const clients = Layer.mergeAll(ApiClient.layer, AuthClient.layer).pipe(
    Layer.provideMerge(TokenStore.layerMemory),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(fetchLayer),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

  return Effect.gen(function* test() {
    const client = yield* ApiClient;
    const auth = yield* AuthClient;
    yield* auth.signIn({
      email: "user@example.com",
      password: Redacted.make("password-123"),
    });
    yield* Effect.result(client["tasks.list"]({}));
    expect(authorization).toEqual([null, "Bearer test-token-user@example.com"]);
  }).pipe(Effect.provide(clients));
});

it.effect(
  "clears a stale token and signs out when the API rejects the session",
  () =>
    Effect.gen(function* test() {
      const client = yield* ApiClient;
      const tokenStore = yield* TokenStore;
      yield* tokenStore.set(Option.some(Redacted.make("stale-token")));
      expect(yield* SessionQuery.get({})).toBe(true);

      const result = yield* Effect.result(client["tasks.list"]({}));

      expect(result._tag).toBe("Failure");

      expect(
        Predicate.isTagged("Failure")(result) &&
          Predicate.isTagged("Unauthorized")(result.failure)
      ).toBe(true);

      expect(Option.isNone(yield* tokenStore.get)).toBe(true);
      expect(yield* SessionQuery.get({})).toBe(false);
    }).pipe(Effect.provide(makeStaleSessionClients(unauthorizedFetch)))
);

it.effect("keeps the token when the API fails for another reason", () =>
  Effect.gen(function* test() {
    const client = yield* ApiClient;
    const tokenStore = yield* TokenStore;
    yield* tokenStore.set(Option.some(Redacted.make("valid-token")));
    expect(yield* SessionQuery.get({})).toBe(true);

    const result = yield* Effect.result(client["tasks.list"]({}));

    expect(result._tag).toBe("Failure");

    expect(
      Predicate.isTagged("Failure")(result) &&
        Predicate.isTagged("RpcClientError")(result.failure)
    ).toBe(true);

    expect(Option.isSome(yield* tokenStore.get)).toBe(true);
    expect(yield* SessionQuery.get({})).toBe(true);
  }).pipe(Effect.provide(makeStaleSessionClients(serverErrorFetch)))
);
