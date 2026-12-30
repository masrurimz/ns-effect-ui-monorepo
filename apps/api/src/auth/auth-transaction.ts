import type { PgClient } from "@effect/sql-pg";
import { APIError } from "better-auth/api";
import type { EmptyRelations } from "drizzle-orm";
import type { PgDialect, PgTransactionConfig } from "drizzle-orm/pg-core";
import { PgAsyncTransaction } from "drizzle-orm/pg-core/async";
import type {
  PgRemoteQueryResultHKT,
  PgRemoteSession,
} from "drizzle-orm/pg-proxy";
import { Cause, Effect, Exit, Option, Schema } from "effect";
import type { Context } from "effect";

export type Run = <A, E>(effect: Effect.Effect<A, E>) => Promise<A>;

const SqlReason = Schema.Struct({
  reason: Schema.Struct({ cause: Schema.Unknown }),
});

const PgErrorBody = Schema.Struct({
  cause: Schema.optional(Schema.Unknown),
  code: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
});

export const runSquashed =
  (context: Context.Context<never>): Run =>
  (effect) =>
    Effect.runPromiseExitWith(context)(effect).then((exit) => {
      if (Exit.isSuccess(exit)) {
        return exit.value;
      }

      const error: unknown = Cause.squash(exit.cause);

      const parsed = Option.getOrUndefined(
        Effect.runSync(
          Schema.decodeUnknownEffect(SqlReason)(error).pipe(Effect.option)
        )
      );

      const cause = parsed?.reason.cause ?? error;

      let level: unknown = cause;
      let trigger = false;

      for (let depth = 0; depth < 5 && level !== undefined; depth += 1) {
        const pgError = Option.getOrUndefined(
          Effect.runSync(
            Schema.decodeUnknownEffect(PgErrorBody)(level).pipe(Effect.option)
          )
        );

        if (pgError === undefined) {
          break;
        }

        if (
          pgError.code === "23514" &&
          pgError.message === "no credential account for unverified user"
        ) {
          trigger = true;
          break;
        }

        level = pgError.cause;
      }

      if (trigger) {
        throw new APIError("UNAUTHORIZED", {
          code: "SESSION_CREDENTIAL_GONE",
          message: "Session revoked",
        });
      }

      throw cause;
    });

export type Transaction = PgAsyncTransaction<PgRemoteQueryResultHKT>;

export type CreateTx = (runEffect: Run, nestedIndex: number) => Transaction;

export type RunInTransaction = <T>(
  client: PgClient.PgClient,
  runEffect: Run,
  operation: (tx: Transaction) => Promise<T>,
  createTx: CreateTx,
  config?: PgTransactionConfig
) => Promise<T>;

export class AuthTransaction extends PgAsyncTransaction<PgRemoteQueryResultHKT> {
  private readonly client: PgClient.PgClient;
  private readonly runEffect: Run;
  private readonly runInTransaction: RunInTransaction;
  private readonly createTx: CreateTx;

  constructor(
    client: PgClient.PgClient,
    runEffect: Run,
    runInTransaction: RunInTransaction,
    createTx: CreateTx,
    dialect: PgDialect,
    session: PgRemoteSession<EmptyRelations>,
    relations: EmptyRelations,
    nestedIndex: number
  ) {
    super(dialect, session, relations, nestedIndex, false);
    this.client = client;
    this.runEffect = runEffect;
    this.runInTransaction = runInTransaction;
    this.createTx = createTx;
  }

  transaction<T>(
    operation: (tx: Transaction) => Promise<T>,
    config?: PgTransactionConfig
  ): Promise<T> {
    return this.runInTransaction(
      this.client,
      this.runEffect,
      operation,
      (nextRun) => this.createTx(nextRun, this.nestedIndex + 1),
      config
    );
  }
}
