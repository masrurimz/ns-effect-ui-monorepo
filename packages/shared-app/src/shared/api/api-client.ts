import {
  hierarchy,
  orgId,
  placement,
  roleName,
  seatId,
  subjectId,
  subjectUserId,
  userSubject,
} from "@ns-effect-ui/access";
import type { Grants, ResourceValue, Seat } from "@ns-effect-ui/access";
import {
  CurrentUserProvider,
  CurrentUserRpcLive,
  TasksRpc,
  WorkspaceSummarySchema,
} from "@ns-effect-ui/contracts";
import {
  Forbidden,
  TenantSelectionRequired,
  model,
  TaskNotFound,
} from "@ns-effect-ui/domain";
import type { ActionName, Task } from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Redacted from "effect/Redacted";
import * as Ref from "effect/Ref";
import { RpcClient, RpcSerialization, RpcTest } from "effect/rpc";
import type * as RpcClientError from "effect/rpc/RpcClientError";
import * as Schema from "effect/Schema";
import { Query } from "effect/ui";

import { SessionQuery } from "../auth/session.ts";
import { TokenStore } from "../auth/token-store.ts";
import { ApiBaseUrl, normalizeApiBaseUrl } from "./api-base-url.ts";
import { storePickedWorkspace, withTenantRetry } from "./workspace-retry.ts";
import type { WorkspaceSummary } from "./workspace-retry.ts";

export type TasksRpcClient = RpcClient.FromGroup<
  typeof TasksRpc,
  RpcClientError.RpcClientError
>;

type TaskAction = ActionName<typeof model.config>;

const authorize = (
  grants: Grants,
  action: TaskAction,
  resource: ResourceValue
) =>
  Effect.gen(function* checkAccess() {
    if (!model.can(grants, action, resource)) {
      return yield* new Forbidden({
        decisionId: grants.version,
        message: "Forbidden",
        rules: ["no_grant"],
      });
    }

    return yield* Effect.void;
  });

const testGrants = model.compileGrants(
  [
    {
      id: seatId("test-seat"),
      orgId: orgId("root"),
      placements: [placement("ledger", "root")],
      role: roleName("chair"),
      userId: subjectId("test-user"),
      validFrom: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
    } satisfies Seat,
  ],
  [],
  DateTime.makeUnsafe("2026-12-08T00:00:00Z"),
  userSubject("test-user")
);

const taskResource = (id: string): ResourceValue => ({
  id,
  ownerId: subjectUserId(testGrants.subject),
  placements: [placement("ledger", "root")],
  type: "Task",
});

const orgResource = (): ResourceValue => ({
  hierarchy: hierarchy("ledger"),
  id: "root",
  placements: [placement("ledger", "root")],
  type: "Org",
});

