import { format } from "node:util";

import { expect, layer } from "@effect/vitest";
import {
  Database,
  session as sessionTable,
  sql,
  verification,
} from "@ns-effect-ui/db";
import { eq } from "drizzle-orm";
import {
  ConfigProvider,
  DateTime,
  Deferred,
  Effect,
  Fiber,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import {
  TestApi,
  TestApiLive,
  baseUrl,
  clearTestMails,
  membersForUser,
  setMailOutage,
  signUp,
  testMails,
} from "../support/test-api.ts";

const postAuth = Effect.fn("postAuth")(function* postAuth(
  path: string,
  body: Readonly<Record<string, string>>,
  token?: string
) {
  const request = HttpClientRequest.post(`${baseUrl}/api/auth${path}`).pipe(
    HttpClientRequest.bodyJsonUnsafe(body)
  );

  const withAuth =
    token === undefined
      ? request
      : HttpClientRequest.setHeader(
          request,
          "authorization",
          `Bearer ${token}`
        );

  const response = yield* HttpClient.execute(withAuth);

  return {
    contentType: response.headers["content-type"] ?? "",
    token: response.headers["set-auth-token"] ?? "",
    status: response.status,
    text: yield* response.text,
  };
});

const getAuth = Effect.fn("getAuth")(function* getAuth(
  path: string,
  token?: string
) {
  const request = HttpClientRequest.get(`${baseUrl}/api/auth${path}`);

  const withAuth =
    token === undefined
      ? request
      : HttpClientRequest.setHeader(
          request,
          "authorization",
          `Bearer ${token}`
        );

  const response = yield* HttpClient.execute(withAuth);

  return { status: response.status, text: yield* response.text };
});

const codeFromMail = (email: string): string => {
  const mail = Option.getOrUndefined(
    Arr.findLast(
      testMails,
      (candidate) =>
        candidate.to === email &&
        Str.includes("sign-in code")(candidate.subject)
    )
  );

  expect(mail, `no sign-in code mail for ${email}`).toBeDefined();

  const match = /(?<code>\d{6}) is your /u.exec(mail?.subject ?? "");

  expect(match, `no code in subject for ${email}`).not.toBeNull();

  return match?.groups?.code ?? "";
};

const requestCode = (email: string) =>
  postAuth("/email-otp/send-verification-otp", { email, type: "sign-in" });

const signInWithCode = (email: string, code: string) =>
  postAuth("/sign-in/email-otp", { email, otp: code });

const sessionsForUser = Effect.fn("sessionsForUser")(function* sessionsForUser(
  databaseUrl: string,
  userId: string
) {
  return yield* Effect.gen(function* readSessions() {
    const db = yield* Database;

    return yield* db
      .select()
      .from(sessionTable)
      .where(eq(sessionTable.userId, userId));
  }).pipe(
    Effect.provide(Database.layer),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({ env: { DATABASE_URL: databaseUrl } })
    )
  );
});

const renameTable = Effect.fn("renameTable")(function* renameTable(
  databaseUrl: string,
  from: string,
  to: string
) {
  return yield* Effect.gen(function* rename() {
    const db = yield* Database;

    yield* db.execute(sql.raw(`ALTER TABLE ${from} RENAME TO ${to}`));
  }).pipe(
    Effect.provide(Database.layerOwner),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({
        env: {
          DATABASE_MIGRATE_URL: Str.replace(
            databaseUrl,
            "ns_app:apppass",
            "postgres:postgres"
          ),
          DATABASE_URL: databaseUrl,
        },
      })
    )
  );
});

const deleteCredentialWhileHeld = Effect.fn("deleteCredentialWhileHeld")(
  function* deleteCredentialWhileHeld(
    databaseUrl: string,
    userId: string,
    started: Deferred.Deferred<null>,
    release: Deferred.Deferred<null>
  ) {
    return yield* Effect.gen(function* holdRow() {
      const db = yield* Database;

      yield* db.withTenant(
        "credential-hold",
        Effect.gen(function* locked() {
          yield* db.execute(
            sql`SELECT id FROM account WHERE user_id = ${userId} AND provider_id = 'credential' FOR UPDATE`
          );

          yield* Deferred.succeed(started, null);
          yield* Deferred.await(release);

          yield* db.execute(
            sql`DELETE FROM account WHERE user_id = ${userId} AND provider_id = 'credential'`
          );
        })
      );
    }).pipe(
      Effect.provide(Database.layer),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({ env: { DATABASE_URL: databaseUrl } })
      )
    );
  }
);

