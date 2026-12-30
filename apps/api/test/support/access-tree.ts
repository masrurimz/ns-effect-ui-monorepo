import { expect } from "@effect/vitest";
import { Access } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  Database,
  accessDecisions,
  agents,
  orgKinds,
  orgPaths,
  orgs,
  seats,
  tasks,
  user,
} from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { userSubject } from "@ns-effect-ui/domain";
import { Mailer } from "@ns-effect-ui/identity";
import { eq, inArray, sql } from "drizzle-orm";
import {
  ConfigProvider,
  DateTime,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Predicate,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { Digest, SecureRandom } from "effect/crypto";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import { AccessLive } from "../../src/access/access-live.ts";
import { CurrentSubject } from "../../src/access/current-subject.ts";

export const expectPending = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.flip,
    Effect.filterOrFail(
      (failure) => Predicate.isTagged(failure, "ApprovalPending"),
      (failure) => failure
    )
  );

export const tenantId = "tenant";

const currentSubjectLive = (userId: string) =>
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

const accessAs = (userId: string) =>
  Layer.mergeAll(
    AccessLive.pipe(
      Layer.provide(AccessRepo.layer),
      Layer.provide(SecureRandom.layerWebCrypto),
      Layer.provide(Digest.layerWebCrypto),
      Layer.provide(Mailer.layerTest([]))
    ),
    AccessRepo.layer,
    currentSubjectLive(userId)
  );

export const asUser = <A, E, R>(
  userId: string,
  operation: (access: Access["Service"]) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* runAs() {
    const access = yield* Access;

    return yield* operation(access);
  }).pipe(Effect.provide(accessAs(userId)));

export const inTree = <A, E>(
  self: Effect.Effect<A, E, Database>,
  publicUrl: string | null = "https://app.test"
) =>
  Effect.gen(function* withDatabase() {
    const url = yield* (yield* TestPostgres).database;

    const provider = ConfigProvider.fromEnv({
      env:
        publicUrl === null
          ? { DATABASE_URL: url }
          : { BETTER_AUTH_URL: publicUrl, DATABASE_URL: url },
    });

    return yield* self.pipe(
      Effect.provide(Database.layer),
      Effect.provideService(ConfigProvider.ConfigProvider, provider)
    );
  });

const task = (
  id: string,
  orgId: string,
  ownerId: string,
  ledgerPath: string
) => ({
  done: false,
  id,
  ledgerPath,
  orgId,
  ownerId,
  priority: "low",
  tag: "core",
  tenantId,
  title: id,
});

export const since = DateTime.toDateUtc(
  DateTime.makeUnsafe("2020-01-01T00:00:00Z")
);

export const seedTree = Effect.gen(function* seedTree() {
  const db = yield* Database;

  yield* db.withTenant(
    tenantId,
    Effect.gen(function* seedTenant() {
      yield* db.insert(user).values(
        Arr.map(
          [
            "agent-1",
            "chair",
            "eastmember",
            "invitee",
            "inviter",
            "westmember",
          ],
          (id) => ({
            email: `${id}@example.com`,
            emailVerified: true,
            id,
            name: id,
          })
        )
      );

      yield* db.insert(orgKinds).values([
        { baseKind: "board", id: "board", tenantId },
        { baseKind: "committee", id: "committee", tenantId },
        { baseKind: "team", id: "team", tenantId },
        { baseKind: "personal", id: "personal", tenantId },
      ]);

      yield* db.insert(orgs).values([
        { id: "root", kindId: "board", name: "Root", tenantId },
        { id: "east", kindId: "team", name: "East", tenantId },
        { id: "west", kindId: "team", name: "West", tenantId },
      ]);

      yield* db.insert(orgPaths).values([
        { hierarchy: "ledger", orgId: "root", path: "root", tenantId },
        { hierarchy: "ledger", orgId: "east", path: "root.east", tenantId },
        { hierarchy: "ledger", orgId: "west", path: "root.west", tenantId },
        { hierarchy: "structure", orgId: "root", path: "root", tenantId },
        { hierarchy: "structure", orgId: "east", path: "root.east", tenantId },
        { hierarchy: "structure", orgId: "west", path: "root.west", tenantId },
      ]);

      yield* db.insert(agents).values({
        id: "agt_agent-1",
        name: "agent-1",
        ownerUserId: "chair",
        tenantId,
      });

      yield* db.insert(seats).values([
        {
          id: "seat-chair",
          orgId: "root",
          roleKey: "chair",
          tenantId,
          userId: "chair",
          validFrom: since,
        },
        {
          id: "seat-east",
          orgId: "east",
          roleKey: "member",
          tenantId,
          userId: "eastmember",
          validFrom: since,
        },
        {
          id: "seat-west",
          orgId: "west",
          roleKey: "member",
          tenantId,
          userId: "westmember",
          validFrom: since,
        },
      ]);

      yield* db
        .insert(tasks)
        .values([
          task("task-east-mine", "east", "eastmember", "root.east"),
          task("task-east-other", "east", "someone", "root.east"),
          task("task-west", "west", "westmember", "root.west"),
        ]);
    })
  );
});

