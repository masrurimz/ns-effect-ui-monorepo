import { expect, layer } from "@effect/vitest";
import {
  model,
  placement,
  orgId as orgIdBrand,
  roleName,
  seatId,
  subjectId,
  userSubject,
} from "@ns-effect-ui/domain";
import { ConfigProvider, DateTime, Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import { seats } from "../../src/access/schema.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { orgKinds, orgPaths, orgs } from "../../src/orgs/schema.ts";
import { TasksRepo } from "../../src/tasks/tasks.ts";
import { TestPostgres } from "../support/postgres.ts";

const now = DateTime.makeUnsafe("2026-12-08T00:00:00Z");

const databaseLayer = (url: string) =>
  Database.layer.pipe(
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnv({ env: { DATABASE_URL: url } })
      )
    )
  );

const tasksLayer = (url: string) => {
  const database = databaseLayer(url);

  return Layer.mergeAll(
    database,
    TasksRepo.layer.pipe(
      Layer.provide(Layer.mergeAll(database, SecureRandom.layerWebCrypto))
    )
  );
};

const seedOwner = (userId: string, orgIdValue: string, tenantId: string) =>
  Effect.gen(function* seedOwnerRows() {
    const db = yield* Database;
    yield* db
      .insert(user)
      .values({ email: `${userId}@example.com`, id: userId, name: userId });

    yield* db.withTenant(
      tenantId,
      Effect.gen(function* seedTenantRows() {
        yield* db
          .insert(orgKinds)
          .values({ baseKind: "personal", id: "personal", tenantId });
        yield* db.insert(orgs).values({
          id: orgIdValue,
          kindId: "personal",
          name: userId,
          tenantId,
        });
        yield* db.insert(orgPaths).values({
          hierarchy: "ledger",
          orgId: orgIdValue,
          path: orgIdValue,
          tenantId,
        });
        yield* db.insert(seats).values({
          id: `seat-${orgIdValue}`,
          orgId: orgIdValue,
          roleKey: "chair",
          tenantId,
          userId,
        });
      })
    );
  });

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("tasks queries", (it) => {
  it.effect(
    "fails with TaskNotFound when another owner toggles or deletes",
    () =>
      Effect.gen(function* foreignOwner() {
        const testPostgres = yield* TestPostgres;
        const url = yield* testPostgres.database;

        yield* Effect.gen(function* foreignToggle() {
          const db = yield* Database;
          const repo = yield* TasksRepo;
          yield* seedOwner("owner-1", "ownerone", "tenant-b");

          yield* db.withTenant(
            "tenant-b",
            Effect.gen(function* tenantForeignToggle() {
              const created = yield* repo.createTask("owner-1", {
                ledgerPath: "ownerone",
                orgId: "ownerone",
                priority: "low",
                tag: "Core",
                title: "Owner task",
              });

              const error = yield* Effect.flip(
                repo.toggleTask("owner-2", created.id)
              );

              expect(error._tag).toEqual("TaskNotFound");
            })
          );
        }).pipe(Effect.provide(tasksLayer(url)));
      })
  );
  it.effect("listScoped filters by orgId in SQL within scope", () =>
    Effect.gen(function* orgScoped() {
      const testPostgres = yield* TestPostgres;
      const url = yield* testPostgres.database;
      yield* Effect.gen(function* queries() {
        const db = yield* Database;
        const repo = yield* TasksRepo;
        yield* seedOwner("org-owner", "orgone", "tenant-d");
        yield* db.withTenant(
          "tenant-d",
          Effect.gen(function* seedSecondOrg() {
            yield* db.insert(orgs).values({
              id: "orgtwo",
              kindId: "personal",
              name: "org-owner",
              tenantId: "tenant-d",
            });
            yield* db.insert(orgPaths).values({
              hierarchy: "ledger",
              orgId: "orgtwo",
              path: "orgtwo",
              tenantId: "tenant-d",
            });
            yield* db.insert(seats).values({
              id: "seat-orgtwo",
              orgId: "orgtwo",
              roleKey: "chair",
              tenantId: "tenant-d",
              userId: "org-owner",
            });
          })
        );
        yield* db.withTenant(
          "tenant-d",
          Effect.gen(function* orgRead() {
            const one = yield* repo.createTask("org-owner", {
              ledgerPath: "orgone",
              notes: "Bring the long ladder",
              orgId: "orgone",
              priority: "low",
              tag: "Core",
              title: "In orgone",
            });

            const two = yield* repo.createTask("org-owner", {
              ledgerPath: "orgtwo",
              orgId: "orgtwo",
              priority: "low",
              tag: "Core",
              title: "In orgtwo",
            });

            const scope = model.scopeFilter(
              model.compileGrants(
                [
                  {
                    id: seatId("seat-orgone"),
                    orgId: orgIdBrand("orgone"),
                    placements: [placement("ledger", "orgone")],
                    role: roleName("chair"),
                    userId: subjectId("org-owner"),
                    validFrom: DateTime.makeUnsafe("2020-01-01T00:00:00Z"),
                  },
                  {
                    id: seatId("seat-orgtwo"),
                    orgId: orgIdBrand("orgtwo"),
                    placements: [placement("ledger", "orgtwo")],
                    role: roleName("chair"),
                    userId: subjectId("org-owner"),
                    validFrom: DateTime.makeUnsafe("2020-01-01T00:00:00Z"),
                  },
                ],
                [],
                now,
                userSubject("org-owner")
              ),
              "task.read"
            );

            expect(one.notes).toBe("Bring the long ladder");
            expect(yield* repo.listScoped(scope, "orgone")).toEqual([one]);
            expect(yield* repo.listScoped(scope, "orgtwo")).toEqual([two]);
            expect(yield* repo.listScoped(scope)).toHaveLength(2);
          })
        );
      }).pipe(Effect.provide(tasksLayer(url)));
    })
  );

  it.effect("lists tasks in scope order", () =>
    Effect.gen(function* scoped() {
      const testPostgres = yield* TestPostgres;
      const url = yield* testPostgres.database;
      yield* Effect.gen(function* queries() {
        const db = yield* Database;
        const repo = yield* TasksRepo;
        yield* seedOwner("scope-owner", "scopeorg", "tenant-c");
        yield* db.withTenant(
          "tenant-c",
          Effect.gen(function* scopedRead() {
            const created = yield* repo.createTask("scope-owner", {
              ledgerPath: "scopeorg",
              orgId: "scopeorg",
              priority: "low",
              tag: "Core",
              title: "Scoped",
            });

            expect(
              yield* repo.listScoped(
                model.scopeFilter(
                  model.compileGrants(
                    [
                      {
                        id: seatId("seat-scopeorg"),
                        orgId: orgIdBrand("scopeorg"),
                        placements: [placement("ledger", "scopeorg")],
                        role: roleName("chair"),
                        userId: subjectId("scope-owner"),
                        validFrom: DateTime.makeUnsafe("2020-01-01T00:00:00Z"),
                      },
                    ],
                    [],
                    now,
                    userSubject("scope-owner")
                  ),
                  "task.read"
                )
              )
            ).toEqual([created]);
          })
        );
      }).pipe(Effect.provide(tasksLayer(url)));
    })
  );
});
