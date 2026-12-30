import { expect } from "@effect/vitest";
import { AccessRepo, Database } from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { MailError, Mailer } from "@ns-effect-ui/identity";
import type { MailMessage } from "@ns-effect-ui/identity";
import {
  Clock,
  ConfigProvider,
  Context,
  Duration,
  Effect,
  Layer,
  Schema,
} from "effect";
import * as Arr from "effect/Array";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServer,
} from "effect/http";
import * as Option from "effect/Option";
import * as Str from "effect/String";

import { AppLive } from "../../src/server.ts";

export const baseUrl = "http://api.test";

export const testMails: MailMessage[] = [];

export const clearTestMails = (): void => {
  testMails.length = 0;
};

export const mailOutage = { down: false };

export const setMailOutage = (down: boolean): void => {
  mailOutage.down = down;
};

const testMailer = Layer.succeed(
  Mailer,
  Mailer.of({
    send: (message) =>
      Effect.suspend(() => {
        if (mailOutage.down) {
          return Effect.fail(
            new MailError({
              cause: Object.assign(new Error("smtp down"), {
                code: "ECONNREFUSED",
              }),
            })
          );
        }

        testMails.push(message);

        return Effect.void;
      }),
  })
);

interface PinnableClock {
  pinned: number | undefined;
}

export const testClock: PinnableClock = { pinned: undefined };

export const pinTestClock = (millis: number | undefined): void => {
  testClock.pinned = millis;
};

const pinnableClock = Layer.effect(
  Clock.Clock,
  Effect.gen(function* buildClock() {
    const live = yield* Clock.Clock;
    const millis = () => testClock.pinned ?? live.currentTimeMillisUnsafe();

    const nanos = () =>
      testClock.pinned === undefined
        ? live.currentTimeNanosUnsafe()
        : Duration.toNanosUnsafe(Duration.millis(testClock.pinned));

    return {
      currentTimeMillis: Effect.sync(millis),
      currentTimeMillisUnsafe: millis,
      currentTimeNanos: Effect.sync(nanos),
      currentTimeNanosUnsafe: nanos,
      monotonicTimeNanos: live.monotonicTimeNanos,
      monotonicTimeNanosUnsafe: () => live.monotonicTimeNanosUnsafe(),
      sleep: (duration: Duration.Duration) => live.sleep(duration),
    };
  })
);

export class TestApi extends Context.Service<
  TestApi,
  { readonly databaseUrl: string }
>()("test/TestApi") {}

const makeTestApiLive = (
  mailerLayer: Layer.Layer<Mailer>,
  rateLimited = false
) => {
  const live = Layer.unwrap(
    Effect.gen(function* startApi() {
      const databaseUrl = yield* (yield* TestPostgres).database;

      const withConfig = Layer.provide(
        AppLive,
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            BETTER_AUTH_RATE_LIMIT_ENABLED: String(rateLimited),
            BETTER_AUTH_SECRET: "test-secret-for-api-tests-only-32",
            BETTER_AUTH_URL: baseUrl,
            DATABASE_URL: databaseUrl,
          })
        )
      );

      const withMailer = Layer.provide(withConfig, mailerLayer);
      const withClock = Layer.provide(withMailer, pinnableClock);
      const withServices = Layer.provide(withClock, HttpServer.layerServices);

      const app = yield* Effect.acquireRelease(
        Effect.sync(() =>
          HttpRouter.toWebHandler(withServices, { disableLogger: true })
        ),
        (handler) => Effect.promise(() => handler.dispose())
      );

      const fetchImpl = (input: URL | RequestInfo, init?: RequestInit) =>
        app.handler(new Request(input, init));

      const fetchWithPreconnect = Object.assign(fetchImpl, {
        preconnect: () => Promise.resolve(),
      });

      return Layer.mergeAll(
        Layer.succeed(TestApi, { databaseUrl }),
        FetchHttpClient.layer,
        Layer.succeed(FetchHttpClient.Fetch, fetchWithPreconnect)
      );
    })
  );

  return Layer.provide(live, TestPostgres.layer);
};

export const TestApiLive = makeTestApiLive(testMailer);

export const TestApiLiveFailingMail = makeTestApiLive(
  Mailer.layerFailing(new Error("smtp down"))
);

export const TestApiLiveRateLimited = makeTestApiLive(testMailer, true);

const SignUpResponse = Schema.Struct({
  user: Schema.Struct({ id: Schema.String }),
});

export const signUp = Effect.fn("signUp")(function* signUp(email: string) {
  const response = yield* HttpClient.execute(
    HttpClientRequest.post(`${baseUrl}/api/auth/sign-up/email`).pipe(
      HttpClientRequest.bodyJsonUnsafe({
        email,
        name: email,
        password: "password-123",
      })
    )
  );

  expect(response.status).toBe(200);

  const body = yield* Schema.decodeUnknownEffect(SignUpResponse)(
    yield* response.json
  );

  return {
    token: response.headers["set-auth-token"] ?? "",
    userId: body.user.id,
  };
});

export const confirmEmail = Effect.fn("confirmEmail")(function* confirmEmail(
  email: string
) {
  const mail = Option.getOrUndefined(
    Arr.findLast(
      testMails,
      (entry) => entry.to === email && Str.includes(entry.text, "/verify-email")
    )
  );

  const token = /token=(?<token>[^&\s"<]+)/u.exec(mail?.text ?? "")?.groups
    ?.token;

  expect(token, `no verification mail for ${email}`).toBeDefined();

  const response = yield* HttpClient.execute(
    HttpClientRequest.get(
      `${baseUrl}/api/auth/verify-email?token=${encodeURIComponent(token ?? "")}`
    )
  );

  expect(response.status).toBe(200);
});

export const membersForUser = Effect.fn("membersForUser")(
  function* membersForUser(databaseUrl: string, userId: string) {
    return yield* Effect.gen(function* readMembers() {
      const repo = yield* AccessRepo;

      return yield* repo.loadTenantMembers(userId);
    }).pipe(
      Effect.provide(AccessRepo.layer.pipe(Layer.provideMerge(Database.layer))),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromUnknown({ DATABASE_URL: databaseUrl })
      )
    );
  }
);
