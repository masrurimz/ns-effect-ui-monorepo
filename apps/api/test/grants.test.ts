import { expect, layer } from "@effect/vitest";
import { GrantsSchema } from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";

import { TestApiLive, baseUrl, signUp } from "./support/test-api.ts";

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "access grants over http",
  (it) => {
    it.effect(
      "returns the caller's compiled grants for the current tenant",
      () =>
        Effect.gen(function* fetchGrants() {
          const { token, userId } = yield* signUp("grants@example.com");

          const response = yield* HttpClient.execute(
            HttpClientRequest.get(`${baseUrl}/api/access/grants`).pipe(
              HttpClientRequest.bearerToken(token)
            )
          );

          expect(response.status).toBe(200);

          const grants = yield* Schema.decodeUnknownEffect(GrantsSchema)(
            yield* response.json
          );

          expect(grants.subject).toEqual({ id: userId, type: "User" });
          expect(grants.version.length).toBeGreaterThan(0);
          expect(
            Arr.some(grants.grants, (grant) => grant.action === "task.read")
          ).toBe(true);

          return grants;
        })
    );

    it.effect("refuses an anonymous caller with 401", () =>
      Effect.gen(function* anonymous() {
        const response = yield* HttpClient.get(`${baseUrl}/api/access/grants`);

        expect(response.status).toBe(401);

        return response;
      })
    );
  }
);
