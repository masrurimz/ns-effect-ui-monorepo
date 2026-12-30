import { fileURLToPath } from "node:url";

import {
  BunHttpPlatform,
  BunHttpServer,
  BunServices,
} from "@effect/platform-bun";
import { PgClient } from "@effect/sql-pg";
import type { Access } from "@ns-effect-ui/contracts";
import {
  Api,
  AuthZenApi,
  CurrentUserHttpLive,
  CurrentUserRpcLive,
  TasksRpc,
} from "@ns-effect-ui/contracts";
import { AccessRepo, Database, TasksRepo } from "@ns-effect-ui/db";
import { AuthBackendError } from "@ns-effect-ui/domain";
import {
  BetterAuth,
  CurrentUserProviderLive,
  Mailer,
} from "@ns-effect-ui/identity";
import {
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
  HttpRouter,
  HttpServerRespondable,
  HttpServerRequest,
  HttpServerResponse,
  HttpStaticServer,
  UrlParams,
} from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import { OtlpSerialization, OtlpTracer } from "effect/observability";
import { RpcSerialization, RpcServer } from "effect/rpc";
import * as Str from "effect/String";

import {
  acceptInviteHandler,
  createInviteHandler,
  grantsHandler,
  listInvitesHandler,
  membersHandler,
  previewInviteHandler,
  revokeInviteHandler,
  workspacesHandler,
} from "./access/access-handlers.ts";
import { AccessLive } from "./access/access-live.ts";
import { withCurrentSubject } from "./access/current-subject.ts";
import type { CurrentSubject } from "./access/current-subject.ts";
import { InvitesLive } from "./access/invites-live.ts";
import { MailerFromContext } from "./access/mailer-from-context.ts";
import { AuthDb, AuthDbLive } from "./auth/auth-db.ts";
import {
  authZenConfiguration,
  evaluate,
  evaluateMany,
} from "./authzen/authzen-handlers.ts";
import type { AuthZenEvaluationError } from "./authzen/authzen-handlers.ts";
import { McpLive } from "./mcp.ts";
import {
  createHandler,
  deleteHandler,
  listHandler,
  toggleHandler,
} from "./tasks/handlers.ts";

const ApiErrorBody = Schema.Struct({
  body: Schema.optional(Schema.Unknown),
  cause: Schema.optional(Schema.Unknown),
  name: Schema.optional(Schema.String),
  statusCode: Schema.optional(Schema.Finite),
});

const findApiError = (error: AuthBackendError) => {
  let level: unknown = error.cause;

  for (let depth = 0; depth < 5 && level !== undefined; depth += 1) {
    const decoded = Option.getOrUndefined(
      Effect.runSync(
        Schema.decodeUnknownEffect(ApiErrorBody)(level).pipe(Effect.option)
      )
    );

    if (decoded === undefined) {
      return null;
    }

    if (decoded.name === "APIError" && decoded.statusCode !== undefined) {
      return { body: decoded.body, statusCode: decoded.statusCode };
    }

    level = decoded.cause;
  }

  return null;
};

const logAuthBackendError = (error: AuthBackendError) =>
  findApiError(error) === null
    ? Effect.logError("Auth backend failed", { cause: error.cause })
    : Effect.void;

const toApiResponse = (error: AuthBackendError) => {
  const apiError = findApiError(error);

  if (apiError === null) {
    return HttpServerResponse.empty({ status: 500 });
  }

  if (apiError.body === undefined) {
    return HttpServerResponse.empty({ status: apiError.statusCode });
  }

  return HttpServerResponse.jsonUnsafe(apiError.body, {
    status: apiError.statusCode,
  });
};

const authBackendResponse = (error: AuthBackendError) =>
  Effect.succeed(toApiResponse(error));

const toAuthBackendError = <E>(error: E) =>
  Predicate.isTagged(error, "AuthBackendError")
    ? error
    : new AuthBackendError({ cause: error });

const PgLive = PgClient.layerConfig({
  url: Config.Redacted("DATABASE_URL"),
});

