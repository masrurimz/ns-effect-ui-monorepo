import { fileURLToPath } from "node:url";

import { BunRuntime } from "@effect/platform-bun";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Config, Effect, Option, Redacted, Schema } from "effect";

import { Database } from "./database.ts";

const migrationsDir =
  typeof Bun !== "undefined" && Bun.isStandaloneExecutable
    ? `${import.meta.dirname}/migrations`
    : fileURLToPath(new URL("../migrations/", import.meta.url));

const program = Effect.gen(function* migrateDatabase() {
  const db = yield* Database;
  yield* migrate(db, { migrationsFolder: migrationsDir });

  const appPassword = yield* Config.Redacted("APP_DATABASE_PASSWORD").pipe(
    Config.option
  );

  if (Option.isSome(appPassword)) {
    const result = yield* db.execute(
      sql`SELECT format('ALTER ROLE ns_app PASSWORD %L', ${Redacted.value(appPassword.value)}::text) AS statement`
    );

    const [row] = yield* Schema.decodeUnknownEffect(
      Schema.Tuple([Schema.Struct({ statement: Schema.String })])
    )(result.rows);

    yield* db.execute(sql.raw(row.statement));
  }

  yield* Effect.logInfo("migrated");
});

BunRuntime.runMain(program.pipe(Effect.provide(Database.layerOwner)));
