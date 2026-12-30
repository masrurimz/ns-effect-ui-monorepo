import { expect, layer } from "@effect/vitest";
import { Effect } from "effect";
import * as Arr from "effect/Array";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import {
  TestApiLiveRateLimited,
  baseUrl,
  clearTestMails,
  testMails,
} from "../support/test-api.ts";

const postWithIp = Effect.fn("postWithIp")(function* postWithIp(
  path: string,
  body: Readonly<Record<string, string>>,
  ip: string
) {
  const response = yield* HttpClient.execute(
    HttpClientRequest.post(`${baseUrl}/api/auth${path}`).pipe(
      HttpClientRequest.bodyJsonUnsafe(body),
      HttpClientRequest.setHeader("x-forwarded-for", ip)
    )
  );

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

  const match = /(?<code>\d{6}) is your /u.exec(mail?.subject ?? "");

  return match?.groups?.code ?? "";
};

const requestCode = (email: string, ip: string) =>
  postWithIp(
    "/email-otp/send-verification-otp",
    { email, type: "sign-in" },
    ip
  );

const signInWithCode = (email: string, code: string, ip: string) =>
  postWithIp("/sign-in/email-otp", { email, otp: code }, ip);

const wrongCode = (code: string): string =>
  `${Str.startsWith("0")(code) ? "1" : "0"}${Str.slice(code, 1)}`;

layer(TestApiLiveRateLimited, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("email code verification limit", (it) => {
  it.effect(
    "lets the correct code through after three typos and a re-send",
    () =>
      Effect.gen(function* typos() {
        clearTestMails();
        const email = "verify-typos@example.com";
        const ip = "198.51.100.11";

        yield* requestCode(email, ip);

        const firstCode = codeFromMail(email);
        const wrong = wrongCode(firstCode);

        for (let attempt = 0; attempt < 3; attempt += 1) {
          const rejected = yield* signInWithCode(email, wrong, ip);

          expect(rejected.status, `wrong try ${attempt + 1}`).toBe(400);
        }

        yield* requestCode(email, ip);

        const accepted = yield* signInWithCode(email, codeFromMail(email), ip);

        expect(accepted.status).toBe(200);
      })
  );

  it.effect("stops code checks at ten a minute from one address", () =>
    Effect.gen(function* verifyCap() {
      clearTestMails();
      const email = "verify-cap@example.com";
      const ip = "198.51.100.12";

      yield* requestCode(email, ip);

      const code = codeFromMail(email);

      for (let attempt = 0; attempt < 10; attempt += 1) {
        const reply = yield* signInWithCode(email, wrongCode(code), ip);

        expect(reply.status, `try ${attempt + 1}`).not.toBe(429);
      }

      const blocked = yield* signInWithCode(email, code, ip);

      expect(blocked.status).toBe(429);
    })
  );
});
