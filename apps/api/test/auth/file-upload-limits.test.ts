import { expect, layer } from "@effect/vitest";
import { FilesRpc, ProjectsRpc } from "@ns-effect-ui/contracts";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { RpcClient, RpcSerialization } from "effect/rpc";
import * as Str from "effect/String";

import {
  TestApiLive,
  baseUrl,
  clearTestMails,
  signUp,
} from "../support/test-api.ts";

const rpcLayer = (token: string) =>
  RpcClient.layerProtocolHttp({
    transformClient: (client) =>
      HttpClient.mapRequest(client, HttpClientRequest.bearerToken(token)),
    url: `${baseUrl}/rpc`,
  }).pipe(
    Layer.provide(
      Layer.succeed(RpcSerialization.RpcSerialization, RpcSerialization.json)
    )
  );

const bytesOf = (byteLength: number) => new Uint8Array(byteLength).fill(0x61);

const makeProject = Effect.fn("makeProject")(function* makeProject(
  token: string
) {
  const projects = yield* RpcClient.make(ProjectsRpc).pipe(
    Effect.provide(rpcLayer(token))
  );

  const created = yield* projects["projects.create"]({
    name: "Limits",
    note: "",
  });

  return created.id;
});

const upload = Effect.fn("upload")(function* upload(
  token: string,
  projectId: string,
  input: {
    readonly byteLength: number;
    readonly mime: string;
    readonly name: string;
  }
) {
  const files = yield* RpcClient.make(FilesRpc).pipe(
    Effect.provide(rpcLayer(token))
  );

  return yield* Effect.exit(
    files["files.upload"]({
      bytes: bytesOf(input.byteLength),
      mime: input.mime,
      name: input.name,
      projectId,
    })
  );
});

layer(TestApiLive, { excludeTestServices: true, timeout: "180 seconds" })(
  "upload name and mime limits",
  (it) => {
    it.effect("refuses names with paths, controls, or excess length", () =>
      Effect.gen(function* badNames() {
        clearTestMails();
        const { token } = yield* signUp("limits-names@example.com");
        const projectId = yield* makeProject(token);

        for (const name of [
          "a/b.txt",
          "a\\b.txt",
          "bad\u0001name.txt",
          Str.repeat("x", 121),
          "",
        ]) {
          const result = yield* upload(token, projectId, {
            byteLength: 4,
            mime: "text/plain",
            name,
          });

          expect(result._tag).toBe("Failure");
        }
      })
    );

    it.effect("refuses malformed or over-long mimes", () =>
      Effect.gen(function* badMimes() {
        clearTestMails();
        const { token } = yield* signUp("limits-mimes@example.com");
        const projectId = yield* makeProject(token);

        for (const mime of [
          "text",
          "text/",
          "/plain",
          "text /plain",
          Str.repeat("text/plain", 40),
        ]) {
          const result = yield* upload(token, projectId, {
            byteLength: 4,
            mime,
            name: "ok.txt",
          });

          expect(result._tag).toBe("Failure");
        }

        const good = yield* upload(token, projectId, {
          byteLength: 4,
          mime: "image/svg+xml",
          name: "ok.svg",
        });

        expect(good._tag).toBe("Success");
      })
    );

    it.effect(
      "refuses an encoded body over the file limit before decoding",
      () =>
        Effect.gen(function* oversize() {
          clearTestMails();
          const { token } = yield* signUp("limits-size@example.com");
          const projectId = yield* makeProject(token);

          const result = yield* upload(token, projectId, {
            byteLength: 5 * 1024 * 1024 + 1,
            mime: "text/plain",
            name: "big.txt",
          });

          expect(result._tag).toBe("Failure");
        })
    );

    it.effect("still accepts a file of exactly five megabytes", () =>
      Effect.gen(function* exactLimit() {
        clearTestMails();
        const { token } = yield* signUp("limits-exact@example.com");
        const projectId = yield* makeProject(token);

        const result = yield* upload(token, projectId, {
          byteLength: 5 * 1024 * 1024,
          mime: "application/octet-stream",
          name: "max.bin",
        });

        expect(result._tag).toBe("Success");
      })
    );
  }
);

layer(TestApiLive, { excludeTestServices: true, timeout: "180 seconds" })(
  "upload body limit over http",
  (it) => {
    it.effect("a body over the server limit is refused", () =>
      Effect.gen(function* overLimit() {
        clearTestMails();
        const { token } = yield* signUp("limits-body@example.com");

        const response = yield* HttpClient.execute(
          HttpClientRequest.post(`${baseUrl}/rpc`).pipe(
            HttpClientRequest.setHeader("authorization", `Bearer ${token}`),
            HttpClientRequest.bodyJsonUnsafe({
              jsonrpc: "2.0",
              method: "files.upload",
              params: {
                bytes: Str.repeat("A", 9 * 1024 * 1024),
                mime: "text/plain",
                name: "huge.txt",
                projectId: "does-not-matter",
              },
              id: 1,
            })
          )
        );

        expect(response.status).toBe(413);
      })
    );
  }
);
