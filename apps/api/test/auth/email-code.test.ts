import { expect, layer } from "@effect/vitest";
import { Database, verification } from "@ns-effect-ui/db";
import { eq } from "drizzle-orm";
import { ConfigProvider, DateTime, Effect, Schema } from "effect";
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

  return { status: response.status, text: yield* response.text };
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

          const session = yield* getAuth("/get-session", body.token);

          expect(session.text).toContain(email);

          const members = yield* membersForUser(api.databaseUrl, body.user.id);

          expect(members).toHaveLength(1);

          const named = yield* postAuth(
            "/update-user",
            { name: "Code Person" },
            body.token
          );

          expect(named.status).toBe(200);

          const afterName = yield* getAuth("/get-session", body.token);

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
  }
);
