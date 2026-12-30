import { expect, layer } from "@effect/vitest";
import { TasksRpc } from "@ns-effect-ui/contracts";
import { Effect, Layer } from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";
import { RpcClient, RpcSerialization } from "effect/rpc";

import { TestApiLive, baseUrl, signUp } from "../support/test-api.ts";

const rpcClient = Effect.fn("rpcClient")(function* rpcClient(token?: string) {
  return yield* RpcClient.make(TasksRpc).pipe(
    Effect.provide(
      RpcClient.layerProtocolHttp({
        transformClient: (client) =>
          token === undefined
            ? client
            : HttpClient.mapRequest(
                client,
                HttpClientRequest.bearerToken(token)
              ),
        url: `${baseUrl}/rpc`,
      }).pipe(
        Layer.provide(
          Layer.succeed(
            RpcSerialization.RpcSerialization,
            RpcSerialization.json
          )
        )
      )
    )
  );
});

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "concurrent two-user isolation",
  (it) => {
    it.effect(
      "two users calling tasks.list concurrently each see only their own rows",
      () =>
        Effect.gen(function* concurrentIsolation() {
          const first = yield* signUp("concurrent-first@example.com");
          const second = yield* signUp("concurrent-second@example.com");

          const firstClient = yield* rpcClient(first.token);
          const secondClient = yield* rpcClient(second.token);

          yield* firstClient["tasks.create"]({
            priority: "normal",
            tag: "Core",
            title: "First user task",
          });
          yield* secondClient["tasks.create"]({
            priority: "normal",
            tag: "Core",
            title: "Second user task",
          });

          const [firstList, secondList] = yield* Effect.all(
            [firstClient["tasks.list"]({}), secondClient["tasks.list"]({})],
            { concurrency: "unbounded" }
          );

          expect(Arr.map(firstList, (task) => task.title)).toEqual([
            "First user task",
          ]);
          expect(Arr.map(secondList, (task) => task.title)).toEqual([
            "Second user task",
          ]);
        })
    );
  }
);