const withCapturedConsole = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.suspend(() => {
    const lines: string[] = [];
    const originalError = console.error;
    const originalLog = console.log;

    const restore = () => {
      console.error = originalError;
      console.log = originalLog;
    };

    const capture = (...args: readonly unknown[]) => {
      lines.push(format(...args));
    };

    return Effect.gen(function* captured() {
      console.error = capture;
      console.log = capture;

      const result = yield* effect;

      return { lines, result };
    }).pipe(Effect.ensuring(Effect.sync(restore)));
  });

const expireSendLimits = Effect.fn("expireSendLimits")(
  function* expireSendLimits(databaseUrl: string) {
    return yield* Effect.gen(function* expireLimits() {
      const db = yield* Database;

      yield* db.execute(
        sql`UPDATE sign_in_code_sends SET expires_at = now() - interval '1 second'`
      );
    }).pipe(
      Effect.provide(Database.layer),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({ env: { DATABASE_URL: databaseUrl } })
      )
    );
  }
);

const tokenFromMail = (needle: string): string => {
  const mail = Option.getOrUndefined(
    Arr.findFirst(testMails, (candidate) =>
      Str.includes(`${candidate.text}\n${candidate.html}`, needle)
    )
  );

  expect(mail, `no mail containing ${needle}`).toBeDefined();

  const match = /[?&]token=(?<token>[^&\s"]+)/u.exec(
    `${mail?.text}\n${mail?.html}`
  );

  expect(match, `no token in mail for ${needle}`).not.toBeNull();

  return decodeURIComponent(match?.groups?.token ?? "");
};

const resetRaceRound = Effect.fn("resetRaceRound")(function* resetRaceRound(
  databaseUrl: string,
  verified: boolean,
  round: number
) {
  return yield* Effect.gen(function* raceRound() {
    const email = `reset-race-${verified ? "verified" : "unverified"}-${round}@example.com`;
    const { userId } = yield* signUp(email);

    if (verified) {
      const verifyMail = Option.getOrUndefined(
        Arr.findFirst(testMails, (candidate) =>
          Str.includes(candidate.text, "/verify-email")
        )
      );

      const verifyMatch = /[?&]token=(?<token>[^&\s"]+)/u.exec(
        verifyMail?.text ?? ""
      );

      const verifiedReply = yield* getAuth(
        `/verify-email?token=${encodeURIComponent(verifyMatch?.groups?.token ?? "")}`
      );

      expect(verifiedReply.status).toBe(200);
    }

    clearTestMails();

    const requested = yield* postAuth("/request-password-reset", {
      email,
      redirectTo: `${baseUrl}/reset-password`,
    });

    expect(requested.status).toBe(200);

    const token = tokenFromMail("/reset-password?");

    const attempts = Arr.makeBy(40, (index) =>
      Effect.sleep(`${index * 25} millis`).pipe(
        Effect.andThen(
          postAuth("/sign-in/email", { email, password: "password-123" })
        )
      )
    );

    const reset = Effect.sleep("250 millis").pipe(
      Effect.andThen(
        postAuth("/reset-password", {
          newPassword: "new-password-456",
          token,
        })
      )
    );

    const results = yield* Effect.all([reset, ...attempts], {
      concurrency: "unbounded",
    });

    expect(results[0]?.status).toBe(200);

    yield* Effect.sleep("300 millis");

    const rows = yield* sessionsForUser(databaseUrl, userId);

    return {
      okAttempts: Arr.filter(
        Arr.drop(results, 1),
        (reply) => reply.status === 200
      ).length,
      surviving: rows.length,
    };
  });
});

const OtpSignInResponse = Schema.Struct({
  token: Schema.String,
  user: Schema.Struct({
    email: Schema.String,
    emailVerified: Schema.Boolean,
    id: Schema.String,
    name: Schema.String,
  }),
});

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "email code sign-in",
  (it) => {
    it.effect(
      "signs in a new person by code, mails the code plainly, and seeds a workspace",
      () =>
        Effect.gen(function* newPerson() {
          clearTestMails();
          const api = yield* TestApi;
          const email = "code-new@example.com";

          const sent = yield* requestCode(email);

          expect(sent.status).toBe(200);
          expect(testMails).toHaveLength(1);

          const code = codeFromMail(email);
          const [mail] = testMails;

          expect(mail?.to).toBe(email);
          expect(mail?.subject).toBe(`${code} is your App sign-in code`);
          expect(mail?.text).toContain(code);
          expect(mail?.html).toContain(code);
          expect(mail?.text).toContain("5 minutes");
          expect(mail?.html).toContain("5 minutes");
          expect(mail?.text).toContain(
            "If you did not ask for this, ignore this email."
          );
          expect(mail?.html).toContain(
            "If you did not ask for this, ignore this email."
          );

          const signedIn = yield* signInWithCode(email, code);

          expect(signedIn.status).toBe(200);

          const body = yield* Schema.decodeUnknownEffect(OtpSignInResponse)(
            yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(
              signedIn.text
            )
          );

          expect(body.user.email).toBe(email);
          expect(body.user.emailVerified).toBe(true);
          expect(body.user.name).toBe("");

          const session = yield* getAuth("/get-session", signedIn.token);

          expect(session.text).toContain(email);

          const members = yield* membersForUser(api.databaseUrl, body.user.id);

          expect(members).toHaveLength(1);

          const named = yield* postAuth(
            "/update-user",
            { name: "Code Person" },
            signedIn.token
          );

          expect(named.status).toBe(200);

          const afterName = yield* getAuth("/get-session", signedIn.token);

          expect(afterName.text).toContain('"name":"Code Person"');
        })
    );

    it.effect(
      "signs in an existing verified person to the same account and keeps the password",
      () =>
        Effect.gen(function* verifiedPerson() {
          clearTestMails();
          const email = "code-verified@example.com";
          const { userId } = yield* signUp(email);

          const verifyMail = Option.getOrUndefined(
            Arr.findFirst(testMails, (candidate) =>
              Str.includes(candidate.text, "/verify-email")
            )
          );

          const verifyMatch = /[?&]token=(?<token>[^&\s"]+)/u.exec(
            verifyMail?.text ?? ""
          );

          const verified = yield* getAuth(
            `/verify-email?token=${encodeURIComponent(verifyMatch?.groups?.token ?? "")}`
          );

          expect(verified.status).toBe(200);

          clearTestMails();

          const sent = yield* requestCode(email);

          expect(sent.status).toBe(200);

          const code = codeFromMail(email);
          const signedIn = yield* signInWithCode(email, code);

          expect(signedIn.status).toBe(200);

          const body = yield* Schema.decodeUnknownEffect(OtpSignInResponse)(
            yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(
              signedIn.text
            )
          );

          expect(body.user.id).toBe(userId);

          const byPassword = yield* postAuth("/sign-in/email", {
            email,
            password: "password-123",
          });

          expect(byPassword.status).toBe(200);
        })
    );

    it.effect(
      "cancels an unverified person's old password and sessions on code sign-in",
      () =>
        Effect.gen(function* unverifiedPerson() {
          clearTestMails();
          const email = "code-unverified@example.com";
          const { token: oldToken, userId } = yield* signUp(email);
          clearTestMails();

          yield* requestCode(email);

          const code = codeFromMail(email);
          const signedIn = yield* signInWithCode(email, code);

          expect(signedIn.status).toBe(200);

          const body = yield* Schema.decodeUnknownEffect(OtpSignInResponse)(
            yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(
              signedIn.text
            )
          );

          expect(body.user.id).toBe(userId);
          expect(body.user.emailVerified).toBe(true);

          const byOldPassword = yield* postAuth("/sign-in/email", {
            email,
            password: "password-123",
          });

          expect(byOldPassword.status).toBe(401);

          const oldSession = yield* getAuth("/get-session", oldToken);

          expect(oldSession.text).not.toContain(email);
        })
    );

    it.effect("rejects a wrong code and still accepts the right one", () =>
      Effect.gen(function* wrongCode() {
        clearTestMails();
        const email = "code-wrong@example.com";

        yield* requestCode(email);

        const code = codeFromMail(email);
        const wrongPrefix = Str.startsWith("0")(code) ? "1" : "0";
        const wrong = `${wrongPrefix}${Str.slice(code, 1)}`;

        const rejected = yield* signInWithCode(email, wrong);

        expect(rejected.status).toBe(400);
        expect(rejected.text).toContain("INVALID_OTP");

        const accepted = yield* signInWithCode(email, code);

        expect(accepted.status).toBe(200);
      })
    );

    it.effect("locks the code after three wrong tries", () =>
      Effect.gen(function* threeWrong() {
        clearTestMails();
        const email = "code-locked@example.com";

        yield* requestCode(email);

        const code = codeFromMail(email);
        const wrongPrefix = Str.startsWith("0")(code) ? "1" : "0";
        const wrong = `${wrongPrefix}${Str.slice(code, 1)}`;

        for (let attempt = 0; attempt < 3; attempt += 1) {
          const rejected = yield* signInWithCode(email, wrong);

          expect(rejected.status, `wrong try ${attempt + 1}`).toBe(400);
        }

        const locked = yield* signInWithCode(email, code);

        expect(locked.status).toBe(403);
        expect(locked.text).toContain("TOO_MANY_ATTEMPTS");
      })
    );

    it.effect("rejects an expired code", () =>
      Effect.gen(function* expiredCode() {
        clearTestMails();
        const api = yield* TestApi;
        const email = "code-expired@example.com";

        yield* requestCode(email);

        const code = codeFromMail(email);

        yield* Effect.gen(function* expireCode() {
          const db = yield* Database;
          const now = yield* DateTime.now;

          yield* db
            .update(verification)
            .set({
              expiresAt: DateTime.toDate(
                DateTime.subtractDuration(now, "1 second")
              ),
            })
            .where(eq(verification.identifier, `sign-in-otp-${email}`));
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnv({ env: { DATABASE_URL: api.databaseUrl } })
          )
        );

        const rejected = yield* signInWithCode(email, code);

        expect(rejected.status).toBe(400);
        expect(rejected.text).toContain("OTP_EXPIRED");
      })
    );

    it.effect("rejects a reused code", () =>
      Effect.gen(function* reusedCode() {
        clearTestMails();
        const email = "code-reused@example.com";

        yield* requestCode(email);

        const code = codeFromMail(email);
        const first = yield* signInWithCode(email, code);

        expect(first.status).toBe(200);

        const reused = yield* signInWithCode(email, code);

        expect(reused.status).toBe(400);
      })
    );

    it.effect("stops the older code when a new code is sent", () =>
      Effect.gen(function* secondSend() {
        clearTestMails();
        const email = "code-second@example.com";

        yield* requestCode(email);

        const firstCode = codeFromMail(email);

        yield* requestCode(email);

        const secondCode = codeFromMail(email);

        expect(testMails).toHaveLength(2);

        let staleStatus = 200;

        if (firstCode !== secondCode) {
          const stale = yield* signInWithCode(email, firstCode);

          staleStatus = stale.status;
        }

        expect(firstCode === secondCode || staleStatus === 400).toBe(true);

        const accepted = yield* signInWithCode(email, secondCode);

        expect(accepted.status).toBe(200);
      })
    );

    it.effect("answers known and unknown addresses the same", () =>
      Effect.gen(function* sameAnswer() {
        clearTestMails();
        const known = "code-known@example.com";
        const unknown = "code-unknown@example.com";
        yield* signUp(known);
        clearTestMails();

        const knownReply = yield* requestCode(known);
        const knownMails = testMails.length;
        clearTestMails();

        const unknownReply = yield* requestCode(unknown);

        expect(unknownReply.status).toBe(knownReply.status);
        expect(unknownReply.status).toBe(200);
        expect(unknownReply.text).toBe(knownReply.text);
        expect(knownMails).toBe(1);
        expect(testMails).toHaveLength(1);
        expect(testMails[0]?.to).toBe(unknown);
      })
    );

    it.effect("keeps other code flows closed and sends no mail for them", () =>
      Effect.gen(function* closedFlows() {
        clearTestMails();
        const email = "code-closed@example.com";
        yield* signUp(email);
        clearTestMails();

        const closed: readonly (readonly [string, Record<string, string>])[] = [
          ["/email-otp/verify-email", { email, otp: "123456" }],
          [
            "/email-otp/check-verification-otp",
            { email, otp: "123456", type: "sign-in" },
          ],
          ["/email-otp/request-password-reset", { email }],
          ["/forget-password/email-otp", { email }],
          [
            "/email-otp/reset-password",
            { email, otp: "123456", password: "new-password-456" },
          ],
          [
            "/email-otp/request-email-change",
            { newEmail: "other@example.com" },
          ],
          [
            "/email-otp/change-email",
            { newEmail: "other@example.com", otp: "123456" },
          ],
        ];

        for (const [path, body] of closed) {
          const reply = yield* postAuth(path, body);

          expect(reply.status, path).toBe(404);
        }

        for (const type of ["email-verification", "forget-password"]) {
          const reply = yield* postAuth("/email-otp/send-verification-otp", {
            email,
            type,
          });

          expect(reply.status).toBe(200);
        }

        const changeReply = yield* postAuth(
          "/email-otp/send-verification-otp",
          { email, type: "change-email" }
        );

        expect(changeReply.status).toBe(400);
        expect(testMails).toEqual([]);
      })
    );

    it.effect("does not store the code where it can be read back", () =>
      Effect.gen(function* unreadableCode() {
        clearTestMails();
        const api = yield* TestApi;
        const email = "code-stored@example.com";

        yield* requestCode(email);

        const code = codeFromMail(email);

        const rows = yield* Effect.gen(function* readRows() {
          const db = yield* Database;

          return yield* db
            .select()
            .from(verification)
            .where(eq(verification.identifier, `sign-in-otp-${email}`));
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnv({ env: { DATABASE_URL: api.databaseUrl } })
          )
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]?.value).not.toContain(code);
        expect(Str.startsWith(code)(rows[0]?.value ?? "")).toBe(false);

        const accepted = yield* signInWithCode(email, code);

        expect(accepted.status).toBe(200);
      })
    );

    it.effect(
      "leaves no attacker password session after concurrent takeovers",
      () =>
        Effect.gen(function* race() {
          clearTestMails();
          const api = yield* TestApi;
          let surviving = 0;
          let passwordOk = 0;
          let serverErrors = 0;

          for (let round = 0; round < 12; round += 1) {
            const email = `race-code-${round}@example.com`;
            const { userId } = yield* signUp(email);
            clearTestMails();

            yield* requestCode(email);

            const code = codeFromMail(email);

            const passwordAttempts = Arr.makeBy(8, () =>
              postAuth("/sign-in/email", {
                email,
                password: "password-123",
              })
            );

            const results = yield* Effect.all(
              [signInWithCode(email, code), ...passwordAttempts],
              { concurrency: "unbounded" }
            );

            const [codeReply] = results;

            expect(codeReply?.status).toBe(200);
            passwordOk += Arr.filter(
              results,
              (reply) => reply.status === 200
            ).length;
            serverErrors += Arr.filter(
              Arr.drop(results, 1),
              (reply) => reply.status >= 500
            ).length;

            const codeBody = yield* Schema.decodeUnknownEffect(
              OtpSignInResponse
            )(
              yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown))(
                codeReply?.text ?? ""
              )
            );

            const rows = yield* sessionsForUser(api.databaseUrl, userId);

            const others = Arr.filter(
              rows,
              (row) => row.token !== codeBody.token
            );

            surviving += others.length;
          }

          expect(passwordOk).toBeGreaterThan(0);
          expect(serverErrors).toBe(0);
          expect(surviving).toBe(0);
        }),
      120_000
    );

    it.effect(
      "answers 401 when a sign-in loses the takeover race in the database",
      () =>
        Effect.gen(function* triggerStatus() {
          clearTestMails();
          const api = yield* TestApi;
          const email = "code-trigger-status@example.com";
          const { userId } = yield* signUp(email);

          const started = yield* Deferred.make<null>();
          const release = yield* Deferred.make<null>();

          const holder = yield* Effect.forkChild(
            deleteCredentialWhileHeld(api.databaseUrl, userId, started, release)
          );

          yield* Deferred.await(started);

          const { lines, result } = yield* withCapturedConsole(
            Effect.gen(function* loseRace() {
              const attempt = yield* Effect.forkChild(
                postAuth("/sign-in/email", { email, password: "password-123" })
              );

              yield* Effect.sleep("750 millis");
              yield* Deferred.succeed(release, null);

              return yield* Fiber.join(attempt);
            })
          );

          yield* Fiber.join(holder);

          expect(Arr.join(lines, "\n")).not.toMatch(/error/iu);
          expect(result.status).toBe(401);
          expect(result.text).toContain('"code":"SESSION_CREDENTIAL_GONE"');

          const rows = yield* sessionsForUser(api.databaseUrl, userId);

          expect(rows).toHaveLength(1);
        })
    );

    it.effect("logs no code or address when mail fails", () =>
      Effect.gen(function* mailLog() {
        clearTestMails();
        const email = "code-maillog@example.com";

        const { lines, result: sent } = yield* withCapturedConsole(
          Effect.gen(function* sendWhileDown() {
            setMailOutage(true);

            const reply = yield* requestCode(email);

            yield* Effect.sleep("300 millis");

            return reply;
          }).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                setMailOutage(false);
              })
            )
          )
        );

        const output = Arr.join(lines, "\n");

        expect(sent.status).toBe(200);
        expect(output).toContain("Mail delivery failed");
        expect(output).toContain("sign-in-code");
        expect(output).toContain("ECONNREFUSED");
        expect(output).not.toContain("smtp down");
        expect(output).not.toContain(email);
        expect(output).not.toMatch(/\d{6} is your App sign-in code/u);
        expect(testMails).toHaveLength(0);
      })
    );

    it.effect("says when the first code sign-in removed the old password", () =>
      Effect.gen(function* passwordRemoved() {
        clearTestMails();
        const taken = "code-removed@example.com";
        yield* signUp(taken);
        clearTestMails();

        yield* requestCode(taken);

        const takeover = yield* signInWithCode(taken, codeFromMail(taken));

        expect(takeover.status).toBe(200);
        expect(takeover.text).toContain('"passwordRemoved":true');

        const kept = "code-kept@example.com";
        yield* signUp(kept);
        clearTestMails();

        yield* requestCode(kept);

        const second = yield* signInWithCode(kept, codeFromMail(kept));

        expect(second.status).toBe(200);
        expect(second.text).toContain('"passwordRemoved":true');

        yield* requestCode(kept);

        const verifiedAgain = yield* signInWithCode(kept, codeFromMail(kept));

        expect(verifiedAgain.status).toBe(200);
        expect(verifiedAgain.text).toContain('"passwordRemoved":false');
      })
    );

    it.effect(
      "caps code sends per mailbox at ten an hour and keeps the current code",
      () =>
        Effect.gen(function* sendCap() {
          clearTestMails();
          const api = yield* TestApi;
          const email = "code-cap@example.com";

          const first = yield* requestCode(email);
          let tenthCode = "";

          for (let send = 0; send < 9; send += 1) {
            const reply = yield* requestCode(
              send % 2 === 0 ? Str.toUpperCase(email) : email
            );

            expect(reply.status).toBe(200);

            tenthCode = codeFromMail(email);
          }

          yield* Effect.sleep("200 millis");

          expect(testMails).toHaveLength(10);

          const overCap = yield* requestCode(email);

          expect(overCap.status).toBe(first.status);
          expect(overCap.text).toBe(first.text);

          yield* Effect.sleep("200 millis");

          expect(testMails).toHaveLength(10);

          const accepted = yield* signInWithCode(email, tenthCode);

          expect(accepted.status).toBe(200);

          yield* expireSendLimits(api.databaseUrl);
          yield* requestCode(email);
          yield* Effect.sleep("200 millis");

          expect(testMails).toHaveLength(11);
        })
    );

    it.effect("does not let spaced addresses use up the real mailbox cap", () =>
      Effect.gen(function* spacedCap() {
        clearTestMails();
        const email = "code-spaced@example.com";

        const spaced = yield* requestCode(` ${email}`);

        expect(spaced.status).toBe(400);
        expect(testMails).toHaveLength(0);

        for (let send = 0; send < 9; send += 1) {
          const reply = yield* requestCode(email);

          expect(reply.status).toBe(200);
        }

        yield* Effect.sleep("200 millis");

        expect(testMails).toHaveLength(9);

        const tenth = yield* requestCode(email);

        expect(tenth.status).toBe(200);

        yield* Effect.sleep("200 millis");

        expect(testMails).toHaveLength(10);

        const accepted = yield* signInWithCode(email, codeFromMail(email));

        expect(accepted.status).toBe(200);
      })
    );

    it.effect("counts look-alike letters against the real mailbox cap", () =>
      Effect.gen(function* lookAlikeCap() {
        clearTestMails();
        const email = "code-lookalike@example.com";
        const lookAlike = "code-loo\u212Aali\u212Ae@example.com";

        for (let send = 0; send < 10; send += 1) {
          const reply = yield* requestCode(email);

          expect(reply.status).toBe(200);
        }

        const extra = yield* requestCode(lookAlike);

        expect(extra.status).toBe(200);

        yield* Effect.sleep("200 millis");

        expect(testMails).toHaveLength(10);
      })
    );

    it.effect(
      "releases the send lock at once when the counter fails",
      () =>
        Effect.gen(function* counterLockRelease() {
          clearTestMails();
          const api = yield* TestApi;
          const email = "code-lock-counter@example.com";

          yield* renameTable(
            api.databaseUrl,
            "sign_in_code_sends",
            "sign_in_code_sends_hold"
          );

          const failed = yield* requestCode(email);

          yield* renameTable(
            api.databaseUrl,
            "sign_in_code_sends_hold",
            "sign_in_code_sends"
          );

          expect(failed.status).toBeGreaterThanOrEqual(500);

          const recovered = yield* requestCode(email);

          expect(recovered.status).toBe(200);

          yield* Effect.sleep("200 millis");

          expect(testMails).toHaveLength(1);
        }),
      2500
    );

    it.effect("releases the send lock soon when the endpoint fails", () =>
      Effect.gen(function* endpointLockRelease() {
        clearTestMails();
        const api = yield* TestApi;
        const email = "code-lock-endpoint@example.com";

        yield* renameTable(
          api.databaseUrl,
          "verification",
          "verification_hold"
        );

        const failed = yield* requestCode(email);

        yield* renameTable(
          api.databaseUrl,
          "verification_hold",
          "verification"
        );

        expect(failed.status).toBeGreaterThanOrEqual(500);

        const recovered = yield* requestCode(email);

        expect(recovered.status).toBe(200);

        yield* Effect.sleep("200 millis");

        expect(testMails).toHaveLength(1);
      })
    );

    it.effect("answers over-cap sends exactly like normal sends", () =>
      Effect.gen(function* overCapAnswer() {
        clearTestMails();
        const email = "code-overcap-answer@example.com";

        const first = yield* requestCode(email);

        expect(first.status).toBe(200);

        for (let send = 0; send < 9; send += 1) {
          yield* requestCode(email);
        }

        const overCap = yield* requestCode(email);

        expect(overCap.status).toBe(first.status);
        expect(overCap.text).toBe(first.text);
        expect(overCap.contentType).toBe(first.contentType);
      })
    );

    it.effect("caps concurrent code sends per mailbox", () =>
      Effect.gen(function* concurrentCap() {
        clearTestMails();
        const email = "code-cap-race@example.com";

        const replies = yield* Effect.all(
          Arr.makeBy(20, () => requestCode(email)),
          { concurrency: "unbounded" }
        );

        yield* Effect.sleep("300 millis");

        expect(Arr.every(replies, (reply) => reply.status === 200)).toBe(true);
        expect(testMails).toHaveLength(10);
      })
    );

    it.effect(
      "leaves no old-password session after a concurrent reset for verified users",
      () =>
        Effect.gen(function* verifiedResetRace() {
          const api = yield* TestApi;
          let surviving = 0;
          let okAttempts = 0;

          for (let round = 0; round < 15; round += 1) {
            const result = yield* resetRaceRound(api.databaseUrl, true, round);

            surviving += result.surviving;
            okAttempts += result.okAttempts;
          }

          expect(okAttempts).toBeGreaterThan(0);
          expect(surviving).toBe(0);
        }),
      120_000
    );

    it.effect(
      "leaves no old-password session after a concurrent reset for unverified users",
      () =>
        Effect.gen(function* unverifiedResetRace() {
          const api = yield* TestApi;
          let surviving = 0;
          let okAttempts = 0;

          for (let round = 0; round < 15; round += 1) {
            const result = yield* resetRaceRound(api.databaseUrl, false, round);

            surviving += result.surviving;
            okAttempts += result.okAttempts;
          }

          expect(okAttempts).toBeGreaterThan(0);
          expect(surviving).toBe(0);
        }),
      120_000
    );
  }
);