const TasksRepoLive = TasksRepo.layer.pipe(
  Layer.provide(Database.layer),
  Layer.provide(SecureRandom.layerWebCrypto)
);

const AccessRepoLive = AccessRepo.layer.pipe(Layer.provide(Database.layer));

const TaskHandlersLive = Layer.mergeAll(
  TasksRepoLive,
  AccessRepoLive,
  Database.layer
);

const AccessLiveFull = AccessLive.pipe(
  Layer.provide(AccessRepo.layer),
  Layer.provide(Database.layer),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(Digest.layerWebCrypto),
  Layer.provide(MailerFromContext)
);

const InvitesLiveFull = InvitesLive.pipe(
  Layer.provide(AccessRepo.layer),
  Layer.provide(Database.layer),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(Digest.layerWebCrypto)
);

const BetterAuthLive = Layer.unwrap(
  AuthDb.pipe(Effect.map(({ db }) => BetterAuth.layer(db)))
);

const AuthDbFull = AuthDbLive.pipe(Layer.provide(PgLive));

const BetterAuthFull = BetterAuthLive.pipe(Layer.provide(AuthDbFull));

const CurrentUserProviderFull = CurrentUserProviderLive.pipe(
  Layer.provide(BetterAuthFull)
);

const tasksRpcLive = Layer.unwrap(
  Effect.gen(function* buildTasksRpc() {
    const repo = yield* TasksRepo;
    const accessRepo = yield* AccessRepo;
    const db = yield* Database;

    return TasksRpc.toLayer({
      "tasks.create": (payload) =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(createHandler(payload), TasksRepo, repo).pipe(
              Effect.provideService(AccessRepo, accessRepo),
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      "tasks.delete": (payload) =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(
              deleteHandler(payload.id),
              TasksRepo,
              repo
            ).pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      "tasks.list": () =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(listHandler(), TasksRepo, repo).pipe(
              Effect.provideService(AccessRepo, accessRepo),
              Effect.provide(Layer.merge(AccessLiveFull, Database.layer)),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      "tasks.toggle": (payload) =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(
              toggleHandler(payload.id),
              TasksRepo,
              repo
            ).pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
    });
  })
).pipe(Layer.provide(TaskHandlersLive));

const healthLive = HttpApiBuilder.group(Api, "health", (endpoints) =>
  endpoints.handle("health", () => Effect.succeed({ status: "ok" as const }))
);

const tasksApiLive = HttpApiBuilder.group(
  Api,
  "tasks",
  Effect.fn(function* buildTasksHandlers(handlers) {
    const repo = yield* TasksRepo;
    const accessRepo = yield* AccessRepo;
    const db = yield* Database;

    return handlers.handleAll({
      create: ({ payload }) =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(createHandler(payload), TasksRepo, repo).pipe(
              Effect.provideService(AccessRepo, accessRepo),
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      list: () =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(listHandler(), TasksRepo, repo).pipe(
              Effect.provideService(AccessRepo, accessRepo),
              Effect.provide(Layer.merge(AccessLiveFull, Database.layer)),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      remove: ({ params }) =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(
              deleteHandler(params.id),
              TasksRepo,
              repo
            ).pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      toggle: ({ params }) =>
        Effect.provideService(
          withCurrentSubject(
            Effect.provideService(
              toggleHandler(params.id),
              TasksRepo,
              repo
            ).pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
    });
  })
);

const accessApiLive = HttpApiBuilder.group(
  Api,
  "access",
  Effect.fn(function* buildAccessHandlers(handlers) {
    const accessRepo = yield* AccessRepo;
    const db = yield* Database;

    return handlers.handleAll({
      acceptInvite: ({ payload }) =>
        Effect.provideService(
          Effect.provideService(
            acceptInviteHandler(payload).pipe(
              Effect.provide(InvitesLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            ),
            AccessRepo,
            accessRepo
          ),
          Database,
          db
        ),
      createInvite: ({ payload }) =>
        Effect.provideService(
          withCurrentSubject(
            createInviteHandler(payload).pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      grants: () =>
        Effect.provideService(
          withCurrentSubject(
            grantsHandler.pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      listInvites: () =>
        Effect.provideService(
          withCurrentSubject(
            listInvitesHandler.pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      members: () =>
        Effect.provideService(
          withCurrentSubject(
            membersHandler.pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      revokeInvite: ({ params }) =>
        Effect.provideService(
          withCurrentSubject(
            revokeInviteHandler(params.id).pipe(
              Effect.provide(AccessLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            )
          ),
          AccessRepo,
          accessRepo
        ).pipe(
          Effect.provideService(Database, db),
          Effect.catchTag("DatabaseError", Effect.die)
        ),
      workspaces: () =>
        Effect.provideService(
          Effect.provideService(
            workspacesHandler.pipe(
              Effect.provide(InvitesLiveFull),
              Effect.catchTags({
                ConfigError: Effect.die,
                DatabaseError: Effect.die,
                SqlError: Effect.die,
              })
            ),
            AccessRepo,
            accessRepo
          ),
          Database,
          db
        ),
    });
  })
);

const invitePreviewLive = HttpApiBuilder.group(
  Api,
  "invite-preview",
  Effect.fn(function* buildPreviewHandlers(handlers) {
    const accessRepo = yield* AccessRepo;
    const db = yield* Database;

    return handlers.handle("previewInvite", ({ query }) =>
      Effect.provideService(
        Effect.provideService(
          previewInviteHandler(query.token).pipe(
            Effect.provide(InvitesLiveFull),
            Effect.catchTags({
              ConfigError: Effect.die,
              DatabaseError: Effect.die,
              SqlError: Effect.die,
            })
          ),
          AccessRepo,
          accessRepo
        ),
        Database,
        db
      )
    );
  })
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

const authZenHandlersLive = HttpApiBuilder.group(
  AuthZenApi,
  "authzen",
  Effect.fn(function* buildAuthZenHandlers(handlers) {
    const accessRepo = yield* AccessRepo;
    const db = yield* Database;

    const withAccess = <A>(
      effect: Effect.Effect<A, AuthZenEvaluationError, Access | CurrentSubject>
    ) =>
      Effect.provideService(
        withCurrentSubject(
          effect.pipe(
            Effect.provide(AccessLiveFull),
            Effect.catchTags({
              ConfigError: Effect.die,
              DatabaseError: Effect.die,
              SqlError: Effect.die,
            })
          )
        ),
        AccessRepo,
        accessRepo
      ).pipe(
        Effect.provideService(Database, db),
        Effect.catchTag("DatabaseError", Effect.die)
      );

    return handlers.handleAll({
      evaluation: ({ payload }) => withAccess(evaluate(payload)),
      evaluations: ({ payload }) => withAccess(evaluateMany(payload)),
    });
  })
);

const authZenMetadataLive = HttpApiBuilder.group(
  AuthZenApi,
  "metadata",
  Effect.fn(function* buildAuthZenMetadata(handlers) {
    const url = yield* Config.URL("BETTER_AUTH_URL");
    const configuration = authZenConfiguration(url.origin);

    return handlers.handleAll({
      configuration: () => Effect.succeed(configuration),
    });
  })
);

const authZenApiLive = HttpApiBuilder.layer(AuthZenApi).pipe(
  Layer.provide(authZenHandlersLive),
  Layer.provide(authZenMetadataLive),
  Layer.provide(CurrentUserHttpLive),
  Layer.provide(
    Layer.mergeAll(BunServices.layer, BunHttpPlatform.layer, Etag.layer)
  )
);

const rpcLive = RpcServer.layerHttp({
  group: TasksRpc,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(tasksRpcLive),
  Layer.provide(CurrentUserRpcLive),
  Layer.provide(
    Layer.succeed(RpcSerialization.RpcSerialization, RpcSerialization.json)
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

export const AppLive = Layer.mergeAll(
  rpcLive,
  apiLive,
  authZenApiLive,
  McpLive,
  authRoute,
  webStaticLive
).pipe(
  Layer.provide(
    Layer.mergeAll(CurrentUserProviderFull, BetterAuthFull, TaskHandlersLive)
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
