import { expect, layer } from "@effect/vitest";
import { Effect } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

import {
  TestApiLiveRateLimited,
  baseUrl,
  signUp,
} from "../support/test-api.ts";

const post = Effect.fn("post")(function* post(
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

  return {
    body: yield* response.json,
    headers: { ...response.headers },
    status: response.status,
  };
});

const badPassword = { email: "reply@example.com", password: "password-999" };

const secondsUpToTen: unknown = expect.stringMatching(/^(?:[1-9]|10)$/u);

layer(TestApiLiveRateLimited, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("sign-in error replies are Better Auth's own", (it) => {
  it.effect("answers a wrong password, a rate limit and a bad code", () =>
    Effect.gen(function* errorReplies() {
      yield* signUp("reply@example.com");

      expect(
        yield* post("/sign-in/email", badPassword, "198.51.100.21")
      ).toStrictEqual({
        body: {
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: "Invalid email or password",
        },
        headers: { "content-type": "application/json" },
        status: 401,
      });

      for (let attempt = 0; attempt < 3; attempt += 1) {
        yield* post("/sign-in/email", badPassword, "198.51.100.22");
      }

      expect(
        yield* post("/sign-in/email", badPassword, "198.51.100.22")
      ).toStrictEqual({
        body: { message: "Too many requests. Please try again later." },
        headers: {
          "content-type": "application/json",
          "x-retry-after": secondsUpToTen,
        },
        status: 429,
      });

      expect(
        yield* post(
          "/sign-in/email-otp",
          { email: "reply@example.com", otp: "000000" },
          "198.51.100.23"
        )
      ).toStrictEqual({
        body: { code: "INVALID_OTP", message: "Invalid OTP" },
        headers: { "content-type": "application/json" },
        status: 400,
      });
    })
  );
});
