import { fileURLToPath } from "node:url";

import { expect, layer } from "@effect/vitest";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { ConfigProvider, Effect, Schema } from "effect";
import * as Str from "effect/String";

import { Database } from "../../src/database.ts";
import { TestPostgres } from "../support/postgres.ts";

const migrationsFolder = fileURLToPath(
  new URL("../../migrations/", import.meta.url)
);

const MigrationCount = Schema.Struct({ count: Schema.Finite });

const appliedMigrations = Effect.gen(function* countMigrations() {
  const db = yield* Database;

  const result = yield* db.execute(
    sql`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`
  );

  const [row] = result.rows;

  return yield* Schema.decodeUnknownEffect(MigrationCount)(row);
});

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("migrations", (it) => {
  it.effect(
    "running the migrations again on a migrated database changes nothing",
    () =>
      Effect.gen(function* rerunMigrations() {
        const testPostgres = yield* TestPostgres;
        const appUrl = yield* testPostgres.database;

        const url = testPostgres.migrateUrl(
          Str.slice(new URL(appUrl).pathname, 1)
        );

        const provider = ConfigProvider.fromEnv({ env: { DATABASE_URL: url } });

        yield* Effect.gen(function* rerun() {
          const db = yield* Database;
          const before = yield* appliedMigrations;

          yield* migrate(db, { migrationsFolder });

          const after = yield* appliedMigrations;

          expect(before.count).toBeGreaterThan(0);
          expect(after.count).toBe(before.count);
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );
      })
  );
});
