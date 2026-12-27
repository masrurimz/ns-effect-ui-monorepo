import { expect, it } from "@effect/vitest";
import { ConfigProvider, Effect, Layer, Schema, Stream } from "effect";
import * as Arr from "effect/Array";
import { FetchHttpClient } from "effect/http";

import { LlmHttpError, LlmProvider } from "../src/index.ts";

const complete = Effect.fn("complete")(function* complete(prompt: string) {
  const provider = yield* LlmProvider;

  return yield* Stream.runCollect(provider.complete(prompt));
});

const httpLayer = (fetchValue: typeof fetch) =>
  LlmProvider.layer.pipe(
    Layer.provide(
      FetchHttpClient.layer.pipe(
        Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetchValue))
      )
    ),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({ LLM_BASE_URL: "http://llm.test" })
      )
    )
  );

it.effect("simulated layer returns deterministic chunks", () =>
  Effect.gen(function* simulated() {
    const chunks = yield* complete("hello").pipe(
      Effect.provide(LlmProvider.layerSimulated)
    );

    expect([...chunks]).toEqual([
      { delta: "SIM-hello", done: false, id: "chatcmpl-sim-532" },
      { delta: "", done: true, id: "chatcmpl-sim-532" },
    ]);
  })
);

it.effect("http layer decodes an OpenAI-compatible stream", () =>
  Effect.gen(function* httpSuccess() {
    const frames = [
      {
        choices: [{ delta: { content: "Hello" }, finish_reason: null }],
        id: "chatcmpl-1",
      },
      { choices: [{ delta: {}, finish_reason: "stop" }], id: "chatcmpl-1" },
    ];

    const frameLines = yield* Effect.all(
      Arr.map(frames, (frame) =>
        Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown))(frame).pipe(
          Effect.map((json) => `data: ${json}\n\n`)
        )
      )
    );

    const fetchValue = () =>
      Promise.resolve(
        new Response(`${Arr.join(frameLines, "")}data: [DONE]\n\n`, {
          headers: { "content-type": "text/event-stream" },
        })
      );

    const chunks = yield* complete("hello").pipe(
      Effect.provide(httpLayer(fetchValue))
    );

    expect([...chunks]).toEqual([
      { delta: "Hello", done: false, id: "chatcmpl-1" },
      { delta: "", done: true, id: "chatcmpl-1" },
    ]);
  })
);

it.effect("http layer maps an HTTP failure to LlmHttpError", () =>
  Effect.gen(function* httpFailure() {
    const failure = yield* complete("hello").pipe(
      Effect.provide(
        httpLayer(() =>
          Promise.resolve(new Response("failed", { status: 500 }))
        )
      ),
      Effect.flip
    );

    expect(failure).toBeInstanceOf(LlmHttpError);
    expect(failure).toMatchObject({ status: 500 });
  })
);
