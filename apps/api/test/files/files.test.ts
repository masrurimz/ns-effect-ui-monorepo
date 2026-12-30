import { expect, layer } from "@effect/vitest";
import {
  AccessRepo,
  Database,
  FilesRepo,
  files,
  projects,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Predicate } from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import {
  deleteHandler,
  downloadHandler,
  listHandler,
  uploadHandler,
} from "../../src/files/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import {
  seedSiblingProjects,
  siblingTenantId,
} from "../support/sibling-projects.ts";

const currentSubjectLive = (userId: string, tenantId = siblingTenantId) =>
  Layer.effect(
    CurrentSubject,
    Effect.gen(function* loadCurrentSubject() {
      const db = yield* Database;

      const subject = yield* db.withTenant(
        tenantId,
        Effect.gen(function* loadSubject() {
          const repo = yield* AccessRepo;
          const [loaded] = yield* repo.loadSubjects([userId]);

          return loaded ?? userSubject(userId);
        })
      );

      return CurrentSubject.of({ subject, tenantId });
    })
  ).pipe(Layer.provide(Layer.merge(AccessRepo.layer, Database.layer)));

const filesAs = (userId: string, tenantId = siblingTenantId) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId, tenantId))
    ),
    FilesRepo.layer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
    AccessRepo.layer,
    currentSubjectLive(userId, tenantId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(
  userId: string,
  operation: Effect.Effect<A, E, R>,
  tenantId = siblingTenantId
) => operation.pipe(Effect.provide(filesAs(userId, tenantId)));

const inFiles = <A, E>(operation: Effect.Effect<A, E, Database>) =>
  inTree(operation);

const otherTenantId = "other-tenant";

const runInTenant = <A, E, R>(
  body: (db: Database["Service"]) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* run() {
    const db = yield* Database;

    return yield* db.withTenant(siblingTenantId, body(db));
  });

const expectNotFound = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "NotFound"),
      (failure) => failure
    )
  );

const expectForbidden = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "Forbidden"),
      (failure) => failure
    )
  );

const expectTooLarge = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "FileTooLarge"),
      (failure) => failure
    )
  );

const seedProjectsInTenant = (db: Database["Service"]) =>
  db
    .insert(projects)
    .values([
      {
        ledgerPath: "root",
        note: "",
        orgId: "root",
        ownerId: "chair",
        tenantId: siblingTenantId,
      },
      {
        ledgerPath: "root.east",
        note: "",
        orgId: "east",
        ownerId: "chair",
        tenantId: siblingTenantId,
      },
      {
        ledgerPath: "root.west",
        note: "",
        orgId: "west",
        ownerId: "chair",
        tenantId: siblingTenantId,
      },
    ])
    .onConflictDoNothing();

const seedProjects = Effect.gen(function* seed() {
  const db = yield* Database;

  yield* db.withTenant(siblingTenantId, seedProjectsInTenant(db));
});

const insertFile = (
  db: Database["Service"],
  values: typeof files.$inferInsert
) => db.insert(files).values(values);

const seedFile = (
  id: string,
  orgId: string,
  ownerId: string,
  ledgerPath: string,
  bytes: Uint8Array,
  name = `${id}.bin`,
  mime = "application/octet-stream"
) =>
  Effect.gen(function* seedOne() {
    const db = yield* Database;

    yield* db.withTenant(
      siblingTenantId,
      insertFile(db, {
        bytes: Buffer.from(bytes),
        id,
        ledgerPath,
        mime,
        name,
        orgId,
        ownerId,
        size: bytes.byteLength,
        tenantId: siblingTenantId,
      })
    );
  });

