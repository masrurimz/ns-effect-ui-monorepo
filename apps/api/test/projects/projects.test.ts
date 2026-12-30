import { expect, layer } from "@effect/vitest";
import {
  AccessRepo,
  Database,
  ProjectsRepo,
  invoices,
  orgPaths,
  orgs,
  projects,
  seats,
  tasks,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq } from "drizzle-orm";
import { Effect, Layer, Predicate } from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import {
  archiveHandler,
  createHandler,
  listHandler,
  updateHandler,
} from "../../src/projects/handlers.ts";
import { inTree } from "../support/access-tree.ts";
import { seedModuleProjects } from "../support/module-projects.ts";
import { siblingTenantId } from "../support/sibling-projects.ts";

const currentSubjectLive = (userId: string) =>
  Layer.effect(
    CurrentSubject,
    Effect.gen(function* loadCurrentSubject() {
      const db = yield* Database;

      const subject = yield* db.withTenant(
        siblingTenantId,
        Effect.gen(function* loadSubject() {
          const repo = yield* AccessRepo;
          const [loaded] = yield* repo.loadSubjects([userId]);

          return loaded ?? userSubject(userId);
        })
      );

      return CurrentSubject.of({ subject, tenantId: siblingTenantId });
    })
  ).pipe(Layer.provide(Layer.merge(AccessRepo.layer, Database.layer)));

const projectsAs = (userId: string) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId))
    ),
    ProjectsRepo.layer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
    AccessRepo.layer,
    currentSubjectLive(userId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(userId: string, operation: Effect.Effect<A, E, R>) =>
  operation.pipe(Effect.provide(projectsAs(userId)));

const inProjects = <A, E>(operation: Effect.Effect<A, E, Database>) =>
  inTree(operation);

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

const expectValidationError = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "ValidationError"),
      (failure) => failure
    )
  );

