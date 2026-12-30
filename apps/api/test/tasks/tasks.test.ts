import { expect, layer } from "@effect/vitest";
import { AccessRepo, Database, TasksRepo, tasks } from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { CurrentUser, userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Option, Predicate } from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";
import {
  createHandler,
  listHandler,
  updateHandler,
} from "../../src/tasks/handlers.ts";
import { auditRows, inTree } from "../support/access-tree.ts";
import {
  seedSiblingProjects,
  siblingTenantId,
} from "../support/sibling-projects.ts";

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

const tasksAs = (userId: string) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([])),
      Layer.provide(currentSubjectLive(userId))
    ),
    TasksRepo.layer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
    AccessRepo.layer,
    currentSubjectLive(userId),
    Layer.succeed(CurrentUser, { id: userId })
  );

const asUser = <A, E, R>(userId: string, operation: Effect.Effect<A, E, R>) =>
  operation.pipe(Effect.provide(tasksAs(userId)));

const inTasks = <A, E>(operation: Effect.Effect<A, E, Database>) =>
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
      (failure) =>
        Predicate.isTagged(failure, "TaskNotFound") ||
        Predicate.isTagged(failure, "NotFound"),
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

const taskRow = (id: string) =>
  runInTenant((db) => db.select().from(tasks).where(eq(tasks.id, id))).pipe(
    Effect.map((rows) => rows[0])
  );

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("tasks access on Postgres", (it) => {
  it.effect("a member seated only in east cannot see west or root tasks", () =>
    inTasks(
      Effect.gen(function* siblingIsolation() {
        yield* seedSiblingProjects;

        const listed = yield* asUser("eastmember", listHandler());

        expect(
          Arr.sort(
            Arr.map(listed, (task) => task.id),
            Order.String
          )
        ).toEqual(["task-east-mine", "task-east-officer"]);
        expect(Arr.some(listed, (task) => task.id === "task-west")).toBe(false);
        expect(Arr.some(listed, (task) => task.id === "task-root")).toBe(false);

        const westFiltered = yield* asUser(
          "eastmember",
          listHandler({ orgId: "west" })
        );

        expect(westFiltered).toEqual([]);
      })
    )
  );

  it.effect("updating a sibling project task reads as not found", () =>
    inTasks(
      Effect.gen(function* siblingUpdate() {
        yield* seedSiblingProjects;

        yield* expectNotFound(
          asUser(
            "eastmember",
            updateHandler({ id: "task-west", title: "Hidden" })
          )
        );

        const row = yield* taskRow("task-west");
        expect(row?.title).toBe("task-west");
      })
    )
  );

  it.effect("a member cannot update a task owned by someone else", () =>
    inTasks(
      Effect.gen(function* memberSelfOnly() {
        yield* seedSiblingProjects;

        yield* expectForbidden(
          asUser(
            "eastmember",
            updateHandler({ id: "task-east-officer", title: "Taken" })
          )
        );

        const row = yield* taskRow("task-east-officer");
        expect(row?.title).toBe("task-east-officer");
      })
    )
  );

  it.effect("an officer updates an own-org task and stage moves to doing", () =>
    inTasks(
      Effect.gen(function* officerUpdate() {
        yield* seedSiblingProjects;

        const updated = yield* asUser(
          "officer",
          updateHandler({ id: "task-east-mine", stage: "doing" })
        );

        expect(updated.done).toBe(false);
        expect(updated.startedAt).not.toBeNull();
        expect(updated.canEdit).toBe(true);

        const row = yield* taskRow("task-east-mine");
        expect(row?.startedAt).not.toBeNull();
      })
    )
  );

  it.effect("a chair updates a task in a sibling project", () =>
    inTasks(
      Effect.gen(function* chairSubtree() {
        yield* seedSiblingProjects;

        const updated = yield* asUser(
          "chair",
          updateHandler({ id: "task-west", stage: "done" })
        );

        expect(updated.done).toBe(true);
      })
    )
  );

  it.effect("a member updates their own task", () =>
    inTasks(
      Effect.gen(function* memberOwn() {
        yield* seedSiblingProjects;

        const updated = yield* asUser(
          "eastmember",
          updateHandler({ id: "task-east-mine", title: "Mine, renamed" })
        );

        expect(updated.title).toBe("Mine, renamed");
        expect(updated.canEdit).toBe(true);
        expect(updated.canDelete).toBe(true);
      })
    )
  );

  it.effect(
    "create without orgId places a workspace member in the root, not the project they lead",
    () =>
      inTasks(
        Effect.gen(function* defaultPlace() {
          yield* seedSiblingProjects;

          const created = yield* asUser(
            "dual",
            createHandler({
              priority: "normal",
              tag: "core",
              title: "Default place",
            })
          );

          expect(created.orgId).toBe("root");
        })
      )
  );

  it.effect("create with an explicit orgId uses that org", () =>
    inTasks(
      Effect.gen(function* explicitOrg() {
        yield* seedSiblingProjects;

        const created = yield* asUser(
          "dual",
          createHandler({
            orgId: "east",
            priority: "normal",
            tag: "core",
            title: "In east",
          })
        );

        expect(created.orgId).toBe("east");
      })
    )
  );

  it.effect(
    "updating dueAt sets, clears, and leaves the old date when omitted",
    () =>
      inTasks(
        Effect.gen(function* dueDate() {
          yield* seedSiblingProjects;

          const set = yield* asUser(
            "eastmember",
            updateHandler({
              dueAt: DateTime.makeUnsafe("2027-03-04T05:06:07Z"),
              id: "task-east-mine",
            })
          );

          expect(set.dueAt).toEqual(
            DateTime.makeUnsafe("2027-03-04T05:06:07Z")
          );
          expect((yield* taskRow("task-east-mine"))?.dueAt?.toISOString()).toBe(
            "2027-03-04T05:06:07.000Z"
          );

          const cleared = yield* asUser(
            "eastmember",
            updateHandler({ dueAt: null, id: "task-east-mine" })
          );

          expect(cleared.dueAt).toBeNull();
          expect((yield* taskRow("task-east-mine"))?.dueAt).toBeNull();

          const omitted = yield* asUser(
            "eastmember",
            updateHandler({ id: "task-east-mine", title: "Still mine" })
          );

          expect(omitted.dueAt).toBeNull();
        })
      )
  );

  it.effect("listing as a member writes no denial rows", () =>
    inTasks(
      Effect.gen(function* listNoDenials() {
        yield* seedSiblingProjects;

        const listed = yield* asUser("eastmember", listHandler());

        expect(Arr.some(listed, (task) => !task.canEdit)).toBe(true);
        expect(yield* auditRows).toEqual([]);
      })
    )
  );

  it.effect("a refused write still writes a denial row", () =>
    inTasks(
      Effect.gen(function* refusedWriteAudits() {
        yield* seedSiblingProjects;

        yield* expectForbidden(
          asUser(
            "eastmember",
            updateHandler({ id: "task-east-officer", title: "Taken" })
          )
        );

        const rows = yield* auditRows;

        expect(rows).toHaveLength(1);
        expect(rows[0]?.action).toBe("task.update");
        expect(rows[0]?.decision).toBe("deny");
        expect(rows[0]?.resourceId).toBeNull();
      })
    )
  );

  it.effect("list carries detail fields and canEdit/canDelete", () =>
    inTasks(
      Effect.gen(function* detailFields() {
        yield* seedSiblingProjects;

        const listed = yield* asUser("eastmember", listHandler());

        const mine = Option.getOrUndefined(
          Arr.findFirst(listed, (task) => task.id === "task-east-mine")
        );

        expect(mine).toBeDefined();
        expect(mine?.done).toBe(false);
        expect(mine?.startedAt).toBeNull();
        expect(mine?.notes).toBe("");
        expect(mine?.createdAt).toBeDefined();
        expect(mine?.canEdit).toBe(true);
        expect(mine?.canDelete).toBe(true);

        const other = Option.getOrUndefined(
          Arr.findFirst(listed, (task) => task.id === "task-east-officer")
        );

        expect(other?.canEdit).toBe(false);
        expect(other?.canDelete).toBe(false);
      })
    )
  );
});
