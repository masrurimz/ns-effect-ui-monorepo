import { fileURLToPath } from "node:url";

import { NodeServices } from "@effect/platform-node";
import { Context, Effect, Layer, Schedule, Stream, String } from "effect";
import type { Scope } from "effect";
import { SecureRandom } from "effect/crypto";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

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
      const random = yield* SecureRandom.SecureRandom;
      const uniqueId = Effect.map(random.uuidV4(), String.replaceAll("-", ""));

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
                command: [command, ...args].join(" "),
                exitCode,
                stderr,
              });
            }

            return stdout.trim();
          })
        );

      const container = `ns-effect-ui-test-${yield* uniqueId}`;
      yield* Effect.acquireRelease(
        run("docker", [
          "run",
          "-d",
          "--rm",
          "--name",
          container,
          "--tmpfs",
          "/var/lib/postgresql/data",
          "-e",
          `POSTGRES_PASSWORD=${password}`,
          "-p",
          "127.0.0.1::5432",
          "postgres:17-alpine",
        ]),
        () => Effect.ignore(run("docker", ["rm", "-f", container]))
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
      const port = mapping.split(":").at(-1) ?? "";

      const migrateUrlFor = (database: string) =>
        `postgres://postgres:${password}@127.0.0.1:${port}/${database}`;

      const appUrlFor = (database: string) =>
        `postgres://ns_app:${appPassword}@127.0.0.1:${port}/${database}`;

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

      const database = Effect.acquireRelease(
        Effect.gen(function* createDatabase() {
          const name = `test_${yield* uniqueId}`;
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
  ).pipe(
    Layer.provide(
      Layer.mergeAll(NodeServices.layer, SecureRandom.layerWebCrypto)
    )
  );
}
