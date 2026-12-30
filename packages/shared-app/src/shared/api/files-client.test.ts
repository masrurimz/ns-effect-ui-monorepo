import { expect, it } from "@effect/vitest";
import { FilesRpc } from "@ns-effect-ui/contracts";
import { NotFound } from "@ns-effect-ui/domain";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import * as Arr from "effect/Array";
import { FetchHttpClient } from "effect/http";
import { RpcServer } from "effect/rpc";

import { TokenStore } from "../auth/token-store.ts";
import { testApiHttp } from "../testing/index.ts";
import { ApiBaseUrl } from "./api-base-url.ts";
import { ApiClient } from "./api-client.ts";

const testFilesHttp = (
  seed: readonly {
    readonly id: string;
    readonly mime: string;
    readonly name: string;
    readonly size: number;
  }[] = []
) =>
  testApiHttp({
    rpc: RpcServer.layerHttp({
      group: FilesRpc,
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        FilesRpc.toLayer(
          Effect.gen(function* buildFiles() {
            const now = yield* DateTime.now;

            const files = yield* Ref.make(
              Arr.map(seed, (file) => ({
                ...file,
                bytes: new Uint8Array([0x61, 0x62, 0x63]),
                canDelete: true,
                createdAt: now,
                ownerId: "test-user",
              }))
            );

            return {
              "files.delete": ({ id }) =>
                Effect.gen(function* remove() {
                  const current = yield* Ref.get(files);

                  if (!Arr.some(current, (file) => file.id === id)) {
                    return yield* new NotFound({ id, resourceType: "File" });
                  }

                  yield* Ref.update(
                    files,
                    Arr.filter((file) => file.id !== id)
                  );

                  return true;
                }),
              "files.download": ({ id }) =>
                Effect.gen(function* download() {
                  const current = yield* Ref.get(files);

                  const found = Option.getOrUndefined(
                    Arr.findFirst(current, (file) => file.id === id)
                  );

                  if (found === undefined) {
                    return yield* new NotFound({ id, resourceType: "File" });
                  }

                  return {
                    bytes: found.bytes,
                    mime: "application/octet-stream",
                    name: found.name,
                  };
                }),
              "files.list": () =>
                Effect.gen(function* list() {
                  const current = yield* Ref.get(files);

                  return {
                    canUpload: true,
                    files: Arr.map(current, (file) => ({
                      canDelete: file.canDelete,
                      createdAt: file.createdAt,
                      id: file.id,
                      mime: file.mime,
                      name: file.name,
                      ownerId: file.ownerId,
                      size: file.size,
                    })),
                  };
                }),
              "files.upload": (payload) =>
                Effect.gen(function* upload() {
                  const created = {
                    bytes: new Uint8Array(payload.bytes),
                    canDelete: true,
                    createdAt: yield* DateTime.now,
                    id: `file-${payload.name}`,
                    mime: payload.mime,
                    name: payload.name,
                    ownerId: "test-user",
                    size: payload.bytes.byteLength,
                  };

                  yield* Ref.update(files, (current) => [created, ...current]);

                  return {
                    canDelete: created.canDelete,
                    createdAt: created.createdAt,
                    id: created.id,
                    mime: created.mime,
                    name: created.name,
                    ownerId: created.ownerId,
                    size: created.size,
                  };
                }),
            };
          })
        )
      )
    ),
  });

const filesClientLayer = (
  seed: readonly {
    readonly id: string;
    readonly mime: string;
    readonly name: string;
    readonly size: number;
  }[] = []
) =>
  ApiClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerMemory),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(testFilesHttp(seed)),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

it.effect("files.list returns the FilesList shape over the real client", () =>
  Effect.gen(function* listFiles() {
    const client = yield* ApiClient;

    const result = yield* client["files.list"]({ projectId: "east" });

    expect(result.canUpload).toBe(true);
    expect(result.files).toEqual([]);
  }).pipe(Effect.provide(filesClientLayer()))
);

it.effect("files.upload round-trips bytes through base64", () =>
  Effect.gen(function* uploadThenDownload() {
    const client = yield* ApiClient;

    const bytes = new Uint8Array([0, 1, 2, 0xff, 0x80]);

    const uploaded = yield* client["files.upload"]({
      bytes,
      mime: "text/plain",
      name: "hello.txt",
      projectId: "east",
    });

    expect(uploaded.size).toBe(5);
    expect(uploaded.ownerId).toBe("test-user");
    expect(uploaded.createdAt).toBeDefined();

    const downloaded = yield* client["files.download"]({ id: uploaded.id });

    expect([...downloaded.bytes]).toEqual([...bytes]);
    expect(downloaded.mime).toBe("application/octet-stream");
  }).pipe(Effect.provide(filesClientLayer()))
);

it.effect("files.delete removes the file from the list", () =>
  Effect.gen(function* deleteFile() {
    const client = yield* ApiClient;

    const uploaded = yield* client["files.upload"]({
      bytes: new Uint8Array([1]),
      mime: "text/plain",
      name: "gone.txt",
      projectId: "east",
    });

    yield* client["files.delete"]({ id: uploaded.id });

    const listed = yield* client["files.list"]({ projectId: "east" });

    expect(Arr.some(listed.files, (file) => file.id === uploaded.id)).toBe(
      false
    );
  }).pipe(Effect.provide(filesClientLayer()))
);
