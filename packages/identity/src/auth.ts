import { CurrentUserProvider } from "@ns-effect-ui/contracts";
import {
  Database,
  account,
  orgKinds,
  orgPaths,
  orgs,
  seats,
  session,
  sql,
  user,
  verification,
} from "@ns-effect-ui/db";
import type { DatabaseService } from "@ns-effect-ui/db";
import { AuthBackendError, Unauthorized } from "@ns-effect-ui/domain";
import type { CurrentUser } from "@ns-effect-ui/domain";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { bearer } from "better-auth/plugins/bearer";
import { emailOTP } from "better-auth/plugins/email-otp";
import { and, eq } from "drizzle-orm";
import type { PgRemoteDatabase } from "drizzle-orm/pg-proxy";
import {
  Cause,
  Config,
  Context,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { Digest, Mac, SecureRandom } from "effect/crypto";
import * as Hex from "effect/encoding/Hex";
import * as Rec from "effect/Record";
import * as Str from "effect/String";

import { Mailer } from "./mailer.ts";
import type { MailMessage, MailerService } from "./mailer.ts";
import { sessionSecurityPlugin } from "./session-security.ts";

const baseKinds = ["board", "committee", "team", "personal"] as const;

export const seedPersonalOrg = Effect.fn("auth.seedPersonalOrg")(
  function* seedPersonalOrgEffect(
    db: DatabaseService,
    userId: string,
    name: string
  ) {
    const random = yield* SecureRandom.SecureRandom;
    const orgId = `p${Str.replaceAll(yield* random.uuidV4(), "-", "")}`;

    yield* db
      .withTenant(
        orgId,
        Effect.gen(function* seedInTenant() {
          yield* db
            .insert(orgKinds)
            .values(
              Arr.map(baseKinds, (kind) => ({
                baseKind: kind,
                id: kind,
                tenantId: orgId,
              }))
            )
            .onConflictDoNothing();

          yield* db
            .insert(orgs)
            .values({
              id: orgId,
              kindId: "personal",
              name: name === "" ? "Personal" : name,
              tenantId: orgId,
            })
            .onConflictDoNothing();

          yield* db
            .insert(orgPaths)
            .values([
              { hierarchy: "ledger", orgId, path: orgId, tenantId: orgId },
              { hierarchy: "structure", orgId, path: orgId, tenantId: orgId },
            ])
            .onConflictDoNothing();

          yield* db
            .insert(seats)
            .values({
              id: `seat-${orgId}`,
              orgId,
              roleKey: "chair",
              tenantId: orgId,
              userId,
            })
            .onConflictDoNothing();
        })
      )
      .pipe(Effect.mapError((cause) => new AuthBackendError({ cause })));
  }
);

export const makeAuth = (config: {
  readonly db: PgRemoteDatabase;
  readonly mailer: MailerService;
  readonly tenantDb: DatabaseService;
  readonly secret: string;
  readonly baseURL: string;
  readonly trustedOrigins: readonly string[];
  readonly rateLimitEnabled?: boolean;
  readonly runContext?: Context.Context<never> | undefined;
}) => {
  const runPromise = <A, E>(effect: Effect.Effect<A, E>): Promise<A> =>
    config.runContext === undefined
      ? Effect.runPromise(effect)
      : Effect.runPromiseWith(config.runContext)(effect);

  const schema = { account, session, user, verification };
  const { origin } = new URL(config.baseURL);

  const CodedMailCause = Schema.Struct({
    cause: Schema.Struct({ code: Schema.optional(Schema.String) }),
  });

  const sendMail = (message: MailMessage, kind: string) =>
    runPromise(
      Effect.gen(function* deliver() {
        const exit = yield* Effect.exit(config.mailer.send(message));

        if (Exit.isFailure(exit)) {
          const failure = Cause.squash(exit.cause);

          const decoded = Option.getOrUndefined(
            yield* Schema.decodeUnknownEffect(CodedMailCause)(failure).pipe(
              Effect.option
            )
          );

          const rawCode = decoded?.cause.code ?? "unknown";

          const code = /^[A-Za-z0-9_-]{1,64}$/u.test(rawCode)
            ? rawCode
            : "unknown";

          yield* Effect.logError("Mail delivery failed", { code, kind });
        }
      })
    );

  const macLayer = Mac.layerWebCrypto.pipe(
    Layer.provide(SecureRandom.layerWebCrypto)
  );

  const hmacHex = (value: string): Promise<string> =>
    runPromise(
      Effect.gen(function* signWithMac() {
        const mac = yield* Mac.Mac;

        const key = yield* Mac.key(
          Mac.hmacSha256,
          new TextEncoder().encode(config.secret)
        );

        const signature = yield* mac.sign(key, new TextEncoder().encode(value));

        return Hex.encode(signature);
      }).pipe(Effect.provide(macLayer))
    );

  const unverifiedAtCodeSignIn = new WeakMap<Request, boolean>();

  const passwordHashAtPasswordSignIn = new WeakMap<Request, string | null>();

  const emailPattern =
    /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/u;

  const HookBody = Schema.Struct({
    email: Schema.optional(Schema.String),
    type: Schema.optional(Schema.String),
  });

  const ReturnedBody = Schema.Struct({
    token: Schema.String,
    user: Schema.Unknown,
  });

  const SendCountRow = Schema.Struct({ sends: Schema.Finite });

  const claimCodeSend = Effect.fn("auth.claimCodeSend")(
    function* claimCodeSendEffect(emailHash: string) {
      const db = config.tenantDb;

      yield* db.execute(
        sql`DELETE FROM sign_in_code_sends WHERE expires_at < now() - interval '1 hour' AND email_hash <> ${emailHash}`
      );

      const result = yield* db.execute(
        sql`INSERT INTO sign_in_code_sends (email_hash, expires_at, sends)
          VALUES (${emailHash}, date_trunc('hour', now()) + interval '1 hour', 1)
          ON CONFLICT (email_hash) DO UPDATE SET
            sends = CASE
              WHEN sign_in_code_sends.expires_at <= now() THEN 1
              ELSE sign_in_code_sends.sends + 1
            END,
            expires_at = CASE
              WHEN sign_in_code_sends.expires_at <= now()
                THEN date_trunc('hour', now()) + interval '1 hour'
              ELSE sign_in_code_sends.expires_at
            END
          RETURNING sends AS sends`
      );

      const [row] = result.rows;
      const decoded = yield* Schema.decodeUnknownEffect(SendCountRow)(row);

      return decoded.sends;
    }
  );

  const sendMutexes = new Map<string, Deferred.Deferred<undefined>>();
  const sendReleases = new WeakMap<Request, Effect.Effect<void>>();

  const releaseSendLock = Effect.fn("auth.releaseSendLock")(
    function* releaseSendLockEffect(key: Request | undefined) {
      if (key === undefined) {
        return;
      }

      const release = sendReleases.get(key);

      if (release !== undefined) {
        sendReleases.delete(key);
        yield* release;
      }
    }
  );

  const acquireSendLock = Effect.fn("auth.acquireSendLock")(
    function* acquireSendLockEffect(hash: string, key: Request) {
      const current = yield* Deferred.make<undefined>();
      const previous = sendMutexes.get(hash);

      sendMutexes.set(hash, current);

      if (previous !== undefined) {
        yield* Deferred.await(previous);
      }

      let released = false;

      const release = Effect.gen(function* releaseOnce() {
        if (released) {
          return;
        }

        released = true;

        if (sendMutexes.get(hash) === current) {
          sendMutexes.delete(hash);
        }

        yield* Deferred.succeed(current, undefined);
      }).pipe(Effect.ignore);

      const fiber = yield* Effect.forkDetach(
        Effect.sleep("3 seconds").pipe(Effect.andThen(release))
      );

      sendReleases.set(
        key,
        Fiber.interrupt(fiber).pipe(Effect.andThen(release), Effect.ignore)
      );
    }
  );

  const rateLimitOptions =
    config.rateLimitEnabled === true
      ? {
          customRules: { "/sign-in/email-otp": { max: 10, window: 60 } },
          enabled: true,
        }
      : { customRules: { "/sign-in/email-otp": { max: 10, window: 60 } } };

  return betterAuth({
    advanced: {
      backgroundTasks: {
        handler: (task) => {
          void task;
        },
      },
    },
    baseURL: config.baseURL,
    database: drizzleAdapter(config.db, {
      provider: "pg",
      schema,
      transaction: true,
    }),
    databaseHooks: {
      session: {
        create: {
          after: (created, context) =>
            context?.path === "/sign-in/email"
              ? runPromise(
                  Effect.asVoid(
                    Effect.gen(function* guardPasswordSession() {
                      const credentials = yield* Effect.tryPromise({
                        catch: (cause) => new AuthBackendError({ cause }),
                        try: () =>
                          config.db
                            .select()
                            .from(account)
                            .where(
                              and(
                                eq(account.userId, created.userId),
                                eq(account.providerId, "credential")
                              )
                            ),
                      });

                      const [credential] = credentials;

                      const remembered =
                        context?.request === undefined
                          ? undefined
                          : passwordHashAtPasswordSignIn.get(context.request);

                      const changed =
                        remembered !== undefined &&
                        credential?.password !== remembered;

                      if (credential === undefined || changed) {
                        yield* Effect.tryPromise({
                          catch: (cause) => new AuthBackendError({ cause }),
                          try: () =>
                            config.db
                              .delete(session)
                              .where(eq(session.id, created.id)),
                        });

                        return yield* Effect.fail(
                          new APIError("UNAUTHORIZED", {
                            message: "Session revoked",
                          })
                        );
                      }

                      return true;
                    })
                  )
                )
              : Promise.resolve(),
        },
      },
      user: {
        create: {
          after: (createdUser) =>
            runPromise(
              seedPersonalOrg(
                config.tenantDb,
                createdUser.id,
                createdUser.name
              ).pipe(Effect.provide(SecureRandom.layerWebCrypto))
            ),
        },
      },
    },
    disabledPaths: [
      "/email-otp/change-email",
      "/email-otp/check-verification-otp",
      "/email-otp/request-email-change",
      "/email-otp/request-password-reset",
      "/email-otp/reset-password",
      "/email-otp/verify-email",
      "/forget-password/email-otp",
      "/list-sessions",
      "/revoke-session",
      "/revoke-sessions",
    ],
    emailAndPassword: {
      enabled: true,
      onPasswordReset: ({ user: resetUser }) =>
        runPromise(
          Effect.tryPromise({
            catch: (cause) => new AuthBackendError({ cause }),
            try: () =>
              config.db.delete(session).where(eq(session.userId, resetUser.id)),
          }).pipe(Effect.asVoid)
        ),
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ token, user: resetUser }) => {
        const link = `${origin}/reset-password?token=${encodeURIComponent(token)}`;

        return sendMail(
          {
            html: `<p>Reset your password: <a href="${link}">${link}</a></p>`,
            subject: "Reset your password",
            text: `Reset your password: ${link}`,
            to: resetUser.email,
          },
          "password-reset"
        );
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: ({ token, user: verifyUser }) => {
        const link = `${origin}/verify-email?token=${encodeURIComponent(token)}`;

        return sendMail(
          {
            html: `<p>Verify your email: <a href="${link}">${link}</a></p>`,
            subject: "Verify your email",
            text: `Verify your email: ${link}`,
            to: verifyUser.email,
          },
          "email-verification"
        );
      },
    },
    hooks: {
      before: createAuthMiddleware((ctx) =>
        runPromise(
          Effect.gen(function* beforeEndpoint() {
            const parsed = Option.getOrUndefined(
              yield* Schema.decodeUnknownEffect(HookBody)(ctx.body).pipe(
                Effect.option
              )
            );

            let blocked: Response | undefined;

            if (
              ctx.path === "/email-otp/send-verification-otp" &&
              parsed?.type === "sign-in" &&
              parsed.email !== undefined &&
              emailPattern.test(Str.toLowerCase(parsed.email))
            ) {
              const normalized = Str.toLowerCase(parsed.email);

              const emailHash = yield* Effect.promise(() =>
                hmacHex(normalized)
              );

              if (ctx.request !== undefined) {
                yield* acquireSendLock(emailHash, ctx.request);
              }

              const sent = yield* claimCodeSend(emailHash).pipe(
                Effect.onError(() => releaseSendLock(ctx.request))
              );

              if (sent > 10) {
                yield* releaseSendLock(ctx.request);

                const body = yield* Schema.encodeEffect(
                  Schema.fromJsonString(Schema.Unknown)
                )({ success: true });

                blocked = new Response(body, {
                  headers: { "content-type": "application/json" },
                  status: 200,
                });
              }
            } else if (
              ctx.path === "/sign-in/email-otp" &&
              ctx.request !== undefined &&
              parsed?.email !== undefined
            ) {
              const normalized = Str.toLowerCase(Str.trim(parsed.email));

              const found = yield* Effect.tryPromise({
                catch: (cause) => new AuthBackendError({ cause }),
                try: () =>
                  config.db
                    .select({ emailVerified: user.emailVerified })
                    .from(user)
                    .where(eq(user.email, normalized))
                    .limit(1),
              }).pipe(Effect.option);

              const [row] = Option.getOrElse(found, () => []);

              unverifiedAtCodeSignIn.set(
                ctx.request,
                row?.emailVerified === false
              );
            } else if (
              ctx.path === "/sign-in/email" &&
              ctx.request !== undefined &&
              parsed?.email !== undefined
            ) {
              const normalized = Str.toLowerCase(parsed.email);

              const found = yield* Effect.tryPromise({
                catch: (cause) => new AuthBackendError({ cause }),
                try: () =>
                  config.db
                    .select({ password: account.password })
                    .from(account)
                    .innerJoin(user, eq(account.userId, user.id))
                    .where(
                      and(
                        eq(user.email, normalized),
                        eq(account.providerId, "credential")
                      )
                    )
                    .limit(1),
              }).pipe(Effect.option);

              const [row] = Option.getOrElse(found, () => []);

              passwordHashAtPasswordSignIn.set(
                ctx.request,
                row?.password ?? null
              );
            }

            return blocked;
          })
        )
      ),
      after: createAuthMiddleware((ctx) =>
        runPromise(
          Effect.gen(function* afterEndpoint() {
            yield* releaseSendLock(ctx.request);

            const contextBody = yield* Schema.decodeEffect(
              Schema.Struct({
                returned: Schema.optional(Schema.Unknown),
              })
            )(ctx.context).pipe(Effect.option);

            const returned = Option.getOrUndefined(contextBody)?.returned;

            const parsed =
              returned === undefined
                ? undefined
                : Option.getOrUndefined(
                    yield* Schema.decodeUnknownEffect(ReturnedBody)(
                      returned
                    ).pipe(Effect.option)
                  );

            const removed =
              ctx.request !== undefined &&
              unverifiedAtCodeSignIn.get(ctx.request) === true;

            const modified =
              ctx.path === "/sign-in/email-otp" && parsed !== undefined
                ? { ...parsed, passwordRemoved: removed }
                : undefined;

            return modified;
          })
        )
      ),
    },
    rateLimit: rateLimitOptions,
    plugins: [
      bearer({ requireSignature: true }),
      sessionSecurityPlugin(config.db, runPromise),
      emailOTP({
        allowedAttempts: 3,
        expiresIn: 300,
        otpLength: 6,
        rateLimit: { max: 3, window: 60 },
        sendVerificationOTP: ({ email, otp, type }) => {
          if (type !== "sign-in") {
            return Promise.resolve();
          }

          return sendMail(
            {
              html: `<p>Enter this code to sign in:</p><p style="font-size:32px;font-weight:bold;letter-spacing:4px">${otp}</p><p>This code expires in 5 minutes.</p><p>If you did not ask for this, ignore this email.</p>`,
              subject: `${otp} is your App sign-in code`,
              text: `Enter this code to sign in:\n\n${otp}\n\nThis code expires in 5 minutes.\n\nIf you did not ask for this, ignore this email.`,
              to: email,
            },
            "sign-in-code"
          );
        },
        storeOTP: { hash: hmacHex },
      }),
    ],
    secret: config.secret,
    trustedOrigins: [...config.trustedOrigins],
  });
};

