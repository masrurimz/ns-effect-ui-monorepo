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
import { bearer } from "better-auth/plugins/bearer";
import { emailOTP } from "better-auth/plugins/email-otp";
import type { PgRemoteDatabase } from "drizzle-orm/pg-proxy";
import {
  Config,
  Context,
  Effect,
  Cause,
  Exit,
  Layer,
  Redacted,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";
import * as Rec from "effect/Record";
import * as Str from "effect/String";

import { Mailer } from "./mailer.ts";
import type { MailMessage, MailerService } from "./mailer.ts";

const baseKinds = ["board", "committee", "team", "personal"] as const;

export const seedPersonalOrg = (
  db: DatabaseService,
  userId: string,
  name: string
) =>
  Effect.gen(function* seedPersonalOrgEffect() {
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
  });

export const makeAuth = (config: {
  readonly db: PgRemoteDatabase;
  readonly mailer: MailerService;
  readonly tenantDb: DatabaseService;
  readonly secret: string;
  readonly baseURL: string;
  readonly trustedOrigins: readonly string[];
}) => {
  const schema = { account, session, user, verification };
  const { origin } = new URL(config.baseURL);

  const sendMail = (message: MailMessage) =>
    Effect.runPromise(
      Effect.gen(function* deliver() {
        const exit = yield* Effect.exit(config.mailer.send(message));

        if (Exit.isFailure(exit)) {
          yield* Effect.logError("Mail delivery failed", {
            cause: Cause.pretty(exit.cause),
            subject: message.subject,
            to: message.to,
          });
        }
      })
    );

  const hashSignInCode = (otp: string): Promise<string> =>
    globalThis.crypto.subtle
      .importKey(
        "raw",
        new TextEncoder().encode(config.secret),
        { hash: "SHA-256", name: "HMAC" },
        false,
        ["sign"]
      )
      .then((key) =>
        globalThis.crypto.subtle.sign(
          "HMAC",
          key,
          new TextEncoder().encode(otp)
        )
      )
      .then((signature) =>
        Arr.join(
          Arr.map([...new Uint8Array(signature)], (byte) =>
            Str.padStart(byte.toString(16), 2, "0")
          ),
          ""
        )
      );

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
      user: {
        create: {
          after: (createdUser) =>
            Effect.runPromise(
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
    ],
    emailAndPassword: {
      enabled: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ token, user: resetUser }) => {
        const link = `${origin}/reset-password?token=${encodeURIComponent(token)}`;

        return sendMail({
          html: `<p>Reset your password: <a href="${link}">${link}</a></p>`,
          subject: "Reset your password",
          text: `Reset your password: ${link}`,
          to: resetUser.email,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: ({ token, user: verifyUser }) => {
        const link = `${origin}/verify-email?token=${encodeURIComponent(token)}`;

        return sendMail({
          html: `<p>Verify your email: <a href="${link}">${link}</a></p>`,
          subject: "Verify your email",
          text: `Verify your email: ${link}`,
          to: verifyUser.email,
        });
      },
    },
    plugins: [
      bearer(),
      emailOTP({
        allowedAttempts: 3,
        expiresIn: 300,
        otpLength: 6,
        rateLimit: { max: 3, window: 60 },
        sendVerificationOTP: ({ email, otp, type }) => {
          if (type !== "sign-in") {
            return Promise.resolve();
          }

          return sendMail({
            html: `<p>Enter this code to sign in:</p><p style="font-size:32px;font-weight:bold;letter-spacing:4px">${otp}</p><p>This code expires in 5 minutes.</p><p>If you did not ask for this, ignore this email.</p>`,
            subject: `${otp} is your App sign-in code`,
            text: `Enter this code to sign in:\n\n${otp}\n\nThis code expires in 5 minutes.\n\nIf you did not ask for this, ignore this email.`,
            to: email,
          });
        },
        storeOTP: { hash: hashSignInCode },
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

        return BetterAuth.of({
          auth: makeAuth({
            baseURL: baseURL.toString(),
            db,
            mailer,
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
          const digest = yield* Effect.tryPromise({
            catch: (cause) => new AuthBackendError({ cause }),
            try: () =>
              globalThis.crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(token)
              ),
          });

          const tokenHash = Arr.join(
            Arr.map([...new Uint8Array(digest)], (byte) =>
              Str.padStart(byte.toString(16), 2, "0")
            ),
            ""
          );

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
).pipe(Layer.provide(Database.layer));
