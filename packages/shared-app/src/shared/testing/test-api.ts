import {
  AlertsRpc,
  CurrentUserProvider,
  CurrentUserRpcLive,
  ProjectsRpc,
  TasksRpc,
} from "@ns-effect-ui/contracts";
import type { CurrentUserRpc } from "@ns-effect-ui/contracts";
import {
  NotFound,
  RequestedTenant,
  TaskNotFound,
  TenantSelectionRequired,
  WorkspaceSummarySchema,
  applyStage,
} from "@ns-effect-ui/domain";
import type {
  ProjectSummary,
  Task,
  WorkspaceSummary,
} from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import {
  FetchHttpClient,
  HttpRouter,
  HttpServer,
  HttpServerResponse,
} from "effect/http";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Ref from "effect/Ref";
import { RpcSerialization, RpcServer } from "effect/rpc";
import * as Schema from "effect/Schema";
import * as Str from "effect/String";

export interface TestApiOptions {
  readonly failRpcRequest?: ((body: string) => boolean) | undefined;
  readonly garbleRpcReply?: ((body: string) => boolean) | undefined;
  readonly rpc: Layer.Layer<
    never,
    never,
    | CurrentUserProvider
    | CurrentUserRpc
    | HttpRouter.HttpRouter
    | RpcSerialization.RpcSerialization
  >;
  readonly workspaces?: readonly WorkspaceSummary[] | undefined;
}

const requestBodyText = (body: BodyInit | null | undefined): string => {
  if (Predicate.isString(body)) {
    return body;
  }

  if (body instanceof Uint8Array) {
    return new TextDecoder().decode(body);
  }

  return "";
};

const testUser = Layer.succeed(CurrentUserProvider, {
  get: () => Effect.succeed({ id: "test-user" }),
});

export const testApiHttp = (options: TestApiOptions) =>
  FetchHttpClient.layer.pipe(
    Layer.provide(
      Layer.effect(
        FetchHttpClient.Fetch,
        Effect.gen(function* buildFetch() {
          const rpc = options.rpc.pipe(
            Layer.provide(CurrentUserRpcLive),
            Layer.provide(testUser),
            Layer.provide(RpcSerialization.layerJson)
          );

          const workspaces = HttpRouter.add(
            "GET",
            "/api/access/workspaces",
            HttpServerResponse.schemaJson(Schema.Array(WorkspaceSummarySchema))(
              options.workspaces ?? []
            )
          );

          const { dispose, handler } = HttpRouter.toWebHandler(
            Layer.merge(rpc, workspaces).pipe(
              Layer.provide(HttpServer.layerServices)
            ),
            { disableLogger: true }
          );

          yield* Effect.addFinalizer(() => Effect.promise(dispose));

          return (input: RequestInfo | URL, init?: RequestInit) => {
            if (
              options.failRpcRequest?.(requestBodyText(init?.body)) === true
            ) {
              return Promise.resolve(
                new Response("The server is down.", { status: 500 })
              );
            }

            const reply = handler(new Request(input, init));

            return options.garbleRpcReply?.(requestBodyText(init?.body)) ===
              true
              ? reply
                  .then((response) => response.text())
                  .then(
                    (text) =>
                      new Response(
                        Str.replace(
                          /"value":.*\}\}\]$/u,
                          '"value":"?"}}]'
                        )(text)
                      )
                  )
              : reply;
          };
        })
      )
    )
  );

const requireTenant = Effect.fn("testApi.requireTenant")(
  function* requireTenant(workspaces: readonly WorkspaceSummary[]) {
    const requested = yield* RequestedTenant;

    const member = Option.match(requested, {
      onNone: () => workspaces.length <= 1,
      onSome: (tenantId) =>
        workspaces.length === 0 ||
        Arr.some(workspaces, (workspace) => workspace.tenantId === tenantId),
    });

    if (!member) {
      return yield* new TenantSelectionRequired();
    }

    return yield* Effect.void;
  }
);

