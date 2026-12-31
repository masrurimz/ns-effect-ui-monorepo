import { assert, it } from "@effect/vitest";
import { MAX_FILE_BYTES } from "@ns-effect-ui/domain";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Component } from "effect/ui";
import { HtmlPlay, TestFiles } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import {
  DeleteFileCommand,
  DownloadFile,
  DownloadFileRpcCommand,
  FilesQuery,
  RetryFiles,
  UploadFileCommand,
} from "../../../shared/api/index.ts";
import {
  Device,
  Insets,
  testKeyboard,
  testViewport,
} from "../../../shared/device/index.ts";
import {
  fileSeed,
  moneyClientLayer,
  moneyTestApi,
} from "../../../shared/testing/index.ts";
import type { MoneyTestApi } from "../../../shared/testing/index.ts";
import { ProjectFilesPageNoDeps } from "./project-files-page.ts";

const keyboard = testKeyboard();

const viewport = testViewport({
  height: 800,
  isNative: false,
  pointerCoarse: false,
  tracksScroll: true,
  width: 1440,
});

const FilesPage = Component.provide(ProjectFilesPageNoDeps, [Device]);

const makeLayer = (api: MoneyTestApi) => {
  const client = moneyClientLayer(api.layer);
  const downloadRpc = DownloadFileRpcCommand.layer.pipe(Layer.provide(client));

  return Layer.mergeAll(
    TestFiles.layer,
    keyboard.layer,
    viewport.layer,
    Insets.layerTest,
    RetryFiles.layer,
    FilesQuery.layer.pipe(Layer.provide(client)),
    DeleteFileCommand.layer.pipe(Layer.provide(client)),
    UploadFileCommand.layer.pipe(Layer.provide(client)),
    downloadRpc,
    DownloadFile.layer.pipe(Layer.provide(downloadRpc))
  ).pipe(Layer.provideMerge(TestHost.layer()));
};

const plan = fileSeed({
  id: "file-1",
  name: "site-plan.pdf",
  projectId: "p1",
  size: 3,
});

const photo = fileSeed({
  id: "file-2",
  mime: "image/jpeg",
  name: "roof.jpg",
  projectId: "p1",
  size: 1200,
});

