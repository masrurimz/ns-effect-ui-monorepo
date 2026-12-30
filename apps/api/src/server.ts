import { fileURLToPath } from "node:url";

import {
  BunHttpPlatform,
  BunHttpServer,
  BunServices,
} from "@effect/platform-bun";
import { Api, CurrentUserHttpLive } from "@ns-effect-ui/contracts";
import {
  AccessRepo,
  AlertsRepo,
  Database,
  FilesRepo,
  InvoicesRepo,
  PgPool,
  ProjectsRepo,
  TasksRepo,
  TeamRepo,
  WorkspaceRepo,
} from "@ns-effect-ui/db";
import { AuthBackendError, MAX_REQUEST_BODY_BYTES } from "@ns-effect-ui/domain";
import {
  BetterAuth,
  CurrentUserProviderLive,
  Mailer,
} from "@ns-effect-ui/identity";
import {
  ByteSize,
  Config,
  Effect,
  FileSystem,
  Layer,
  Option,
  Predicate,
  Schema,
} from "effect";
import { Digest, SecureRandom } from "effect/crypto";
import {
  Etag,
  FetchHttpClient,
  HttpIncomingMessage,
  HttpRouter,
  HttpServerRespondable,
  HttpServerRequest,
  HttpServerResponse,
  HttpStaticServer,
  UrlParams,
} from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { OtlpSerialization, OtlpTracer } from "effect/observability";
import * as Str from "effect/String";

import { accessApiLive, invitePreviewLive } from "./access/access-api-live.ts";
import { AccessLive } from "./access/access-live.ts";
import { InvitesLive } from "./access/invites-live.ts";
import { MailerFromContext } from "./access/mailer-from-context.ts";
import { appRpcLive } from "./app-rpc.ts";
import { AuthDb, AuthDbLive } from "./auth/auth-db.ts";
import { authZenApiLive } from "./authzen/authzen-api-live.ts";
import { healthLive } from "./health-live.ts";
import { McpLive } from "./mcp.ts";
import { tasksApiLive } from "./tasks/tasks-api-live.ts";

const logAuthBackendError = (error: AuthBackendError) =>
  Effect.logError("Auth backend failed", { cause: error.cause });

const authBackendResponse = () =>
  Effect.succeed(HttpServerResponse.empty({ status: 500 }));

const toAuthBackendError = <E>(error: E) =>
  Predicate.isTagged(error, "AuthBackendError")
    ? error
    : new AuthBackendError({ cause: error });

const DatabaseLive = Database.layer;

const AccessRepoLive = AccessRepo.layer.pipe(Layer.provide(DatabaseLive));

const TasksRepoLive = TasksRepo.layer.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto)
);

const FilesRepoLive = FilesRepo.layer.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto)
);

const InvoicesRepoLive = InvoicesRepo.layer.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto)
);

const AlertsRepoLive = AlertsRepo.layer.pipe(Layer.provide(DatabaseLive));

const ProjectsRepoLive = ProjectsRepo.layer.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto)
);

const TeamRepoLive = TeamRepo.layer.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto)
);

const WorkspaceRepoLive = WorkspaceRepo.layer.pipe(Layer.provide(DatabaseLive));

const AccessLiveFull = AccessLive.pipe(
  Layer.provide(AccessRepoLive),
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(Digest.layerWebCrypto),
  Layer.provide(MailerFromContext)
);

const InvitesLiveFull = InvitesLive.pipe(
  Layer.provide(AccessRepoLive),
  Layer.provide(DatabaseLive),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(Digest.layerWebCrypto)
);

const AuthDbFull = AuthDbLive.pipe(Layer.provide(PgPool));

const BetterAuthFull = Layer.unwrap(
  AuthDb.pipe(Effect.map(({ db }) => BetterAuth.layer(db)))
).pipe(Layer.provide(AuthDbFull));

const CurrentUserProviderFull = CurrentUserProviderLive.pipe(
  Layer.provide(BetterAuthFull)
);

const authRoute = Layer.unwrap(
  Effect.gen(function* buildAuthRoute() {
    const { auth } = yield* BetterAuth;

    return HttpRouter.use((router) =>
      router.add("*", "/api/auth/*", (request) =>
        Effect.gen(function* routeAuth() {
          const webRequest = yield* HttpServerRequest.toWeb(request);

          const response = yield* Effect.tryPromise({
            catch: (cause) => new AuthBackendError({ cause }),
            try: () => auth.handler(webRequest),
          });

          return HttpServerResponse.fromWeb(response);
        }).pipe(
          Effect.mapError(toAuthBackendError),
          Effect.tapErrorTag("AuthBackendError", logAuthBackendError),
          Effect.catchTag("AuthBackendError", authBackendResponse)
        )
      )
    );
  })
).pipe(Layer.provide(BetterAuthFull));

