import { expect, layer } from "@effect/vitest";
import { sql } from "drizzle-orm";
import { ConfigProvider, DateTime, Effect, Layer } from "effect";

import { AccessRepo } from "../../src/access/access-repo.ts";
import { seats } from "../../src/access/schema.ts";
import { user } from "../../src/auth/schema.ts";
import { Database } from "../../src/database.ts";
import { orgKinds, orgPaths, orgs } from "../../src/orgs/schema.ts";
import { TestPostgres } from "../support/postgres.ts";

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("seat placements", (it) => {
  it.effect("loads every current hierarchy for locked and unlocked seats", () =>
    Effect.gen(function* checkPlacements() {
      const url = yield* (yield* TestPostgres).database;
      const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

      yield* Effect.gen(function* check() {
        const db = yield* Database;
        const repo = yield* AccessRepo;
        yield* db.insert(user).values({
          email: "holder@example.com",
          id: "holder",
          name: "Holder",
        });
        yield* db.withTenant(
          "tenant",
          Effect.gen(function* seedAndLoad() {
            yield* db
              .insert(orgKinds)
              .values({ baseKind: "team", id: "team", tenantId: "tenant" });
            yield* db.insert(orgs).values({
              id: "org",
              kindId: "team",
              name: "Org",
              tenantId: "tenant",
            });
            yield* db.insert(orgPaths).values([
              {
                hierarchy: "ledger",
                orgId: "org",
                path: "ledger.org",
                tenantId: "tenant",
              },
              {
                hierarchy: "structure",
                orgId: "org",
                path: "structure.org",
                tenantId: "tenant",
              },
            ]);
            yield* db.insert(seats).values({
              id: "seat",
              orgId: "org",
              roleKey: "chair",
              tenantId: "tenant",
              userId: "holder",
            });

            for (const lock of [false, true]) {
              const loaded = yield* repo.loadSeats("holder", lock);
              expect(loaded).toHaveLength(1);
              expect(loaded[0]?.placements).toEqual(
                expect.arrayContaining([
                  { hierarchy: "ledger", path: "ledger.org" },
                  { hierarchy: "structure", path: "structure.org" },
                ])
              );
              expect(loaded[0]?.placements).toHaveLength(2);
            }
          })
        );
      }).pipe(
        Effect.provide(
          AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
        ),
        Effect.provideService(ConfigProvider.ConfigProvider, provider)
      );
    })
  );

  it.effect(
    "starts a seat at the insert instant whatever the session timezone",
    () =>
      Effect.gen(function* checkDefaultStart() {
        const url = yield* (yield* TestPostgres).database;
        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* check() {
          const db = yield* Database;
          const repo = yield* AccessRepo;
          yield* db.insert(user).values({
            email: "holder@example.com",
            id: "holder",
            name: "Holder",
          });
          yield* db.withTenant(
            "tenant",
            Effect.gen(function* insertInJakarta() {
              yield* db.execute(sql`SET LOCAL timezone = 'Asia/Jakarta'`);
              yield* db
                .insert(orgKinds)
                .values({ baseKind: "team", id: "team", tenantId: "tenant" });
              yield* db.insert(orgs).values({
                id: "org",
                kindId: "team",
                name: "Org",
                tenantId: "tenant",
              });
              yield* db.insert(orgPaths).values({
                hierarchy: "ledger",
                orgId: "org",
                path: "org",
                tenantId: "tenant",
              });
              yield* db.insert(seats).values({
                id: "seat",
                orgId: "org",
                roleKey: "chair",
                tenantId: "tenant",
                userId: "holder",
              });

              const [seat] = yield* repo.loadSeats("holder");
              const after = DateTime.add(yield* DateTime.now, { minutes: 1 });
              const before = DateTime.subtract(after, { minutes: 2 });

              expect(seat).toBeDefined();
              expect(
                seat !== undefined &&
                  DateTime.isLessThan(seat.validFrom, after) &&
                  DateTime.isGreaterThan(seat.validFrom, before)
              ).toBe(true);
            })
          );
        }).pipe(
          Effect.provide(
            AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))
          ),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );
});