it.effect("files show the rows the server returns", () => {
  const api = moneyTestApi({ files: [plan, photo] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("site-plan.pdf")).toExist();
    yield* play.expect(Locator.text("PDF")).toExist();
    yield* play.expect(Locator.text("roof.jpg")).toExist();
    yield* play.expect(Locator.text("Photo")).toExist();
    yield* play.expect(Locator.attr("id", "file-actions-file-1")).toExist();

    yield* play.click(Locator.attr("id", "file-actions-file-1"));
    yield* play.expect(Locator.attr("id", "download-file-file-1")).toExist();
    yield* play.expect(Locator.attr("id", "delete-file-file-1")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("files show a loading shape", () => {
  const api = moneyTestApi({ holdFiles: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Loading files…")).toExist();
    yield* play.expect(Locator.text("No files yet")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("files retry after a failed load", () => {
  const api = moneyTestApi({ failFilesTimes: 1, files: [plan] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("Could not load files.")).toExist();
    yield* play.click(Locator.attr("id", "retry-files-btn"));
    yield* play.expect(Locator.text("site-plan.pdf")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("files say so when there are none", () => {
  const api = moneyTestApi({ files: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("No files yet")).toExist();
    yield* play
      .expect(Locator.text("Drawings and photos will live here."))
      .toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("files hide from people without access", () => {
  const api = moneyTestApi({ forbidden: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("You cannot view files here")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("deleting a file asks first and then removes it", () => {
  const api = moneyTestApi({ files: [plan] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "file-actions-file-1"));
    yield* play.click(Locator.attr("id", "delete-file-file-1"));
    yield* play.expect(Locator.text("Delete this file?")).toExist();
    yield* play.expect(Locator.text("site-plan.pdf")).toExist();
    yield* play.click(Locator.attr("id", "confirm-delete-file-file-1-btn"));
    yield* play.expect(Locator.text("File deleted.")).toExist();
    yield* play.expect(Locator.text("site-plan.pdf")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("downloading keeps the original filename", () => {
  const api = moneyTestApi({ files: [plan] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.click(Locator.attr("id", "file-actions-file-1"));
    yield* play.click(Locator.attr("id", "download-file-file-1"));
    yield* play.expect(Locator.text("Download started.")).toExist();

    const downloads = yield* TestFiles.downloads.pipe(
      Effect.provide(makeLayer(api))
    );

    assert.strictEqual(downloads.length, 1);
    assert.strictEqual(downloads[0]?.name, "site-plan.pdf");
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a file that cannot be deleted downloads from its button", () => {
  const api = moneyTestApi({ files: [{ ...plan, canDelete: false }] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.attr("id", "download-file-file-1")).toExist();
    yield* play.expect(Locator.attr("id", "file-actions-file-1")).toBeAbsent();

    yield* play.click(Locator.attr("id", "download-file-file-1"));
    yield* play.expect(Locator.text("Download started.")).toExist();
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a file over 5 MB is refused before sending", () => {
  const api = moneyTestApi({ files: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.drop(Locator.text("Drop a file here"), {
      files: [
        new File([new Uint8Array(MAX_FILE_BYTES + 1)], "big.bin", {
          type: "application/octet-stream",
        }),
      ],
    });

    yield* play
      .expect(
        Locator.text(
          "That file is over the 5.0 MB limit. Choose a smaller file."
        )
      )
      .toExist();
    assert.strictEqual(api.calls.upload, 0);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a file at exactly 5 MB is sent", () => {
  const api = moneyTestApi({ files: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.drop(Locator.text("Drop a file here"), {
      files: [
        new File([new Uint8Array(MAX_FILE_BYTES)], "exact.bin", {
          type: "application/octet-stream",
        }),
      ],
    });

    yield* play.expect(Locator.text("File uploaded.")).toExist();
    yield* play.expect(Locator.text("exact.bin")).toExist();
    assert.strictEqual(api.calls.upload, 1);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("upload shows progress and can be retried after a failure", () => {
  const api = moneyTestApi({ failUploadTimes: 1, files: [] });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.drop(Locator.text("Drop a file here"), {
      files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })],
    });

    yield* play.expect(Locator.text("Upload failed. Try again.")).toExist();
    yield* play.expect(Locator.attr("id", "retry-upload-btn")).toExist();
    yield* play.click(Locator.attr("id", "retry-upload-btn"));
    yield* play.expect(Locator.text("File uploaded.")).toExist();
    yield* play.expect(Locator.text("photo.jpg")).toExist();
    assert.strictEqual(api.calls.upload, 2);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("upload shows progress while held", () => {
  const api = moneyTestApi({ files: [], holdUpload: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.drop(Locator.text("Drop a file here"), {
      files: [new File(["abc"], "drawing.png", { type: "image/png" })],
    });

    yield* play.expect(Locator.text("Uploading drawing.png (3 B)")).toExist();
    yield* play.expect(Locator.text("Uploading")).toExist();

    const release = api.calls.releaseUpload;

    assert.notStrictEqual(release, undefined);

    if (release !== undefined) {
      yield* Effect.sync(release);
    }

    yield* TestHost.settle;

    yield* play.expect(Locator.text("File uploaded.")).toExist();
    yield* play.expect(Locator.text("drawing.png")).toExist();
    assert.strictEqual(api.calls.upload, 1);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("a second file picked during an upload is ignored", () => {
  const api = moneyTestApi({ files: [], holdUpload: true });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.drop(Locator.text("Drop a file here"), {
      files: [new File(["abc"], "first.png", { type: "image/png" })],
    });

    yield* play.expect(Locator.text("Uploading first.png (3 B)")).toExist();

    yield* play.drop(Locator.text("Drop a file here"), {
      files: [new File(["xyz"], "second.png", { type: "image/png" })],
    });

    yield* TestHost.settle;
    yield* play.expect(Locator.text("Uploading first.png (3 B)")).toExist();
    yield* play.expect(Locator.text("Uploading second.png (3 B)")).toBeAbsent();

    const release = api.calls.releaseUpload;

    assert.notStrictEqual(release, undefined);

    if (release !== undefined) {
      yield* Effect.sync(release);
    }

    yield* TestHost.settle;

    yield* play.expect(Locator.text("File uploaded.")).toExist();
    yield* play.expect(Locator.text("first.png")).toExist();
    yield* play.expect(Locator.text("second.png")).toBeAbsent();
    assert.strictEqual(api.calls.upload, 1);
  }).pipe(Effect.provide(makeLayer(api)));
});

it.effect("switching project never shows the old project's files", () => {
  const api = moneyTestApi({
    files: [
      fileSeed({
        id: "file-1",
        name: "p1-plan.pdf",
        projectId: "p1",
      }),
      fileSeed({
        id: "file-2",
        name: "p2-plan.pdf",
        projectId: "p2",
      }),
    ],
  });

  return Effect.gen(function* test() {
    const play = yield* HtmlPlay.make(FilesPage, {
      projectId: "p1",
      tenantId: "tenant-1",
    });

    yield* play.expect(Locator.text("p1-plan.pdf")).toExist();

    yield* Effect.sync(() => {
      play.root.setProps({ projectId: "p2", tenantId: "tenant-1" });
    });
    yield* TestHost.settle;

    yield* play.expect(Locator.text("p2-plan.pdf")).toExist();
    yield* play.expect(Locator.text("p1-plan.pdf")).toBeAbsent();
  }).pipe(Effect.provide(makeLayer(api)));
});