export class ApiClient extends Context.Service<ApiClient, TasksRpcClient>()(
  "shared/ApiClient"
) {
  static readonly layer = Layer.effect(
    ApiClient,
    Effect.gen(function* build() {
      const tokenStore = yield* TokenStore;

      const baseUrl = normalizeApiBaseUrl(yield* ApiBaseUrl);

      const protocolLayer = RpcClient.layerProtocolHttp({
        transformClient: (client) =>
          client.pipe(
            HttpClient.mapRequestEffect((request) =>
              Effect.gen(function* addAuthHeaders() {
                const token = yield* tokenStore.get;
                const tenant = yield* tokenStore.getTenant;
                let next = request;

                if (Option.isSome(token)) {
                  next = HttpClientRequest.bearerToken(
                    Redacted.value(token.value)
                  )(next);
                }

                if (Option.isSome(tenant)) {
                  next = HttpClientRequest.setHeader(
                    next,
                    "x-tenant-id",
                    Redacted.value(tenant.value)
                  );
                }

                return next;
              })
            )
          ),
        url: `${baseUrl}/rpc`,
      }).pipe(
        Layer.provide(
          Layer.succeed(
            RpcSerialization.RpcSerialization,
            RpcSerialization.json
          )
        )
      );

      const clearSession = Effect.gen(function* clearSession() {
        yield* tokenStore.set(Option.none());
        yield* tokenStore.setTenant(Option.none());

        const cache = yield* Effect.serviceOption(Query.Cache);

        if (Option.isSome(cache)) {
          yield* SessionQuery.invalidate().pipe(
            Effect.provideService(Query.Cache, cache.value)
          );
        }
      });

      const httpClient = yield* HttpClient.HttpClient;

      const ensureWorkspace = Effect.gen(function* ensureValidWorkspace() {
        const token = yield* tokenStore.get;

        const request = HttpClientRequest.get(
          `${baseUrl}/api/access/workspaces`
        );

        const authed = Option.isSome(token)
          ? HttpClientRequest.bearerToken(Redacted.value(token.value))(request)
          : request;

        const workspaces = yield* httpClient.execute(authed).pipe(
          Effect.flatMap((response) => response.text),
          Effect.flatMap((text) =>
            Effect.fromOption(
              Schema.decodeUnknownOption(
                Schema.fromJsonString(Schema.Array(WorkspaceSummarySchema))
              )(text)
            )
          ),
          Effect.orElseSucceed(() => [] as const)
        );

        yield* storePickedWorkspace(tokenStore, workspaces);
      });

      const onAuthFailure = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        effect.pipe(
          // oxlint-disable-next-line promise/prefer-await-to-callbacks -- an Effect tap handler is not a promise callback
          Effect.tapError((error) =>
            Predicate.isTagged("Unauthorized")(error)
              ? clearSession
              : Effect.void
          )
        );

      const client = yield* RpcClient.make(TasksRpc).pipe(
        Effect.provide(protocolLayer)
      );

      const wrappedClient: TasksRpcClient = {
        "tasks.create": (payload, options) =>
          onAuthFailure(
            withTenantRetry(
              client["tasks.create"](payload, options),
              ensureWorkspace
            )
          ),
        "tasks.delete": (payload, options) =>
          onAuthFailure(
            withTenantRetry(
              client["tasks.delete"](payload, options),
              ensureWorkspace
            )
          ),
        "tasks.list": (options) =>
          onAuthFailure(
            withTenantRetry(client["tasks.list"](options), ensureWorkspace)
          ),
        "tasks.toggle": (payload, options) =>
          onAuthFailure(
            withTenantRetry(
              client["tasks.toggle"](payload, options),
              ensureWorkspace
            )
          ),
      };

      return wrappedClient;
    })
  );

  static layerTest(
    seed: readonly Task[] = [],
    workspaces: readonly WorkspaceSummary[] = []
  ): Layer.Layer<ApiClient, never, TokenStore> {
    return Layer.effect(
      ApiClient,
      Effect.gen(function* build() {
        const tokenStore = yield* TokenStore;

        const accessClient =
          workspaces.length === 0
            ? undefined
            : {
                listWorkspaces: () => Effect.succeed(workspaces),
              };

        const state = yield* Ref.make({
          nextId: seed.length + 1,
          tasks: seed.map((task) => ({ ...task })),
        });

        const handlers = TasksRpc.toLayer({
          "tasks.create": (payload) =>
            Effect.gen(function* create() {
              yield* authorize(testGrants, "task.create", orgResource());

              const task = yield* Ref.modify(state, (current) => {
                const created: Task = {
                  done: false,
                  id: `test-task-${current.nextId}`,
                  priority: payload.priority,
                  tag: payload.tag,
                  title: payload.title,
                };

                return [
                  created,
                  {
                    nextId: current.nextId + 1,
                    tasks: [created, ...current.tasks],
                  },
                ];
              });

              return { ...task };
            }),
          "tasks.delete": (payload) =>
            Effect.gen(function* remove() {
              yield* authorize(
                testGrants,
                "task.delete",
                taskResource(payload.id)
              );

              const current = yield* Ref.get(state);

              const index = current.tasks.findIndex(
                (task) => task.id === payload.id
              );

              if (index === -1) {
                return yield* new TaskNotFound({ id: payload.id });
              }

              yield* Ref.set(state, {
                ...current,
                tasks: current.tasks.filter((_, i) => i !== index),
              });

              return yield* Effect.void;
            }),
          "tasks.list": () =>
            Effect.gen(function* list() {
              yield* authorize(testGrants, "task.read", taskResource("tasks"));

              const current = yield* Ref.get(state);

              return current.tasks.map((task) => ({ ...task }));
            }),
          "tasks.toggle": (payload) =>
            Effect.gen(function* toggle() {
              yield* authorize(
                testGrants,
                "task.toggle",
                taskResource(payload.id)
              );

              const current = yield* Ref.get(state);

              const target = current.tasks.find(
                (task) => task.id === payload.id
              );

              if (target === undefined) {
                return yield* new TaskNotFound({ id: payload.id });
              }

              const updated = { ...target, done: !target.done };

              yield* Ref.set(state, {
                ...current,
                tasks: current.tasks.map((task) =>
                  task.id === payload.id ? updated : task
                ),
              });

              return { ...updated };
            }),
        });

        const testUser = { id: "test-user" };

        const provider = Layer.succeed(CurrentUserProvider, {
          get: () => Effect.succeed(testUser),
        });

        const server = Layer.mergeAll(handlers, CurrentUserRpcLive).pipe(
          Layer.provideMerge(provider)
        );

        const rawClient = yield* RpcTest.makeClient(TasksRpc).pipe(
          Effect.provide(server)
        );

        const guardTenant = <A, E, R>(
          effect: Effect.Effect<A, E, R>
        ): Effect.Effect<A, E, R> =>
          Effect.gen(function* guarded() {
            if (accessClient === undefined) {
              return yield* effect;
            }

            const available = yield* accessClient
              .listWorkspaces()
              .pipe(Effect.orElseSucceed(() => [] as const));

            if (available.length === 0) {
              return yield* effect;
            }

            const stored = yield* tokenStore.getTenant;

            const valid =
              Option.isSome(stored) &&
              available.some(
                (workspace) =>
                  workspace.tenantId === Redacted.value(stored.value)
              );

            if (!valid && (Option.isSome(stored) || available.length > 1)) {
              return yield* Effect.die(new TenantSelectionRequired());
            }

            return yield* effect;
          });

        const ensureWorkspace = Effect.gen(function* ensureTestWorkspace() {
          if (accessClient === undefined) {
            return;
          }

          const available = yield* accessClient
            .listWorkspaces()
            .pipe(Effect.orElseSucceed(() => [] as const));

          yield* storePickedWorkspace(tokenStore, available);
        });

        const guardedClient: TasksRpcClient = {
          "tasks.create": (payload, options) =>
            withTenantRetry(
              guardTenant(rawClient["tasks.create"](payload, options)),
              ensureWorkspace
            ),
          "tasks.delete": (payload, options) =>
            withTenantRetry(
              guardTenant(rawClient["tasks.delete"](payload, options)),
              ensureWorkspace
            ),
          "tasks.list": (options) =>
            withTenantRetry(
              guardTenant(rawClient["tasks.list"](options)),
              ensureWorkspace
            ),
          "tasks.toggle": (payload, options) =>
            withTenantRetry(
              guardTenant(rawClient["tasks.toggle"](payload, options)),
              ensureWorkspace
            ),
        };

        return guardedClient;
      })
    );
  }
}
