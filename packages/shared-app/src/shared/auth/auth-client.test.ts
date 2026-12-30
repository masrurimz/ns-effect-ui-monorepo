import { expect, it } from "@effect/vitest";
import { Cause, Effect, Exit, Layer, Option, Schema } from "effect";
import * as Arr from "effect/Array";
import { FetchHttpClient } from "effect/http";
import * as Redacted from "effect/Redacted";
import * as Str from "effect/String";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { AuthClient } from "./auth-client.ts";
import {
  ExpiredCodeReasonSchema,
  InvalidCodeReasonSchema,
  RateLimitedReasonSchema,
  TooManyAttemptsReasonSchema,
} from "./auth-failure.ts";
import { TokenStore } from "./token-store.ts";

it.effect("sends the trimmed name on sign-up and no name on sign-in", () => {
  const bodies: string[] = [];

  const layer = AuthClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerTest()),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(
      Layer.succeed(FetchHttpClient.Fetch, (request, init) =>
        new Request(request, init).text().then((text) => {
          bodies.push(text);

          return Response.json(
            {
              token: "test-token",
              user: {
                email: "dewi@example.com",
                id: "user-1",
                name: "Dewi Lestari",
              },
            },
            { status: 200 }
          );
        })
      )
    ),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

  return Effect.gen(function* test() {
    const authClient = yield* AuthClient;

    yield* authClient.signUp({
      email: "dewi@example.com",
      name: "  Dewi Lestari  ",
      password: Redacted.make("password-123"),
    });
    yield* authClient.signIn({
      email: "dewi@example.com",
      password: Redacted.make("password-123"),
    });

    expect(bodies).toHaveLength(2);

    const firstBody: unknown = yield* Schema.decodeEffect(
      Schema.fromJsonString(Schema.Unknown)
    )(bodies[0] ?? "");

    const secondBody: unknown = yield* Schema.decodeEffect(
      Schema.fromJsonString(Schema.Unknown)
    )(bodies[1] ?? "");

    expect(firstBody).toMatchObject({
      email: "dewi@example.com",
      name: "Dewi Lestari",
      password: "password-123",
    });
    expect(secondBody).not.toHaveProperty("name");
  }).pipe(Effect.provide(layer));
});

interface RecordedRequest {
  readonly authorization: string | null;
  readonly body: string;
  readonly path: string;
}

const layerWithFetch = (
  handler: (request: RecordedRequest) => Promise<Response>,
  recorded: RecordedRequest[]
) =>
  AuthClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerTest()),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(
      Layer.succeed(FetchHttpClient.Fetch, (request, init) => {
        const incoming = new Request(request, init);

        return incoming.text().then((body) => {
          const entry: RecordedRequest = {
            authorization: incoming.headers.get("authorization"),
            body,
            path: new URL(incoming.url).pathname,
          };

          recorded.push(entry);

          return handler(entry);
        });
      })
    ),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );

it.effect(
  "requests a code, stores the token on code sign-in, and reports a missing name",
  () =>
    Effect.gen(function* test() {
      const recorded: RecordedRequest[] = [];

      const layer = layerWithFetch((request) => {
        if (Str.endsWith("/email-otp/send-verification-otp")(request.path)) {
          return Promise.resolve(
            Response.json({ success: true }, { status: 200 })
          );
        }

        return Promise.resolve(
          Response.json(
            {
              token: "code-token",
              user: Str.includes('"otp":"654321"')(request.body)
                ? {
                    email: "dewi@example.com",
                    id: "user-1",
                    name: "Dewi Lestari",
                  }
                : {
                    email: "dewi@example.com",
                    id: "user-1",
                    name: "",
                  },
            },
            { status: 200 }
          )
        );
      }, recorded);

      yield* Effect.gen(function* run() {
        const authClient = yield* AuthClient;
        const tokenStore = yield* TokenStore;

        yield* authClient.requestCode({ email: "dewi@example.com" });

        const withoutName = yield* authClient.signInWithCode({
          code: "123456",
          email: "dewi@example.com",
        });

        expect(withoutName).toEqual({
          needsName: true,
          passwordRemoved: false,
        });
        expect(Redacted.value(Option.getOrThrow(yield* tokenStore.get))).toBe(
          "code-token"
        );

        const withName = yield* authClient.signInWithCode({
          code: "654321",
          email: "dewi@example.com",
        });

        expect(withName).toEqual({ needsName: false, passwordRemoved: false });
      }).pipe(Effect.provide(layer));

      expect(Arr.map(recorded, (entry) => entry.path)).toEqual([
        "/api/auth/email-otp/send-verification-otp",
        "/api/auth/sign-in/email-otp",
        "/api/auth/sign-in/email-otp",
      ]);
      expect(recorded[0]?.body).toBe(
        '{"email":"dewi@example.com","type":"sign-in"}'
      );
      expect(recorded[1]?.body).toBe(
        '{"email":"dewi@example.com","otp":"123456"}'
      );
    })
);