export type Auth = ReturnType<typeof makeAuth>;

export class BetterAuth extends Context.Service<
  BetterAuth,
  { readonly auth: Auth }
>()("auth/BetterAuth") {
  static readonly layer = (db: PgRemoteDatabase) =>
    Layer.effect(
      BetterAuth,
      Effect.gen(function* makeBetterAuth() {
        const tenantDb = yield* Database;
        const mailer = yield* Mailer;
        const secret = yield* Config.Redacted("BETTER_AUTH_SECRET");
        const baseURL = yield* Config.URL("BETTER_AUTH_URL");

        const rateLimitEnabled = yield* Config.Boolean(
          "BETTER_AUTH_RATE_LIMIT_ENABLED"
        ).pipe(Config.withDefault(false));

        const trustedOrigins = yield* Config.String(
          "BETTER_AUTH_TRUSTED_ORIGINS"
        ).pipe(
          Config.withDefault(""),
          Config.map((value) =>
            Arr.filter(
              Arr.map(Str.split(value, ","), (origin) => Str.trim(origin)),
              (origin) => origin.length > 0
            )
          )
        );

        const runContext = yield* Effect.context();

        return BetterAuth.of({
          auth: makeAuth({
            baseURL: baseURL.toString(),
            db,
            mailer,
            rateLimitEnabled,
            runContext,
            secret: Redacted.value(secret),
            tenantDb,
            trustedOrigins,
          }),
        });
      })
    ).pipe(Layer.provide(Database.layer));
}