const fileRow = (id: string) =>
  runInTenant((db) => db.select().from(files).where(eq(files.id, id))).pipe(
    Effect.map((rows) => rows[0])
  );

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("files access on Postgres", (it) => {
  it.effect("round trip keeps the exact bytes and download is inert", () =>
    inFiles(
      Effect.gen(function* roundTrip() {
        yield* seedSiblingProjects;
        yield* seedProjects;

        const bytes = new Uint8Array([0, 1, 2, 0xff, 0x80, 0x61]);

        const uploaded = yield* asUser(
          "eastmember",
          uploadHandler({
            bytes,
            mime: "text/html",
            name: "evil.html",
            projectId: "east",
          })
        );

        expect(uploaded.size).toBe(6);
        expect(uploaded.name).toBe("evil.html");

        const downloaded = yield* asUser(
          "eastmember",
          downloadHandler(uploaded.id)
        );

        expect([...downloaded.bytes]).toEqual([...bytes]);
        expect(downloaded.mime).toBe("application/octet-stream");
        expect(downloaded.name).toBe("evil.html");
      })
    )
  );

  it.effect("a list shows metadata without bytes", () =>
    inFiles(
      Effect.gen(function* listMetadata() {
        yield* seedSiblingProjects;
        yield* seedProjects;
        yield* seedFile(
          "file-east-mine",
          "east",
          "eastmember",
          "root.east",
          new Uint8Array([1, 2, 3])
        );
        yield* seedFile(
          "file-east-officer",
          "east",
          "officer",
          "root.east",
          new Uint8Array([4])
        );
        yield* seedFile(
          "file-west",
          "west",
          "westmember",
          "root.west",
          new Uint8Array([5])
        );

        const listed = yield* asUser(
          "eastmember",
          listHandler({ projectId: "east" })
        );

        expect(listed.canUpload).toBe(true);
        expect(
          Arr.sort(
            Arr.map(listed.files, (file) => file.id),
            Order.String
          )
        ).toEqual(["file-east-mine", "file-east-officer"]);

        const mine = Option.getOrUndefined(
          Arr.findFirst(listed.files, (file) => file.id === "file-east-mine")
        );

        expect(mine?.ownerId).toBe("eastmember");
        expect(mine?.createdAt).toBeDefined();
        expect(mine?.canDelete).toBe(true);
        expect(mine).not.toHaveProperty("bytes");

        const other = Option.getOrUndefined(
          Arr.findFirst(listed.files, (file) => file.id === "file-east-officer")
        );

        expect(other?.canDelete).toBe(false);
      })
    )
  );

  it.effect("exactly five megabytes passes and one byte more is refused", () =>
    inFiles(
      Effect.gen(function* boundary() {
        yield* seedSiblingProjects;
        yield* seedProjects;

        const exact = new Uint8Array(5 * 1024 * 1024).fill(0x61);

        const accepted = yield* asUser(
          "eastmember",
          uploadHandler({
            bytes: exact,
            mime: "text/plain",
            name: "exact.bin",
            projectId: "east",
          })
        );

        expect(accepted.size).toBe(5 * 1024 * 1024);

        yield* expectTooLarge(
          asUser(
            "eastmember",
            uploadHandler({
              bytes: new Uint8Array(5 * 1024 * 1024 + 1).fill(0x61),
              mime: "text/plain",
              name: "too-big.bin",
              projectId: "east",
            })
          )
        );

        const listed = yield* asUser(
          "eastmember",
          listHandler({ projectId: "east" })
        );

        expect(
          Arr.some(listed.files, (file) => file.name === "too-big.bin")
        ).toBe(false);
      })
    )
  );

  it.effect("a member deletes only their own file", () =>
    inFiles(
      Effect.gen(function* memberDelete() {
        yield* seedSiblingProjects;
        yield* seedProjects;
        yield* seedFile(
          "file-east-mine",
          "east",
          "eastmember",
          "root.east",
          new Uint8Array([1])
        );
        yield* seedFile(
          "file-east-officer",
          "east",
          "officer",
          "root.east",
          new Uint8Array([2])
        );

        yield* expectForbidden(
          asUser("eastmember", deleteHandler("file-east-officer"))
        );
        expect((yield* fileRow("file-east-officer"))?.id).toBe(
          "file-east-officer"
        );

        yield* asUser("eastmember", deleteHandler("file-east-mine"));
        expect(yield* fileRow("file-east-mine")).toBeUndefined();
      })
    )
  );

  it.effect("an officer deletes any file in the project", () =>
    inFiles(
      Effect.gen(function* officerDelete() {
        yield* seedSiblingProjects;
        yield* seedProjects;
        yield* seedFile(
          "file-east-mine",
          "east",
          "eastmember",
          "root.east",
          new Uint8Array([1])
        );

        yield* asUser("officer", deleteHandler("file-east-mine"));
        expect(yield* fileRow("file-east-mine")).toBeUndefined();
      })
    )
  );

  it.effect(
    "a sibling project member gets NotFound for list, download and delete",
    () =>
      inFiles(
        Effect.gen(function* siblingNotFound() {
          yield* seedSiblingProjects;
          yield* seedProjects;
          yield* seedFile(
            "file-west",
            "west",
            "westmember",
            "root.west",
            new Uint8Array([9])
          );

          yield* expectNotFound(
            asUser("eastmember", listHandler({ projectId: "west" }))
          );
          yield* expectNotFound(
            asUser("eastmember", downloadHandler("file-west"))
          );
          yield* expectNotFound(
            asUser("eastmember", deleteHandler("file-west"))
          );

          expect((yield* fileRow("file-west"))?.id).toBe("file-west");
        })
      )
  );

  it.effect("another tenant sees nothing, including file bytes", () =>
    inFiles(
      Effect.gen(function* otherTenant() {
        yield* seedSiblingProjects;
        yield* seedProjects;
        yield* seedFile(
          "file-east-mine",
          "east",
          "eastmember",
          "root.east",
          new Uint8Array([1, 2, 3])
        );

        yield* expectNotFound(
          asUser("outsider", listHandler({ projectId: "east" }), otherTenantId)
        );
        yield* expectNotFound(
          asUser("outsider", downloadHandler("file-east-mine"), otherTenantId)
        );
        yield* expectNotFound(
          asUser("outsider", deleteHandler("file-east-mine"), otherTenantId)
        );

        expect((yield* fileRow("file-east-mine"))?.id).toBe("file-east-mine");
      })
    )
  );

  it.effect("an HTML file cannot run in the page", () =>
    inFiles(
      Effect.gen(function* htmlInert() {
        yield* seedSiblingProjects;
        yield* seedProjects;

        const bytes = new TextEncoder().encode("<script>alert(1)</script>");

        const uploaded = yield* asUser(
          "eastmember",
          uploadHandler({
            bytes,
            mime: "text/html",
            name: "attack.html",
            projectId: "east",
          })
        );

        const downloaded = yield* asUser(
          "eastmember",
          downloadHandler(uploaded.id)
        );

        expect(new TextDecoder().decode(downloaded.bytes)).toBe(
          "<script>alert(1)</script>"
        );
        expect(downloaded.mime).toBe("application/octet-stream");
        expect(downloaded.mime).not.toBe("text/html");
      })
    )
  );
});