export const testTaskHandlers = (
  seed: readonly Task[],
  workspaces: readonly WorkspaceSummary[] = []
) =>
  TasksRpc.toLayer(
    Effect.gen(function* buildTasks() {
      const tasks = yield* Ref.make(seed);
      const nextId = yield* Ref.make(seed.length + 1);

      const change = Effect.fn("testApi.change")(function* change(
        id: string,
        edit: (task: Task) => Task
      ) {
        yield* requireTenant(workspaces);

        const current = Arr.findFirst(
          yield* Ref.get(tasks),
          (task) => task.id === id
        );

        if (Option.isNone(current)) {
          return yield* new TaskNotFound({ id });
        }

        const updated = edit(current.value);

        yield* Ref.update(
          tasks,
          Arr.map((task) => (task.id === id ? updated : task))
        );

        return updated;
      });

      return {
        "tasks.create": Effect.fn("testApi.create")(function* create(payload) {
          yield* requireTenant(workspaces);

          const id = yield* Ref.getAndUpdate(nextId, Num.increment);

          const task: Task = {
            canDelete: true,
            canEdit: true,
            createdAt: yield* DateTime.now,
            done: false,
            dueAt: payload.dueAt ?? null,
            id: `test-task-${id}`,
            notes: "",
            orgId: payload.orgId ?? "root",
            priority: payload.priority,
            startedAt: null,
            tag: payload.tag,
            title: payload.title,
          };

          yield* Ref.update(tasks, Arr.prepend(task));

          return task;
        }),
        "tasks.delete": ({ id }) =>
          change(id, (task) => task).pipe(
            Effect.andThen(
              Ref.update(
                tasks,
                Arr.filter((task) => task.id !== id)
              )
            )
          ),
        "tasks.list": ({ orgId }) =>
          requireTenant(workspaces).pipe(
            Effect.andThen(Ref.get(tasks)),
            Effect.map(
              Arr.filter((task) => orgId === undefined || task.orgId === orgId)
            )
          ),
        "tasks.toggle": ({ id }) =>
          change(id, (task) => ({ ...task, done: !task.done })),
        "tasks.update": Effect.fn("testApi.update")(function* update({
          id,
          stage,
          ...fields
        }) {
          const now = yield* DateTime.now;

          return yield* change(id, (task) => {
            const progress =
              stage === undefined
                ? { done: task.done, startedAt: task.startedAt }
                : applyStage(task, stage, now);

            return { ...task, ...fields, ...progress };
          });
        }),
      };
    })
  );

export const testAlertHandlers = AlertsRpc.toLayer(
  Effect.succeed({
    "alerts.get": () =>
      Effect.succeed({
        counts: { invoices: 0, invites: 0, openTasks: 0 },
        items: [],
        prefs: { invoices: true, invites: true, tasksDue: true },
      }),
    "alerts.setPrefs": () =>
      Effect.succeed({ invoices: true, invites: true, tasksDue: true }),
  })
);

export const testProjectHandlers = (projects: readonly ProjectSummary[] = []) =>
  ProjectsRpc.toLayer(
    Effect.succeed({
      "projects.archive": ({ id }) =>
        new NotFound({ id, resourceType: "Project" }),
      "projects.create": () =>
        new NotFound({ id: "root", resourceType: "Org" }),
      "projects.list": () => Effect.succeed(projects),
      "projects.update": ({ id }) =>
        new NotFound({ id, resourceType: "Project" }),
    })
  );

export const testTasksHttp = (
  seed: readonly Task[] = [],
  workspaces: readonly WorkspaceSummary[] = [],
  garbleRpcReply?: (body: string) => boolean,
  projects: readonly ProjectSummary[] = []
) =>
  testApiHttp({
    garbleRpcReply,
    rpc: RpcServer.layerHttp({
      group: TasksRpc.merge(AlertsRpc, ProjectsRpc),
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(testTaskHandlers(seed, workspaces)),
      Layer.provide(testAlertHandlers),
      Layer.provide(testProjectHandlers(projects))
    ),
    workspaces,
  });