const SessionUser = Schema.Struct({
  id: Schema.String,
});

export const CurrentUserProviderLive = Layer.effect(
  CurrentUserProvider,
  Effect.gen(function* makeCurrentUserProvider() {
    const { auth } = yield* BetterAuth;
    const db = yield* Database;
    const digestService = yield* Digest.Digest;

    const get = Effect.fn("auth.getCurrentUser")(function* getCurrentUser(
      headers: Record<string, string>
    ) {
      const requestHeaders = new Headers(Rec.toEntries(headers));

      const authorization = headers.authorization ?? headers.Authorization;

      if (authorization !== undefined) {
        const [scheme, token] = Str.split(authorization, " ");

        if (
          scheme === "Bearer" &&
          token !== undefined &&
          Str.startsWith("agt_")(token)
        ) {
          const tokenHash = yield* digestService
            .digestHex(Digest.sha256, new TextEncoder().encode(token))
            .pipe(Effect.mapError((cause) => new AuthBackendError({ cause })));

          const rows = yield* db
            .execute(
              sql`SELECT tenant_id, agent_id, owner_user_id, credential_active FROM agent_credential_by_token_hash(${tokenHash})`
            )
            .pipe(Effect.mapError((cause) => new AuthBackendError({ cause })));

          const [row] = rows.rows;

          if (row === undefined) {
            return yield* new Unauthorized({ message: "Unauthorized" });
          }

          const decoded = yield* Schema.decodeUnknownEffect(
            Schema.Struct({
              agent_id: Schema.String,
              credential_active: Schema.Boolean,
              owner_user_id: Schema.String,
              tenant_id: Schema.String,
            })
          )(row).pipe(
            Effect.mapError((cause) => new AuthBackendError({ cause }))
          );

          if (!decoded.credential_active) {
            return yield* new Unauthorized({ message: "Unauthorized" });
          }

          return {
            agentId: decoded.agent_id,
            delegatingUserId: decoded.owner_user_id,
            id: decoded.owner_user_id,
            principalType: "Agent",
          } satisfies CurrentUser["Service"];
        }
      }

      const result = yield* Effect.tryPromise({
        catch: (cause) => new AuthBackendError({ cause }),
        try: () => auth.api.getSession({ headers: requestHeaders }),
      });

      const sessionUser = result?.user;

      if (!sessionUser) {
        return yield* new Unauthorized({ message: "Unauthorized" });
      }

      const decodedUser = yield* Schema.decodeEffect(SessionUser)(
        sessionUser
      ).pipe(Effect.mapError((cause) => new AuthBackendError({ cause })));

      const subject: CurrentUser["Service"] = {
        id: decodedUser.id,
      };

      return subject;
    });

    return CurrentUserProvider.of({ get });
  })
).pipe(Layer.provide(Database.layer), Layer.provide(Digest.layerWebCrypto));
