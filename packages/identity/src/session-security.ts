import { session } from "@ns-effect-ui/db";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, sessionMiddleware } from "better-auth/api";
import { and, eq, gt, ne } from "drizzle-orm";
import type { PgRemoteDatabase } from "drizzle-orm/pg-proxy";
import { DateTime, Effect, Schema } from "effect";
import * as Arr from "effect/Array";

const RevokeSessionBodySchema = Schema.Struct({
  sessionId: Schema.String.pipe(
    Schema.check(Schema.isMinLength(1)),
    Schema.check(Schema.isMaxLength(128))
  ),
});

const listSecuritySessions = (
  db: PgRemoteDatabase,
  runPromise: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
) =>
  createAuthEndpoint(
    "/security/sessions",
    {
      method: "GET",
      requireHeaders: true,
      use: [sessionMiddleware],
    },
    (ctx) =>
      runPromise(
        Effect.gen(function* list() {
          const current = ctx.context.session?.session;
          const callerId = ctx.context.session?.user.id;

          if (current === undefined || callerId === undefined) {
            return yield* Effect.promise(() => Promise.resolve(ctx.json([])));
          }

          const now = DateTime.toDate(yield* DateTime.now);

          const rows = yield* Effect.promise(() =>
            db
              .select({
                createdAt: session.createdAt,
                expiresAt: session.expiresAt,
                id: session.id,
                ipAddress: session.ipAddress,
                updatedAt: session.updatedAt,
                userAgent: session.userAgent,
              })
              .from(session)
              .where(
                and(eq(session.userId, callerId), gt(session.expiresAt, now))
              )
              .orderBy(session.updatedAt)
          );

          return yield* Effect.promise(() =>
            Promise.resolve(
              ctx.json(
                Arr.map(rows, (row) => ({
                  ...row,
                  isCurrent: row.id === current.id,
                }))
              )
            )
          );
        })
      )
  );

const revokeSecuritySession = (
  db: PgRemoteDatabase,
  runPromise: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
) =>
  createAuthEndpoint(
    "/security/sessions/revoke",
    {
      body: Schema.toStandardSchemaV1(RevokeSessionBodySchema),
      method: "POST",
      requireHeaders: true,
      use: [sessionMiddleware],
    },
    (ctx) =>
      runPromise(
        Effect.gen(function* revoke() {
          const currentId = ctx.context.session?.session.id;

          if (currentId !== undefined) {
            yield* Effect.promise(() =>
              db
                .delete(session)
                .where(
                  and(
                    eq(session.id, ctx.body.sessionId),
                    eq(session.userId, ctx.context.session?.user.id ?? ""),
                    ne(session.id, currentId)
                  )
                )
            );
          }

          return yield* Effect.promise(() =>
            Promise.resolve(ctx.json({ status: true }))
          );
        })
      )
  );

export const sessionSecurityPlugin = (
  db: PgRemoteDatabase,
  runPromise: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
) =>
  ({
    endpoints: {
      listSecuritySessions: listSecuritySessions(db, runPromise),
      revokeSecuritySession: revokeSecuritySession(db, runPromise),
    },
    id: "session-security",
  }) satisfies BetterAuthPlugin;
