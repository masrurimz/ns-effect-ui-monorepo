import {
  Config,
  Context,
  Effect,
  Layer,
  Option,
  Predicate,
  Schedule,
  Schema,
  Stream,
} from "effect";
import { Sse } from "effect/encoding";
import { HttpClient, HttpClientError, HttpClientRequest } from "effect/http";
import * as Str from "effect/String";

import type { LlmError } from "./errors.ts";
import { LlmDecodeError } from "./llm-decode-error.ts";
import { LlmHttpError } from "./llm-http-error.ts";
import { LlmNetworkError } from "./llm-network-error.ts";

export { LlmDecodeError, LlmHttpError, LlmNetworkError } from "./errors.ts";

export type { LlmError } from "./errors.ts";

export const LlmChunkSchema = Schema.Struct({
  delta: Schema.String,
  done: Schema.Boolean,
  id: Schema.String,
});

export type LlmChunk = typeof LlmChunkSchema.Type;

const Frame = Schema.Struct({
  choices: Schema.Array(
    Schema.Struct({
      delta: Schema.Struct({ content: Schema.optional(Schema.String) }),
      finish_reason: Schema.NullOr(Schema.String),
    })
  ),
  id: Schema.String,
});

export class LlmProvider extends Context.Service<
  LlmProvider,
  { readonly complete: (prompt: string) => Stream.Stream<LlmChunk, LlmError> }
>()("@ns-effect-ui/llm/LlmProvider") {
  static readonly layerSimulated = Layer.succeed(
    LlmProvider,
    LlmProvider.of({
      complete: (prompt) => {
        let total = 0;

        for (const char of prompt) {
          total += Option.getOrElse(Str.codePointAt(char, 0), () => 0);
        }

        const id = `chatcmpl-sim-${total}`;

        return Stream.fromIterable([
          { delta: `SIM-${prompt}`, done: false, id },
          { delta: "", done: true, id },
        ]);
      },
    })
  );

  static readonly layer = Layer.effect(
    LlmProvider,
    Effect.gen(function* makeProvider() {
      const baseUrl = yield* Config.URL("LLM_BASE_URL");

      const model = yield* Config.String("LLM_MODEL").pipe(
        Config.withDefault("deterministic")
      );

      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequest(HttpClientRequest.prependUrl(baseUrl.toString())),
        HttpClient.filterStatusOk
      );

      const requestCompletion = (prompt: string) =>
        Effect.gen(function* fetchCompletion() {
          const response = yield* client.execute(
            HttpClientRequest.post("/v1/chat/completions").pipe(
              HttpClientRequest.bodyJsonUnsafe({
                messages: [{ content: prompt, role: "user" }],
                model,
                stream: true,
              })
            )
          );

          return response.stream.pipe(
            Stream.decodeText(),
            Stream.pipeThroughChannel(Sse.decode()),
            Stream.filter((event) => Str.trim(event.data) !== "[DONE]"),
            Stream.mapEffect((event) =>
              Schema.decodeEffect(Schema.fromJsonString(Frame))(
                event.data
              ).pipe(
                Effect.map((frame) => {
                  const [choice] = frame.choices;

                  return {
                    delta: choice?.delta.content ?? "",
                    done:
                      choice?.finish_reason !== null &&
                      choice?.finish_reason !== undefined,
                    id: frame.id,
                  };
                })
              )
            ),
            Stream.takeUntil((chunk) => chunk.done),
            Stream.mapError((cause) => new LlmDecodeError({ cause }))
          );
        });

      const complete = (prompt: string): Stream.Stream<LlmChunk, LlmError> =>
        Stream.unwrap(
          requestCompletion(prompt).pipe(
            Effect.timeout("30 seconds"),
            Effect.mapError((cause) =>
              cause instanceof HttpClientError.HttpClientError &&
              cause.response !== undefined
                ? new LlmHttpError({ status: cause.response.status })
                : new LlmNetworkError({ cause })
            ),
            Effect.retry(($) =>
              $(Schedule.exponential("200 millis")).pipe(
                Schedule.while(({ input }) =>
                  Predicate.isTagged(input, "LlmNetworkError")
                ),
                Schedule.upTo({ times: 3 })
              )
            )
          )
        );

      return LlmProvider.of({ complete });
    })
  );
}
