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

const TokenResponse = Schema.Struct({ token: Schema.String });

const tokenFrom = (text: string) =>
  Schema.decodeEffect(Schema.fromJsonString(TokenResponse))(text);

const signInByPassword = Effect.fn("signInByPassword")(
  function* signInByPassword(email: string, password: string) {
    const reply = yield* postAuth("/sign-in/email", { email, password });

    expect(reply.status).toBe(200);

    const { token } = yield* tokenFrom(reply.text);

    return token;
  }
);

const storedToken = (signed: string) =>
  Arr.headNonEmpty(Str.split(signed, "."));

const ListedSession = Schema.Struct({
  createdAt: Schema.String,
  expiresAt: Schema.String,
  id: Schema.String,
  ipAddress: Schema.NullOr(Schema.String),
  isCurrent: Schema.Boolean,
  updatedAt: Schema.String,
  userAgent: Schema.NullOr(Schema.String),
});

const listSessions = Effect.fn("listSessions")(function* listSessions(
  token: string
) {
  const reply = yield* getAuth("/security/sessions", token);

  expect(reply.status).toBe(200);

  return {
    rows: yield* Schema.decodeEffect(
      Schema.fromJsonString(Schema.Array(ListedSession))
    )(reply.text),
    text: reply.text,
  };
});

const revokeById = Effect.fn("revokeById")(function* revokeById(
  sessionId: string,
  token: string
) {
  return yield* postAuth("/security/sessions/revoke", { sessionId }, token);
});

layer(TestApiLive, { excludeTestServices: true, timeout: "120 seconds" })(
  "session tokens stay server-side",
  (it) => {
    it.effect("lists session ids without any raw token", () =>
      Effect.gen(function* noTokens() {
        clearTestMails();
        const { token: first } = yield* signUp("tokens-first@example.com");

        const second = yield* signInByPassword(
          "tokens-first@example.com",
          "password-123"
        );

        const { rows, text } = yield* listSessions(first);

        expect(rows).toHaveLength(2);
        expect(text).not.toContain(storedToken(first));
        expect(text).not.toContain(storedToken(second));
        expect(text).not.toContain("token");
        expect(Arr.filter(rows, (row) => row.isCurrent)).toHaveLength(1);
        expect(Arr.some(rows, (row) => row.id === storedToken(second))).toBe(
          false
        );
      })
    );

    it.effect("revoking by id ends that session only", () =>
      Effect.gen(function* revokeByIdEnds() {
        clearTestMails();
        const { token: first } = yield* signUp("tokens-revoke@example.com");

        const second = yield* signInByPassword(
          "tokens-revoke@example.com",
          "password-123"
        );

        const { rows } = yield* listSessions(first);

        const target = Option.getOrUndefined(
          Arr.findFirst(rows, (row) => !row.isCurrent)
        );

        expect(target).toBeDefined();

        const reply = yield* revokeById(target?.id ?? "", first);

        expect(reply.status).toBe(200);

        const ended = yield* getAuth("/get-session", second);

        expect(ended.text).not.toContain("tokens-revoke@example.com");

        const alive = yield* getAuth("/get-session", first);

        expect(alive.text).toContain("tokens-revoke@example.com");
      })
    );

    it.effect("revoking another person's session changes nothing", () =>
      Effect.gen(function* foreignRevoke() {
        clearTestMails();
        const { token: victim } = yield* signUp("tokens-victim@example.com");

        const { token: attacker } = yield* signUp(
          "tokens-attacker@example.com"
        );

        const { rows } = yield* listSessions(victim);

        const victimSession = Option.getOrUndefined(
          Arr.findFirst(rows, (row) => row.isCurrent)
        );

        expect(victimSession).toBeDefined();

        const foreign = yield* revokeById(victimSession?.id ?? "", attacker);
        const unknown = yield* revokeById("no-such-session-id", attacker);

        expect(foreign.status).toBe(unknown.status);
        expect(foreign.text).toBe(unknown.text);

        const stillThere = yield* getAuth("/get-session", victim);

        expect(stillThere.text).toContain("tokens-victim@example.com");
      })
    );

    it.effect("stock token endpoints are closed", () =>
      Effect.gen(function* stockClosed() {
        clearTestMails();
        const { token } = yield* signUp("tokens-stock@example.com");

        const listed = yield* getAuth("/list-sessions", token);

        const revoked = yield* postAuth(
          "/revoke-session",
          { token: storedToken(token) },
          token
        );

        expect(listed.status).toBe(404);
        expect(revoked.status).toBe(404);

        const alive = yield* getAuth("/get-session", token);

        expect(alive.text).toContain("tokens-stock@example.com");
      })
    );

    it.effect("a raw stored token is not accepted as a bearer token", () =>
      Effect.gen(function* rawBearer() {
        clearTestMails();
        const { token } = yield* signUp("tokens-raw@example.com");

        const raw = yield* getAuth("/get-session", storedToken(token));

        expect(raw.text).not.toContain("tokens-raw@example.com");

        const signed = yield* getAuth("/get-session", token);

        expect(signed.text).toContain("tokens-raw@example.com");
      })
    );
  }
);