export const markDone = (id: string) =>
  Effect.gen(function* setTaskDone() {
    const db = yield* Database;

    yield* db.update(tasks).set({ done: true }).where(eq(tasks.id, id));
  });

export const markUndone = (id: string) =>
  Effect.gen(function* setTaskUndone() {
    const db = yield* Database;

    yield* db.update(tasks).set({ done: false }).where(eq(tasks.id, id));
  });

export const toggleMany = (before: readonly { readonly id: string }[]) =>
  Effect.gen(function* toggleRows() {
    const db = yield* Database;

    const rows = yield* db
      .update(tasks)
      .set({ done: true })
      .where(
        inArray(
          tasks.id,
          Arr.map(before, (row) => row.id)
        )
      )
      .returning({ done: tasks.done, id: tasks.id });

    return Arr.map(rows, (row) => ({ after: row, id: row.id }));
  });

export const taskDone = (id: string) =>
  Effect.gen(function* readTaskDone() {
    const db = yield* Database;

    return yield* db.withTenant(
      tenantId,
      Effect.gen(function* selectDone() {
        const [row] = yield* db
          .select({ done: tasks.done })
          .from(tasks)
          .where(eq(tasks.id, id));

        return row?.done;
      })
    );
  });

export const auditRows = Effect.gen(function* readAuditRows() {
  const db = yield* Database;

  return yield* db.withTenant(
    tenantId,
    Effect.gen(function* selectAudit() {
      const rows = yield* db.select().from(accessDecisions);

      return Arr.sort(
        Arr.map(rows, (row) => ({
          action: row.action,
          decision: row.decision,
          reasons: row.reasons,
          resourceId: row.resourceId,
          resourceType: row.resourceType,
          subjectId: row.subjectId,
        })),
        Order.mapInput(
          Order.make<string>((a, b) => Str.localeCompare(b)(a)),
          (row: { readonly resourceId: string | null }) => row.resourceId ?? ""
        )
      );
    })
  );
});

export const auditValues = Effect.gen(function* readAuditValues() {
  const db = yield* Database;

  return yield* db.withTenant(
    tenantId,
    Effect.gen(function* selectAuditValues() {
      const rows = yield* db.select().from(accessDecisions);

      return Arr.sort(
        Arr.map(
          Arr.filter(rows, (row) => row.decision === "allow"),
          (row) => ({
            after: row.after,
            before: row.before,
            resourceId: row.resourceId,
          })
        ),
        Order.mapInput(
          Order.make<string>((a, b) => Str.localeCompare(b)(a)),
          (row: { readonly resourceId: string | null }) => row.resourceId ?? ""
        )
      );
    })
  );
});

export const inTenant = <A, E, R>(
  body: (db: Database["Service"]) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* runInTenant() {
    const db = yield* Database;

    return yield* db.withTenant(tenantId, body(db));
  });

export const refusal = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) =>
  effect.pipe(
    Effect.flip,
    Effect.map((error) => ({
      rules: "rules" in error ? error.rules : [],
      tag: error._tag,
    }))
  );

export const forbidden = (...rules: readonly string[]) => ({
  rules,
  tag: "Forbidden",
});

const LockWaitRows = Schema.Array(Schema.Struct({ waiting: Schema.Int }));

const lockWaiters = Effect.gen(function* countLockWaiters() {
  const db = yield* Database;

  const result = yield* db.execute(
    sql`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`
  );

  const [row] = yield* Schema.decodeUnknownEffect(LockWaitRows)(result.rows);

  return row?.waiting ?? 0;
});

export const lockWaited = Effect.gen(function* waitForLockWaiter() {
  while ((yield* lockWaiters) === 0) {
    yield* Effect.sleep("20 millis");
  }

  return "waited" as const;
});

export const duringChange = <A, E extends { readonly _tag: string }, R, X>(
  change: (db: Database["Service"]) => Effect.Effect<X>,
  attempt: Effect.Effect<A, E, R>
) =>
  Effect.gen(function* changeWhileWriting() {
    const changed = yield* Deferred.make<boolean>();
    const release = yield* Deferred.make<boolean>();

    const changer = yield* Effect.forkChild(
      inTenant((db) =>
        change(db).pipe(
          Effect.andThen(Deferred.succeed(changed, true)),
          Effect.andThen(Deferred.await(release))
        )
      )
    );

    yield* Deferred.await(changed);

    const attempted = yield* Effect.forkChild(Effect.exit(attempt));

    const first = yield* Effect.raceFirst(
      Fiber.join(attempted).pipe(Effect.as("returned" as const)),
      lockWaited
    );

    yield* Deferred.succeed(release, true);
    yield* Fiber.join(changer);

    expect(first).toBe("waited");

    return yield* yield* Fiber.join(attempted);
  });
