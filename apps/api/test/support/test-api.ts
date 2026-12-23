import { expect } from "@effect/vitest";
import { AccessRepo, Database } from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { Mailer } from "@ns-effect-ui/identity";
import type { MailMessage } from "@ns-effect-ui/identity";
import { ConfigProvider, Context, Effect, Layer, Schema } from "effect";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpRouter,
  HttpServer,
} from "effect/http";

import { AppLive } from "../../src/server.ts";

export const baseUrl = "http://api.test";

export const testMails: MailMessage[] = [];

export const clearTestMails = (): void => {
  testMails.length = 0;
};

export class TestApi extends Context.Service<
  TestApi,
  { readonly databaseUrl: string }
>()("test/TestApi") {}

const makeTestApiLive = (mailerLayer: Layer.Layer<Mailer>) => {
  const live = Layer.unwrap(
    Effect.gen(function* startApi() {
      const databaseUrl = yield* (yield* TestPostgres).database;

      const withConfig = Layer.provide(
        AppLive,
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            BETTER_AUTH_SECRET: "test-secret-for-api-tests-only-32",
            BETTER_AUTH_URL: baseUrl,
            DATABASE_URL: databaseUrl,
          })
        )
      );

      const withMailer = Layer.provide(withConfig, mailerLayer);
      const withServices = Layer.provide(withMailer, HttpServer.layerServices);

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

export const TestApiLive = makeTestApiLive(Mailer.layerTest(testMails));

export const TestApiLiveFailingMail = makeTestApiLive(
  Mailer.layerFailing(new Error("smtp down"))
);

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