it.effect("maps code failures to typed reasons with plain messages", () =>
  Effect.gen(function* test() {
    const layer = layerWithFetch((request) => {
      if (Str.endsWith("/email-otp/send-verification-otp")(request.path)) {
        if (Str.includes("network@example.com")(request.body)) {
          return Promise.reject(new Error("connection refused"));
        }

        return Promise.resolve(
          Response.json(
            { code: "RATE_LIMITED", message: "Too many requests" },
            { status: 429 }
          )
        );
      }

      if (Str.includes('"otp":"222222"')(request.body)) {
        return Promise.resolve(
          Response.json(
            { code: "OTP_EXPIRED", message: "OTP expired" },
            { status: 400 }
          )
        );
      }

      if (Str.includes('"otp":"333333"')(request.body)) {
        return Promise.resolve(
          Response.json(
            { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts" },
            { status: 403 }
          )
        );
      }

      return Promise.resolve(
        Response.json(
          { code: "INVALID_OTP", message: "Invalid OTP" },
          { status: 400 }
        )
      );
    }, []);

    yield* Effect.gen(function* run() {
      const authClient = yield* AuthClient;

      const wrong = yield* authClient
        .signInWithCode({ code: "111111", email: "dewi@example.com" })
        .pipe(Effect.catch((error) => Effect.succeed(error.reason)));

      expect(wrong).toEqual(
        InvalidCodeReasonSchema.make({
          message: "That code is not right. Check the code and try again.",
        })
      );

      const expired = yield* authClient
        .signInWithCode({ code: "222222", email: "dewi@example.com" })
        .pipe(Effect.catch((error) => Effect.succeed(error.reason)));

      expect(expired).toEqual(
        ExpiredCodeReasonSchema.make({
          message: "That code has expired. Ask for a new code.",
        })
      );

      const attempts = yield* authClient
        .signInWithCode({ code: "333333", email: "dewi@example.com" })
        .pipe(Effect.catch((error) => Effect.succeed(error.reason)));

      expect(attempts).toEqual(
        TooManyAttemptsReasonSchema.make({
          message: "Too many wrong tries. Ask for a new code.",
        })
      );

      const sends = yield* authClient
        .requestCode({ email: "dewi@example.com" })
        .pipe(Effect.catch((error) => Effect.succeed(error.reason)));

      expect(sends).toEqual(
        RateLimitedReasonSchema.make({
          message: "Too many codes requested. Wait a minute and try again.",
        })
      );

      const networkExit = yield* Effect.exit(
        authClient.requestCode({ email: "network@example.com" })
      );

      const networkFailure = Exit.isFailure(networkExit)
        ? Option.getOrThrow(Cause.findErrorOption(networkExit.cause))
        : null;

      expect(networkFailure?.reason._tag).toBe("Network");
    }).pipe(Effect.provide(layer));
  })
);

it.effect("sets the name with the stored bearer token", () =>
  Effect.gen(function* test() {
    const recorded: RecordedRequest[] = [];

    const layer = layerWithFetch(
      () => Promise.resolve(new Response("", { status: 200 })),
      recorded
    );

    yield* Effect.gen(function* run() {
      const authClient = yield* AuthClient;
      const tokenStore = yield* TokenStore;

      yield* tokenStore.set(Option.some(Redacted.make("code-token")));
      yield* authClient.setName({ name: "  Dewi Lestari  " });
    }).pipe(Effect.provide(layer));

    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.path).toBe("/api/auth/update-user");
    expect(recorded[0]?.authorization).toBe("Bearer code-token");
    expect(recorded[0]?.body).toBe('{"name":"Dewi Lestari"}');
  })
);

