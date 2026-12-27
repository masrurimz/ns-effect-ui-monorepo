import { fileURLToPath } from "node:url";

import { NodeServices } from "@effect/platform-node";
import {
  Config,
  Context,
  Effect,
  Layer,
  Option,
  Schedule,
  Stream,
} from "effect";
import type { Scope } from "effect";
import * as Arr from "effect/Array";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import * as Str from "effect/String";

import { CommandFailed } from "./command-failed.ts";

const packageDir = fileURLToPath(new URL("../../", import.meta.url));

const templateName = "app_template";

const password = "postgres";

const appPassword = "apppass";

export class TestPostgres extends Context.Service<
  TestPostgres,
  {
    readonly database: Effect.Effect<string, never, Scope.Scope>;
    readonly migrateUrl: (database: string) => string;
    readonly appUrl: (database: string) => string;
  }
>()("test/TestPostgres") {
  static readonly layer = Layer.effect(
    TestPostgres,
    Effect.gen(function* startPostgres() {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

      const run = (
        command: string,
        args: readonly string[],
        env?: Record<string, string>
      ) =>
        Effect.scoped(
          Effect.gen(function* runCommand() {
            const handle = yield* spawner.spawn(
              ChildProcess.make(command, args, {
                cwd: packageDir,
                env,
                extendEnv: true,
              })
            );

            const [stdout, stderr, exitCode] = yield* Effect.all(
              [
                Stream.mkString(Stream.decodeText(handle.stdout)),
                Stream.mkString(Stream.decodeText(handle.stderr)),
                handle.exitCode,
              ],
              { concurrency: "unbounded" }
            );

            if (exitCode !== 0) {
              return yield* new CommandFailed({
                command: Arr.join([command, ...args], " "),
                exitCode,
                stderr,
              });
            }

            return Str.trim(stdout);
          })
        );

      const reused = yield* Config.option(
        Config.String("TEST_POSTGRES_CONTAINER")
      );

      const container = Option.isSome(reused)
        ? reused.value
        : yield* Effect.acquireRelease(
            run("docker", [
              "run",
              "-d",
              "--rm",
              "--label",
              "ns-effect-ui-test",
              "--tmpfs",
              "/var/lib/postgresql/data",
              "-e",
              `POSTGRES_PASSWORD=${password}`,
              "-p",
              "127.0.0.1::5432",
              "postgres:17-alpine",
            ]),
            (id) => Effect.ignore(run("docker", ["rm", "-f", id]))
          );

      const psql = (statement: string) =>
        run("docker", [
          "exec",
          container,
          "psql",
          "-h",
          "127.0.0.1",
          "-U",
          "postgres",
          "-v",
          "ON_ERROR_STOP=1",
          "-tA",
          "-c",
          statement,
        ]);

      yield* run("docker", [
        "exec",
        container,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres",
      ]).pipe(
        Effect.retry({ schedule: Schedule.spaced("500 millis"), times: 120 })
      );

      const mapping = yield* run("docker", ["port", container, "5432/tcp"]);
      const port = Str.split(mapping, ":").at(-1) ?? "";

      const migrateUrlFor = (database: string) =>
        `postgres://postgres:${password}@127.0.0.1:${port}/${database}`;

      const appUrlFor = (database: string) =>
        `postgres://ns_app:${appPassword}@127.0.0.1:${port}/${database}`;

      const prepared = yield* psql(
        `SELECT 'prepared' FROM pg_database WHERE datname='${templateName}'`
      );

      if (!Str.includes(prepared, "prepared")) {
        yield* psql(`CREATE DATABASE ${templateName}`);
        yield* run("bun", ["run", "src/migrate.ts"], {
          DATABASE_MIGRATE_URL: migrateUrlFor(templateName),
        });
        yield* run("bun", ["run", "src/migrate.ts"], {
          DATABASE_MIGRATE_URL: migrateUrlFor(templateName),
        });

        yield* psql(
          `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='ns_app') THEN CREATE ROLE ns_app LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOBYPASSRLS; ELSE ALTER ROLE ns_app LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOBYPASSRLS; END IF; END $$;`
        );
      }

      const database = Effect.acquireRelease(
        Effect.gen(function* createDatabase() {
          const name = yield* psql(
            "SELECT 'test_' || replace(gen_random_uuid()::text, '-', '')"
          );

          yield* psql(`CREATE DATABASE ${name} TEMPLATE ${templateName}`);

          return name;
        }).pipe(Effect.orDie),
        (name) =>
          Effect.ignore(psql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`))
      ).pipe(Effect.map(appUrlFor));

      return TestPostgres.of({
        appUrl: appUrlFor,
        database,
        migrateUrl: migrateUrlFor,
      });
    }).pipe(Effect.orDie)
  ).pipe(Layer.provide(NodeServices.layer));
}
