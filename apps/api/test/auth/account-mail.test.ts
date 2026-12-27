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
  TestApiLiveFailingMail,
  baseUrl,
  clearTestMails,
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

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "account mail",
  (it) => {
    it.effect(
      "sends a verification mail on sign-up and verifies on click",
      () =>
        Effect.gen(function* verifyFlow() {
          clearTestMails();
          const { token } = yield* signUp("verify-me@example.com");

          const mail = Option.getOrUndefined(
            Arr.findFirst(testMails, (candidate) =>
              Str.includes(candidate.text, "/verify-email")
            )
          );

          expect(mail?.to).toBe("verify-me@example.com");

          const before = yield* getAuth("/get-session", token);

          expect(before.text).toContain('"emailVerified":false');

          const signIn = yield* postAuth("/sign-in/email", {
            email: "verify-me@example.com",
            password: "password-123",
          });

          expect(signIn.status).toBe(200);

          const verifyToken = tokenFromMail("/verify-email");

          const verified = yield* getAuth(
            `/verify-email?token=${encodeURIComponent(verifyToken)}`
          );

          expect(verified.status).toBe(200);

          const after = yield* getAuth("/get-session", token);

          expect(after.text).toContain('"emailVerified":true');
        })
    );

    it.effect(
      "resets the password, revokes other sessions, and burns the token",
      () =>
        Effect.gen(function* resetFlow() {
          clearTestMails();
          const { token: firstToken } = yield* signUp("reset-me@example.com");

          const secondSignIn = yield* postAuth("/sign-in/email", {
            email: "reset-me@example.com",
            password: "password-123",
          });

          expect(secondSignIn.status).toBe(200);

          const requested = yield* postAuth("/request-password-reset", {
            email: "reset-me@example.com",
            redirectTo: `${baseUrl}/reset-password`,
          });

          expect(requested.status).toBe(200);

          const mail = Option.getOrUndefined(
            Arr.findFirst(testMails, (candidate) =>
              Str.includes(candidate.text, "/reset-password?")
            )
          );

          expect(mail?.to).toBe("reset-me@example.com");

          const resetToken = tokenFromMail("/reset-password?");

          const reset = yield* postAuth("/reset-password", {
            newPassword: "new-password-456",
            token: resetToken,
          });

          expect(reset.status).toBe(200);

          const oldPassword = yield* postAuth("/sign-in/email", {
            email: "reset-me@example.com",
            password: "password-123",
          });

          expect(oldPassword.status).toBe(401);

          const newPassword = yield* postAuth("/sign-in/email", {
            email: "reset-me@example.com",
            password: "new-password-456",
          });

          expect(newPassword.status).toBe(200);

          const otherSession = yield* getAuth("/get-session", firstToken);

          expect(otherSession.text).not.toContain("reset-me@example.com");

          const reused = yield* postAuth("/reset-password", {
            newPassword: "another-password-789",
            token: resetToken,
          });

          expect(reused.status).toBe(400);
        })
    );

    it.effect("answers unknown reset emails the same and sends nothing", () =>
      Effect.gen(function* unknownFlow() {
        clearTestMails();
        yield* signUp("known@example.com");
        clearTestMails();

        const known = yield* postAuth("/request-password-reset", {
          email: "known@example.com",
        });

        const knownMails = testMails.length;
        clearTestMails();

        const unknown = yield* postAuth("/request-password-reset", {
          email: "nobody@example.com",
        });

        expect(unknown.status).toBe(known.status);

        const unknownBody = yield* Schema.decodeEffect(
          Schema.fromJsonString(Schema.Unknown)
        )(unknown.text);

        const knownBody = yield* Schema.decodeEffect(
          Schema.fromJsonString(Schema.Unknown)
        )(known.text);

        expect(unknownBody).toEqual(knownBody);
        expect(knownMails).toBe(1);
        expect(testMails).toEqual([]);
      })
    );

    it.effect("refuses an expired reset token", () =>
      Effect.gen(function* expiredFlow() {
        clearTestMails();
        yield* signUp("expired@example.com");
        clearTestMails();

        yield* postAuth("/request-password-reset", {
          email: "expired@example.com",
        });

        const resetToken = tokenFromMail("/reset-password?");
        const api = yield* TestApi;

        const provider = ConfigProvider.fromEnv({
          env: { DATABASE_URL: api.databaseUrl },
        });

        yield* Effect.gen(function* expireToken() {
          const db = yield* Database;
          const now = yield* DateTime.now;

          yield* db
            .update(verification)
            .set({
              expiresAt: DateTime.toDate(
                DateTime.subtractDuration(now, "2 seconds")
              ),
            })
            .where(eq(verification.identifier, `reset-password:${resetToken}`));
        }).pipe(
          Effect.provide(Database.layer),
          Effect.provideService(ConfigProvider.ConfigProvider, provider)
        );

        const reset = yield* postAuth("/reset-password", {
          newPassword: "new-password-456",
          token: resetToken,
        });

        expect(reset.status).toBe(400);
      })
    );
  }
);

layer(TestApiLiveFailingMail, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("account mail failure", (it) => {
  it.effect("still answers reset requests the same when mail fails", () =>
    Effect.gen(function* failingMailFlow() {
      yield* signUp("mailfail@example.com");

      const known = yield* postAuth("/request-password-reset", {
        email: "mailfail@example.com",
      });

      const unknown = yield* postAuth("/request-password-reset", {
        email: "ghost@example.com",
      });

      expect(known.status).toBe(200);
      expect(unknown.status).toBe(200);

      const unknownBody = yield* Schema.decodeEffect(
        Schema.fromJsonString(Schema.Unknown)
      )(unknown.text);

      const knownBody = yield* Schema.decodeEffect(
        Schema.fromJsonString(Schema.Unknown)
      )(known.text);

      expect(unknownBody).toEqual(knownBody);
    })
  );
});