const projectRow = (orgId: string) =>
  runInTenant((db) =>
    db.select().from(projects).where(eq(projects.orgId, orgId))
  ).pipe(Effect.map((rows) => rows[0]));

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("projects access on Postgres", (it) => {
  it.effect(
    "a workspace chair creates a project with its org, paths, chair seat and row",
    () =>
      inProjects(
        Effect.gen(function* createProject() {
          yield* seedModuleProjects;

          const created = yield* asUser(
            "chair",
            createHandler({
              budget: 500_000,
              endsOn: "2026-12-31",
              hue: "blue",
              name: "Alpha",
              note: "Roadmap",
              startsOn: "2026-02-01",
            })
          );

          expect(created.name).toBe("Alpha");
          expect(created.hue).toBe("blue");
          expect(created.note).toBe("Roadmap");
          expect(created.startsOn).toBe("2026-02-01");
          expect(created.endsOn).toBe("2026-12-31");
          expect(created.doneTasks).toBe(0);
          expect(created.invoicesWaiting).toBe(0);
          expect(created.totalTasks).toBe(0);
          expect(created.can).toEqual({
            archive: true,
            invite: true,
            money: true,
            update: true,
          });

          const projectList = yield* asUser("chair", listHandler());

          expect(
            Arr.findFirst(projectList, (row) => row.id === created.id)
          ).toMatchObject(
            Option.some({ doneTasks: 0, name: "Alpha", totalTasks: 0 })
          );
          expect(Arr.map(projectList, (row) => row.name)).toEqual(
            Arr.sort(
              Arr.map(projectList, (row) => row.name),
              Order.mapInput(Order.String, (name: string) =>
                Str.toLowerCase(name)
              )
            )
          );

          const org = yield* runInTenant((db) =>
            db.select().from(orgs).where(eq(orgs.id, created.id))
          );

          expect(org[0]?.kindId).toBe("team");
          expect(org[0]?.name).toBe("Alpha");
          expect(org[0]?.hue).toBe("blue");

          const paths = yield* runInTenant((db) =>
            db
              .select({ hierarchy: orgPaths.hierarchy, path: orgPaths.path })
              .from(orgPaths)
              .where(eq(orgPaths.orgId, created.id))
          );

          expect(
            Arr.sort(
              Arr.map(paths, (row) => `${row.hierarchy}:${row.path}`),
              Order.String
            )
          ).toEqual([
            `ledger:root.${created.id}`,
            `structure:root.${created.id}`,
          ]);

          const seatRows = yield* runInTenant((db) =>
            db.select().from(seats).where(eq(seats.orgId, created.id))
          );

          expect(
            Arr.map(seatRows, (seat) => ({
              roleKey: seat.roleKey,
              userId: seat.userId,
            }))
          ).toEqual([{ roleKey: "chair", userId: "chair" }]);

          const row = yield* projectRow(created.id);
          expect(row?.ownerId).toBe("chair");
          expect(row?.ledgerPath).toBe(`root.${created.id}`);
          expect(row?.budget).toBe(500_000);
          expect(row?.note).toBe("Roadmap");
          expect(row?.startsOn).toBe("2026-02-01");
          expect(row?.endsOn).toBe("2026-12-31");
          expect(row?.archivedAt).toBeNull();

          const listed = yield* asUser("chair", listHandler());

          const summary = Option.getOrUndefined(
            Arr.findFirst(listed, (project) => project.id === created.id)
          );

          expect(summary).toBeDefined();
        })
      )
  );

  it.effect(
    "officers and members cannot create; a project chair cannot create",
    () =>
      inProjects(
        Effect.gen(function* refuseCreate() {
          yield* seedModuleProjects;

          yield* expectForbidden(
            asUser("officer", createHandler({ name: "By officer", note: "" }))
          );
          yield* expectForbidden(
            asUser("eastmember", createHandler({ name: "By member", note: "" }))
          );
          yield* expectForbidden(
            asUser(
              "dual",
              createHandler({ name: "By project chair", note: "" })
            )
          );

          const all = yield* asUser("chair", listHandler());
          expect(
            Arr.some(all, (project) => project.name === "By officer")
          ).toBe(false);
          expect(Arr.some(all, (project) => project.name === "By member")).toBe(
            false
          );
          expect(
            Arr.some(all, (project) => project.name === "By project chair")
          ).toBe(false);
        })
      )
  );

  it.effect(
    "an officer edits own project but cannot archive; a member cannot edit",
    () =>
      inProjects(
        Effect.gen(function* officerEdit() {
          yield* seedModuleProjects;

          const updated = yield* asUser(
            "officer",
            updateHandler({
              budget: 2_000_000,
              hue: "plum",
              id: "east",
              name: "East renamed",
              note: "Updated note",
            })
          );

          expect(updated.name).toBe("East renamed");
          expect(updated.hue).toBe("plum");
          expect(updated.note).toBe("Updated note");
          expect(updated.can.update).toBe(true);
          expect(updated.can.archive).toBe(false);

          const org = yield* runInTenant((db) =>
            db.select().from(orgs).where(eq(orgs.id, "east"))
          );

          expect(org[0]?.name).toBe("East renamed");
          expect(org[0]?.hue).toBe("plum");

          const row = yield* projectRow("east");
          expect(row?.note).toBe("Updated note");
          expect(row?.budget).toBe(2_000_000);

          yield* expectForbidden(asUser("officer", archiveHandler("east")));
          yield* expectForbidden(
            asUser(
              "eastmember",
              updateHandler({ id: "east", name: "Member edit" })
            )
          );
          yield* expectForbidden(asUser("eastmember", archiveHandler("east")));

          const kept = yield* projectRow("east");
          expect(kept?.archivedAt).toBeNull();
        })
      )
  );

  it.effect(
    "a member of east sees neither west nor counts, and west reads as missing",
    () =>
      inProjects(
        Effect.gen(function* isolation() {
          yield* seedModuleProjects;

          yield* runInTenant((db) =>
            db.insert(invoices).values({
              amount: 5,
              category: "labour",
              description: "Waiting",
              id: "inv-east-wait",
              issuedOn: "2026-01-01",
              ledgerPath: "root.east",
              orgId: "east",
              ownerId: "chair",
              status: "waiting",
              supplier: "Supplier",
              tenantId: siblingTenantId,
            })
          );

          const listed = yield* asUser("eastmember", listHandler());
          expect(Arr.map(listed, (project) => project.id)).toEqual(["east"]);
          expect(listed[0]?.can).toEqual({
            archive: false,
            invite: false,
            money: false,
            update: false,
          });
          expect(listed[0]?.invoicesWaiting).toBe(0);

          yield* expectNotFound(
            asUser("eastmember", updateHandler({ id: "west", name: "Hidden" }))
          );
          yield* expectNotFound(asUser("eastmember", archiveHandler("west")));

          const chairListed = yield* asUser("chair", listHandler());

          const west = Option.getOrUndefined(
            Arr.findFirst(chairListed, (project) => project.id === "west")
          );

          expect(west).toMatchObject({
            can: {
              archive: true,
              invite: true,
              money: true,
              update: true,
            },
            doneTasks: 0,
            totalTasks: 1,
          });

          const east = Option.getOrUndefined(
            Arr.findFirst(chairListed, (project) => project.id === "east")
          );

          expect(east).toMatchObject({
            doneTasks: 1,
            invoicesWaiting: 1,
            totalTasks: 3,
          });
          expect(west).toMatchObject({ invoicesWaiting: 0 });

          const updated = yield* asUser(
            "chair",
            updateHandler({ id: "east", note: "Updated" })
          );

          expect(updated.invoicesWaiting).toBe(1);
        })
      )
  );

  it.effect(
    "a workspace chair archives, hides it from the list, and keeps its data",
    () =>
      inProjects(
        Effect.gen(function* archive() {
          yield* seedModuleProjects;

          const archived = yield* asUser("chair", archiveHandler("east"));
          expect(archived).toBe(true);

          const listed = yield* asUser("chair", listHandler());
          expect(Arr.map(listed, (project) => project.id)).toEqual(["west"]);

          const row = yield* projectRow("east");
          expect(row?.archivedAt).not.toBeNull();

          const rows = yield* runInTenant((db) =>
            db.select().from(tasks).where(eq(tasks.orgId, "east"))
          );

          expect(rows).toHaveLength(3);

          yield* expectForbidden(
            asUser(
              "officer",
              updateHandler({ id: "east", name: "After archive" })
            )
          );
          yield* expectForbidden(
            asUser(
              "chair",
              updateHandler({ id: "east", note: "After archive" })
            )
          );
          yield* expectForbidden(asUser("chair", archiveHandler("east")));

          const after = yield* projectRow("east");
          expect(after?.note).toBe("East quarters");
        })
      )
  );

  it.effect(
    "a partial update moving endsOn before the locked startsOn is a validation error",
    () =>
      inProjects(
        Effect.gen(function* partialDateRange() {
          yield* seedModuleProjects;

          yield* expectValidationError(
            asUser("chair", updateHandler({ endsOn: "2025-12-31", id: "east" }))
          );

          const row = yield* projectRow("east");
          expect(row?.endsOn).toBe("2026-12-31");
          expect(row?.startsOn).toBe("2026-01-01");
        })
      )
  );

  it.effect(
    "a partial update moving startsOn past the locked endsOn is a validation error",
    () =>
      inProjects(
        Effect.gen(function* partialStartRange() {
          yield* seedModuleProjects;

          yield* expectValidationError(
            asUser(
              "chair",
              updateHandler({ id: "east", startsOn: "2027-01-01" })
            )
          );

          const row = yield* projectRow("east");
          expect(row?.startsOn).toBe("2026-01-01");
        })
      )
  );

  it.effect("a project chair cannot archive a sibling project", () =>
    inProjects(
      Effect.gen(function* siblingChair() {
        yield* seedModuleProjects;

        yield* expectNotFound(asUser("dual", archiveHandler("west")));

        const west = yield* projectRow("west");
        expect(west?.archivedAt).toBeNull();
      })
    )
  );
});
