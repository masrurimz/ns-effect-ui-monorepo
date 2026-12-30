import { expect, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import {
  TestApiLive,
  baseUrl,
  clearTestMails,
  signUp,
  testMails,
} from "../support/test-api.ts";

const postAuth = Effect.fn("postAuth")(function* postAuth(
  path: string,
  body: Readonly<Record<string, boolean | string>>,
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
    headers: response.headers,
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

  return {
    headers: response.headers,
    status: response.status,
    text: yield* response.text,
  };
});

const signInByPassword = Effect.fn("signInByPassword")(
  function* signInByPassword(email: string, password: string) {
    const reply = yield* postAuth("/sign-in/email", { email, password });

    expect(reply.status).toBe(200);

    const token = reply.headers["set-auth-token"];

    expect(token, "no set-auth-token header").toBeTruthy();

    return token ?? "";
  }
);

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

const SessionRow = Schema.Struct({
  createdAt: Schema.String,
  expiresAt: Schema.String,
  id: Schema.String,
  ipAddress: Schema.NullOr(Schema.String),
  isCurrent: Schema.Boolean,
  updatedAt: Schema.String,
  userAgent: Schema.NullOr(Schema.String),
});

const listedSessions = Effect.fn("listedSessions")(function* listedSessions(
  token: string
) {
  const reply = yield* getAuth("/security/sessions", token);

  expect(reply.status).toBe(200);

  return yield* Schema.decodeEffect(
    Schema.fromJsonString(Schema.Array(SessionRow))
  )(reply.text);
});

const revokeSession = Effect.fn("revokeSession")(function* revokeSession(
  sessionId: string,
  token: string
) {
  return yield* postAuth("/security/sessions/revoke", { sessionId }, token);
});

const AccountRow = Schema.Struct({
  providerId: Schema.String,
});

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "security sessions",
  (it) => {
    it.effect("lists only the caller's sessions", () =>
      Effect.gen(function* ownOnly() {
        clearTestMails();
        const { token: first } = yield* signUp("sessions-first@example.com");
        const { token: second } = yield* signUp("sessions-second@example.com");

        const firstSessions = yield* listedSessions(first);
        const secondSessions = yield* listedSessions(second);

        expect(firstSessions).toHaveLength(1);
        expect(secondSessions).toHaveLength(1);
        expect(firstSessions[0]?.isCurrent).toBe(true);
        expect(secondSessions[0]?.isCurrent).toBe(true);
        expect(firstSessions[0]?.id).not.toBe(secondSessions[0]?.id);
      })
    );

    it.effect("refuses to revoke another person's session", () =>
      Effect.gen(function* foreignRevoke() {
        clearTestMails();
        const { token: victim } = yield* signUp("sessions-victim@example.com");

        const { token: attacker } = yield* signUp(
          "sessions-attacker@example.com"
        );

        const victimSessions = yield* listedSessions(victim);
        const victimId = victimSessions[0]?.id ?? "";

        expect(victimId).not.toBe("");

        const attempt = yield* revokeSession(victimId, attacker);

        expect(attempt.status).toBe(200);

        const after = yield* getAuth("/get-session", victim);

        expect(after.text).toContain("sessions-victim@example.com");
      })
    );

    it.effect("refuses a revoked session on the next request", () =>
      Effect.gen(function* revoked() {
        clearTestMails();
        const { token: first } = yield* signUp("sessions-revoked@example.com");

        const other = yield* signInByPassword(
          "sessions-revoked@example.com",
          "password-123"
        );

        const sessions = yield* listedSessions(first);

        const otherRow = Option.getOrUndefined(
          Arr.findFirst(sessions, (row) => !row.isCurrent)
        );

        expect(otherRow).toBeDefined();

        const revokedReply = yield* revokeSession(otherRow?.id ?? "", first);

        expect(revokedReply.status).toBe(200);

        const refused = yield* getAuth("/get-session", other);

        expect(refused.text).not.toContain("sessions-revoked@example.com");
        const refusedList = yield* getAuth("/security/sessions", other);

        expect(refusedList.status).toBe(401);
        expect(refusedList.text).not.toContain("sessions-revoked@example.com");
      })
    );

    it.effect(
      "change-password needs the current password and ends other sessions",
      () =>
        Effect.gen(function* change() {
          clearTestMails();
          const { token: first } = yield* signUp("sessions-change@example.com");

          const other = yield* signInByPassword(
            "sessions-change@example.com",
            "password-123"
          );

          const wrong = yield* postAuth(
            "/change-password",
            {
              currentPassword: "wrong-password",
              newPassword: "brand-new-password",
              revokeOtherSessions: true,
            },
            first
          );

          expect(wrong.status).toBe(400);
          expect(wrong.text).toContain("INVALID_PASSWORD");

          const stillThere = yield* getAuth("/get-session", other);

          expect(stillThere.text).toContain("sessions-change@example.com");

          const changed = yield* postAuth(
            "/change-password",
            {
              currentPassword: "password-123",
              newPassword: "brand-new-password",
              revokeOtherSessions: true,
            },
            first
          );

          expect(changed.status).toBe(200);

          const ended = yield* getAuth("/get-session", other);

          expect(ended.text).not.toContain("sessions-change@example.com");

          const oldPassword = yield* postAuth("/sign-in/email", {
            email: "sessions-change@example.com",
            password: "password-123",
          });

          expect(oldPassword.status).toBe(401);

          const newPassword = yield* postAuth("/sign-in/email", {
            email: "sessions-change@example.com",
            password: "brand-new-password",
          });

          expect(newPassword.status).toBe(200);
        })
    );

    it.effect("a code-only account has no password row to change", () =>
      Effect.gen(function* codeOnly() {
        clearTestMails();
        const email = "sessions-code-only@example.com";

        yield* postAuth("/email-otp/send-verification-otp", {
          email,
          type: "sign-in",
        });

        const code = codeFromMail(email);

        const signedIn = yield* postAuth("/sign-in/email-otp", {
          email,
          otp: code,
        });

        expect(signedIn.status).toBe(200);

        const token = signedIn.headers["set-auth-token"];

        expect(token, "no set-auth-token header").toBeTruthy();

        const accountsReply = yield* getAuth("/list-accounts", token ?? "");

        expect(accountsReply.status).toBe(200);

        const accounts = yield* Schema.decodeEffect(
          Schema.fromJsonString(Schema.Array(AccountRow))
        )(accountsReply.text);

        expect(
          Arr.some(accounts, (account) => account.providerId === "credential")
        ).toBe(false);

        const attempt = yield* postAuth(
          "/change-password",
          {
            currentPassword: "password-123",
            newPassword: "brand-new-password",
          },
          token ?? ""
        );

        expect(attempt.status).toBe(400);
      })
    );
  }
);
