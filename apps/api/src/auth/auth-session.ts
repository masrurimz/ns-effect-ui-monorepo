import type { PgClient } from "@effect/sql-pg";
import { APIError } from "better-auth/api";
import type { EmptyRelations } from "drizzle-orm";
import type { PgDialect, PreparedQueryConfig } from "drizzle-orm/pg-core";
import { PgRemoteSession } from "drizzle-orm/pg-proxy";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";

import { AuthTransaction, runSquashed } from "./auth-transaction.ts";
import type { CreateTx, Run, RunInTransaction } from "./auth-transaction.ts";

const isCredentialGuardFailure = Schema.is(
  Schema.Struct({
    cause: Schema.Struct({
      code: Schema.Literal("23514"),
      message: Schema.Literal("no credential account for unverified user"),
    }),
  })
);

const answerCredentialGuard = (error: Error): never => {
  if (isCredentialGuardFailure(error)) {
    throw new APIError("UNAUTHORIZED", {
      code: "SESSION_CREDENTIAL_GONE",
      message: "Session revoked",
    });
  }

  throw error;
};

const runInTransaction: RunInTransaction = (
  client,
  runEffect,
  operation,
  createTx,
  config
) =>
  runEffect(
    client.withTransaction(
      Effect.gen(function* runTransaction() {
        const context = yield* Effect.context();
        const tx = createTx(runSquashed(context), 0);

        return yield* Effect.promise(() =>
          config === undefined
            ? operation(tx)
            : tx.setTransaction(config).then(() => operation(tx))
        );
      })
    )
  );

export const createSession = function createSession(
  client: PgClient.PgClient,
  dialect: PgDialect,
  relations: EmptyRelations,
  runEffect: Run,
  nestedIndex: number
): PgRemoteSession<EmptyRelations> {
  const createTx: CreateTx = function createTx(nextRun, nextNestedIndex) {
    return new AuthTransaction(
      client,
      nextRun,
      runInTransaction,
      createTx,
      dialect,
      createSession(client, dialect, relations, nextRun, nextNestedIndex),
      relations,
      nextNestedIndex
    );
  };

  const session = new PgRemoteSession(
    (sql, params, method) =>
      runEffect(
        Effect.gen(function* execute() {
          const statement = client.unsafe(sql, params);

          if (method === "all") {
            const rows = yield* statement.values;

            return { rows: Arr.map(rows, (row) => [...row]) };
          }

          yield* statement.raw;

          return { rows: [] };
        })
      ),
    dialect,
    relations
  );

  const prepareQuery = session.prepareQuery.bind(session);

  session.prepareQuery = <T extends PreparedQueryConfig>(
    ...args: Parameters<typeof prepareQuery>
  ) => {
    const prepared = prepareQuery<T>(...args);
    const execute = prepared.execute.bind(prepared);

    prepared.execute = (values) => execute(values).catch(answerCredentialGuard);

    return prepared;
  };

  session.transaction = (operation, config) =>
    runInTransaction(
      client,
      runEffect,
      operation,
      (nextRun) => createTx(nextRun, nestedIndex),
      config
    );

  return session;
};
