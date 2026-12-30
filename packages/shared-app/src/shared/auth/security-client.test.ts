import { expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import * as Arr from "effect/Array";
import { FetchHttpClient } from "effect/http";
import * as Str from "effect/String";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { SecurityClient } from "./security-client.ts";
import { TokenStore } from "./token-store.ts";

interface RecordedRequest {
  readonly authorization: string | null;
  readonly body: string;
  readonly path: string;
}

const layerWithFetch = (
  handler: (request: RecordedRequest) => Promise<Response>,
  recorded: RecordedRequest[]
) =>
  SecurityClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerTest()),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(
      Layer.succeed(FetchHttpClient.Fetch, (request, init) => {
        const incoming = new Request(request, init);

        return incoming.text().then((body) => {
          const entry: RecordedRequest = {
            authorization: incoming.headers.get("authorization"),
            body,
            path: new URL(incoming.url).pathname,
          };

          recorded.push(entry);

          return handler(entry);
        });
      })
    ),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

it.effect(
  "lists sessions by id from the token-free endpoint and revokes by id",
  () =>
    Effect.gen(function* test() {
      const recorded: RecordedRequest[] = [];

      const layer = layerWithFetch((request) => {
        if (request.path === "/api/auth/security/sessions") {
          return Promise.resolve(
            Response.json([
              {
                createdAt: "2026-12-30T00:00:00.000Z",
                expiresAt: "2027-01-06T00:00:00.000Z",
                id: "current-session",
                ipAddress: "127.0.0.1",
                isCurrent: true,
                updatedAt: "2026-12-30T01:00:00.000Z",
                userAgent: "TestAgent/1.0",
              },
              {
                createdAt: "2026-12-29T00:00:00.000Z",
                expiresAt: "2027-01-05T00:00:00.000Z",
                id: "other-session",
                ipAddress: "127.0.0.1",
                isCurrent: false,
                updatedAt: "2026-12-29T23:00:00.000Z",
                userAgent: "TestAgent/1.0",
              },
            ])
          );
        }

        if (request.path === "/api/auth/security/sessions/revoke") {
          return Promise.resolve(Response.json({ status: true }));
        }

        return Promise.resolve(
          Response.json({ error: "unexpected" }, { status: 404 })
        );
      }, recorded);

      const client = yield* SecurityClient.pipe(Effect.provide(layer));

      const sessions = yield* client.listSessions;

      expect(sessions).toHaveLength(2);
      expect(sessions[0]?.id).toBe("current-session");
      expect(sessions[0]?.isCurrent).toBe(true);
      expect(sessions[1]?.id).toBe("other-session");
      expect(sessions[1]?.isCurrent).toBe(false);

      yield* client.revokeSession("other-session");

      expect(Arr.map(recorded, (entry) => entry.path)).toEqual([
        "/api/auth/security/sessions",
        "/api/auth/security/sessions",
        "/api/auth/security/sessions/revoke",
      ]);
      expect(recorded[2]?.body).toBe('{"sessionId":"other-session"}');
    })
);

it.effect("refuses to revoke the current session by id", () =>
  Effect.gen(function* test() {
    const recorded: RecordedRequest[] = [];

    const layer = layerWithFetch((request) => {
      if (request.path === "/api/auth/security/sessions") {
        return Promise.resolve(
          Response.json([
            {
              createdAt: "2026-12-30T00:00:00.000Z",
              expiresAt: "2027-01-06T00:00:00.000Z",
              id: "current-session",
              ipAddress: "127.0.0.1",
              isCurrent: true,
              updatedAt: "2026-12-30T01:00:00.000Z",
              userAgent: "TestAgent/1.0",
            },
          ])
        );
      }

      return Promise.resolve(
        Response.json({ error: "unexpected" }, { status: 404 })
      );
    }, recorded);

    const client = yield* SecurityClient.pipe(Effect.provide(layer));

    const result = yield* Effect.result(
      client.revokeSession("current-session")
    );

    expect(result._tag).toBe("Failure");
    expect(recorded).toHaveLength(1);
  })
);

it.effect("refuses an unknown session id without calling revoke", () =>
  Effect.gen(function* test() {
    const recorded: RecordedRequest[] = [];

    const layer = layerWithFetch(
      () =>
        Promise.resolve(
          Response.json([
            {
              createdAt: "2026-12-30T00:00:00.000Z",
              expiresAt: "2027-01-06T00:00:00.000Z",
              id: "current-session",
              ipAddress: "127.0.0.1",
              isCurrent: true,
              updatedAt: "2026-12-30T01:00:00.000Z",
              userAgent: "TestAgent/1.0",
            },
          ])
        ),
      recorded
    );

    const client = yield* SecurityClient.pipe(Effect.provide(layer));

    const result = yield* Effect.result(client.revokeSession("missing-id"));

    expect(result._tag).toBe("Failure");
    expect(
      Arr.filter(recorded, (entry) => Str.endsWith("/revoke")(entry.path))
    ).toHaveLength(0);
  })
);

it.effect("hasPassword reads list-accounts only", () =>
  Effect.gen(function* test() {
    const layer = layerWithFetch(
      (request) =>
        Promise.resolve(
          request.path === "/api/auth/list-accounts"
            ? Response.json([{ providerId: "credential" }])
            : Response.json({ error: "unexpected" }, { status: 404 })
        ),
      []
    );

    const client = yield* SecurityClient.pipe(Effect.provide(layer));

    expect(yield* client.hasPassword).toBe(true);
  })
);