const apiLive = HttpApiBuilder.layer(Api).pipe(
  Layer.provide(healthLive),
  Layer.provide(tasksApiLive),
  Layer.provide(accessApiLive),
  Layer.provide(invitePreviewLive),
  Layer.provide(CurrentUserHttpLive),
  Layer.provide(
    Layer.mergeAll(BunServices.layer, BunHttpPlatform.layer, Etag.layer)
  )
);

const authZenLive = authZenApiLive.pipe(
  Layer.provide(CurrentUserHttpLive),
  Layer.provide(
    Layer.mergeAll(BunServices.layer, BunHttpPlatform.layer, Etag.layer)
  )
);

export class EmbeddedWebMissing extends Schema.Error<
  EmbeddedWebMissing,
  { readonly brand: unique symbol }
>("EmbeddedWebMissing")({
  _tag: Schema.tag("EmbeddedWebMissing"),
  root: Schema.String,
}) {}

const isStandaloneExecutable =
  typeof Bun !== "undefined" && Bun.isStandaloneExecutable;

const cacheControlFor = (pathname: string): string | undefined => {
  if (Str.startsWith(pathname, "/assets/")) {
    return "public, max-age=31536000, immutable";
  }

  const lastSegment = Str.split(pathname, "/").at(-1) ?? "";

  return Str.includes(lastSegment, ".") ? undefined : "no-cache";
};

const webStaticLive = isStandaloneExecutable
  ? Layer.unwrap(
      Effect.gen(function* buildWebStatic() {
        const fileSystem = yield* FileSystem.FileSystem;
        const root = fileURLToPath(new URL("../../web/dist", import.meta.url));

        if (!(yield* fileSystem.exists(`${root}/index.html`))) {
          return yield* new EmbeddedWebMissing({ root });
        }

        const serveStatic = yield* HttpStaticServer.make({ root, spa: true });

        const handler = HttpServerRequest.HttpServerRequest.use((request) =>
          Effect.gen(function* serveWeb() {
            const pathname = Str.split(request.url, "?")[0] ?? request.url;

            if (
              pathname === "/api" ||
              Str.startsWith(pathname, "/api/") ||
              pathname === "/rpc" ||
              Str.startsWith(pathname, "/rpc/")
            ) {
              return HttpServerResponse.empty({ status: 404 });
            }

            const response = yield* serveStatic.pipe(
              Effect.catch(HttpServerRespondable.toResponse)
            );

            const cacheControl = cacheControlFor(pathname);

            return cacheControl === undefined || response.status !== 200
              ? response
              : HttpServerResponse.setHeader(
                  response,
                  "cache-control",
                  cacheControl
                );
          })
        );

        return HttpRouter.use((router) => router.add("GET", "/*", handler));
      })
    ).pipe(
      Layer.provide(Layer.mergeAll(BunServices.layer, BunHttpPlatform.layer))
    )
  : Layer.empty;

const maxBodySizeMiddleware = HttpRouter.middleware(
  (httpEffect) =>
    Effect.provideService(
      httpEffect,
      HttpIncomingMessage.MaxBodySize,
      ByteSize.fromInputUnsafe(MAX_REQUEST_BODY_BYTES)
    ),
  { global: true }
);

export const AppLive = Layer.mergeAll(
  maxBodySizeMiddleware,
  appRpcLive,
  apiLive,
  authZenLive,
  McpLive,
  authRoute,
  webStaticLive
).pipe(
  Layer.provide(
    Layer.mergeAll(
      CurrentUserProviderFull,
      BetterAuthFull,
      DatabaseLive,
      AccessRepoLive,
      TasksRepoLive,
      ProjectsRepoLive,
      TeamRepoLive,
      FilesRepoLive,
      InvoicesRepoLive,
      AlertsRepoLive,
      WorkspaceRepoLive,
      AccessLiveFull,
      InvitesLiveFull,
      SecureRandom.layerWebCrypto,
      Digest.layerWebCrypto
    )
  )
);

const ObservabilityLive = Layer.unwrap(
  Effect.gen(function* buildObservability() {
    const url = yield* Config.URL("OTLP_TRACES_URL").pipe(Config.option);

    if (Option.isNone(url)) {
      return Layer.empty;
    }

    return OtlpTracer.layer({
      resource: { serviceName: "ns-effect-ui-api" },
      url: url.value.toString(),
    }).pipe(
      Layer.provide(OtlpSerialization.layerJson),
      Layer.provide(FetchHttpClient.layer)
    );
  })
);

export const main = Effect.gen(function* buildMain() {
  const port = yield* Config.Port("PORT").pipe(Config.withDefault(3000));

  return yield* Layer.launch(
    HttpRouter.serve(AppLive).pipe(
      Layer.provide(Mailer.layer),
      Layer.provide(ObservabilityLive),
      Layer.provide(Layer.succeed(UrlParams.CurrentRedactedNames, ["token"])),
      Layer.provide(BunHttpServer.layer({ port })),
      Layer.tap(() => Effect.logInfo(`API listening on port ${port}`))
    )
  );
});