it.effect("maps server failures to the network reason", () =>
  Effect.gen(function* test() {
    const layer = layerWithFetch((request) => {
      if (Str.includes("server500@example.com")(request.body)) {
        return Promise.resolve(new Response("", { status: 500 }));
      }

      if (Str.includes('"otp":"111111"')(request.body)) {
        return Promise.resolve(new Response("", { status: 500 }));
      }

      if (Str.includes('"otp":"222222"')(request.body)) {
        return Promise.resolve(
          Response.json({ message: "Invalid origin" }, { status: 403 })
        );
      }

      if (Str.includes('"otp":"333333"')(request.body)) {
        return Promise.resolve(
          Response.json(
            { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts" },
            { status: 403 }
          )
        );
      }

      return Promise.resolve(
        Response.json(
          { code: "INVALID_OTP", message: "Invalid OTP" },
          { status: 500 }
        )
      );
    }, []);

    yield* Effect.gen(function* run() {
      const authClient = yield* AuthClient;

      const reasonOf = Effect.fn("reasonOf")(function* reasonOf(code: string) {
        const exit = yield* Effect.exit(
          authClient.signInWithCode({ code, email: "dewi@example.com" })
        );

        return Exit.isFailure(exit)
          ? Option.getOrThrow(Cause.findErrorOption(exit.cause)).reason
          : null;
      });

      const serverDown = yield* reasonOf("111111");
      const originBlocked = yield* reasonOf("222222");
      const serverWithCode = yield* reasonOf("444444");
      const locked = yield* reasonOf("333333");

      expect(serverDown?._tag).toBe("Network");
      expect(originBlocked?._tag).toBe("Network");
      expect(serverWithCode?._tag).toBe("Network");
      expect(locked).toEqual(
        TooManyAttemptsReasonSchema.make({
          message: "Too many wrong tries. Ask for a new code.",
        })
      );

      const requestExit = yield* Effect.exit(
        authClient.requestCode({ email: "server500@example.com" })
      );

      const requestDown = Exit.isFailure(requestExit)
        ? Option.getOrThrow(Cause.findErrorOption(requestExit.cause)).reason
        : null;

      expect(requestDown?._tag).toBe("Network");
    }).pipe(Effect.provide(layer));
  })
);

it.effect("trims the address and code before sending", () =>
  Effect.gen(function* test() {
    const recorded: RecordedRequest[] = [];

    const layer = layerWithFetch((request) => {
      if (Str.endsWith("/email-otp/send-verification-otp")(request.path)) {
        return Promise.resolve(
          Response.json({ success: true }, { status: 200 })
        );
      }

      return Promise.resolve(
        Response.json(
          {
            token: "code-token",
            user: {
              email: "dewi@example.com",
              id: "user-1",
              name: "Dewi Lestari",
            },
          },
          { status: 200 }
        )
      );
    }, recorded);

    yield* Effect.gen(function* run() {
      const authClient = yield* AuthClient;

      yield* authClient.requestCode({ email: "  dewi@example.com  " });
      yield* authClient.signInWithCode({
        code: " 123456 ",
        email: " dewi@example.com ",
      });
    }).pipe(Effect.provide(layer));

    expect(Arr.map(recorded, (entry) => entry.body)).toEqual([
      '{"email":"dewi@example.com","type":"sign-in"}',
      '{"email":"dewi@example.com","otp":"123456"}',
    ]);
  })
);

it.effect("reports when code sign-in removed the old password", () =>
  Effect.gen(function* test() {
    const layer = layerWithFetch((request) => {
      if (Str.includes('"otp":"123456"')(request.body)) {
        return Promise.resolve(
          Response.json(
            {
              passwordRemoved: true,
              token: "code-token",
              user: {
                email: "dewi@example.com",
                id: "user-1",
                name: "Dewi Lestari",
              },
            },
            { status: 200 }
          )
        );
      }

      return Promise.resolve(
        Response.json(
          {
            token: "code-token",
            user: {
              email: "dewi@example.com",
              id: "user-1",
              name: "Dewi Lestari",
            },
          },
          { status: 200 }
        )
      );
    }, []);

    yield* Effect.gen(function* run() {
      const authClient = yield* AuthClient;

      const removed = yield* authClient.signInWithCode({
        code: "123456",
        email: "dewi@example.com",
      });

      const kept = yield* authClient.signInWithCode({
        code: "654321",
        email: "dewi@example.com",
      });

      expect(removed).toEqual({ needsName: false, passwordRemoved: true });
      expect(kept).toEqual({ needsName: false, passwordRemoved: false });
    }).pipe(Effect.provide(layer));
  })
);

it.effect("refuses a blank name without calling the server", () =>
  Effect.gen(function* test() {
    const recorded: RecordedRequest[] = [];

    const layer = layerWithFetch(
      () => Promise.resolve(new Response("", { status: 200 })),
      recorded
    );

    yield* Effect.gen(function* run() {
      const authClient = yield* AuthClient;
      const tokenStore = yield* TokenStore;

      yield* tokenStore.set(Option.some(Redacted.make("code-token")));

      const blankExit = yield* Effect.exit(authClient.setName({ name: "   " }));

      const blank = Exit.isFailure(blankExit)
        ? Option.getOrThrow(Cause.findErrorOption(blankExit.cause)).reason
        : null;

      expect(blank?._tag).toBe("Rejected");
    }).pipe(Effect.provide(layer));

    expect(recorded).toHaveLength(0);
  })
);

it.effect("clears the token and stored workspace on sign out", () =>
  Effect.gen(function* test() {
    const authClient = yield* AuthClient;
    const tokenStore = yield* TokenStore;

    yield* tokenStore.set(Option.some(Redacted.make("test-token")));
    yield* authClient.signOut;

    expect(Option.isNone(yield* tokenStore.get)).toBe(true);
    expect(Option.isNone(yield* tokenStore.getTenant)).toBe(true);
  }).pipe(
    Effect.provide(
      AuthClient.layer.pipe(
        Layer.provideMerge(TokenStore.layerTest("tenant-chair")),
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(
          Layer.succeed(FetchHttpClient.Fetch, () =>
            Promise.resolve(new Response("", { status: 200 }))
          )
        ),
        Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
      )
    )
  )
);
