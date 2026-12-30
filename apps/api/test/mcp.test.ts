import { expect, layer } from "@effect/vitest";
import { TaskSchema } from "@ns-effect-ui/domain";
import { Effect, Option, Schema } from "effect";
import { McpClient, McpProtocol } from "effect/ai";
import type { McpSchema } from "effect/ai";
import * as Arr from "effect/Array";

import { TestApiLive, baseUrl, signUp } from "./support/test-api.ts";

const requireTool = Effect.fn("requireTool")(
  (tools: readonly McpSchema.Tool[], name: string) =>
    Effect.sync(() =>
      Option.getOrThrowWith(
        Option.fromUndefinedOr(
          Option.getOrUndefined(
            Arr.findFirst(tools, (candidate) => candidate.name === name)
          )
        ),
        () => new Error(`Missing MCP tool ${name}`)
      )
    )
);

const createAndList = Effect.fn("createAndList")(function* createAndList() {
  const client = yield* McpClient.McpClient;
  const tools = yield* client.listTools();

  expect(Arr.map(tools, (tool) => tool.name)).toEqual([
    "tasks.list",
    "tasks.create",
    "tasks.toggle",
    "tasks.delete",
  ]);

  const create = yield* requireTool(tools, "tasks.create");

  const created = yield* client.callTool({
    arguments: { priority: "high", tag: "Core", title: "MCP task" },
    schema: Schema.toCodecJson(TaskSchema),
    tool: create,
  });

  expect(created).toMatchObject({
    done: false,
    priority: "high",
    tag: "Core",
    title: "MCP task",
  });

  const list = yield* requireTool(tools, "tasks.list");

  const listed = yield* client.callTool({
    arguments: {},
    schema: Schema.toCodecJson(
      Schema.Struct({ tasks: Schema.Array(TaskSchema) })
    ),
    tool: list,
  });

  expect(listed.tasks).toEqual([created]);

  return created;
});

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "mcp over http",
  (it) => {
    it.effect("initializes, lists tools, creates and lists tasks", () =>
      Effect.gen(function* chairMcp() {
        const { token } = yield* signUp("chair-mcp@example.com");

        yield* createAndList().pipe(
          Effect.provide(
            McpClient.layerHttp({
              headers: { authorization: `Bearer ${token}` },
              name: "ns-effect-ui-test",
              protocol: McpProtocol.v2025_11_25,
              url: `${baseUrl}/mcp`,
              version: "0.1.0",
            })
          ),
          Effect.scoped
        );
      })
    );

    it.effect("rejects calls without a bearer token", () =>
      Effect.gen(function* anonymousMcp() {
        const failure = yield* Effect.gen(function* anonymous() {
          const client = yield* McpClient.McpClient;
          const tools = yield* client.listTools();
          const create = yield* requireTool(tools, "tasks.create");

          return yield* client.callTool({
            arguments: { priority: "high", tag: "Core", title: "Nope" },
            tool: create,
          });
        }).pipe(
          Effect.provide(
            McpClient.layerHttp({
              name: "ns-effect-ui-test",
              protocol: McpProtocol.v2025_11_25,
              url: `${baseUrl}/mcp`,
              version: "0.1.0",
            })
          ),
          Effect.scoped,
          Effect.flip
        );

        expect(failure._tag).toBe("McpClientError");
      })
    );
  }
);
