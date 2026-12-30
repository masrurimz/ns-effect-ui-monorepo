import { ProjectsRpc, TeamRpc, TasksRpc } from "@ns-effect-ui/contracts";
import type { ProjectSummary, Task, TeamView } from "@ns-effect-ui/domain";
import {
  Forbidden,
  NotFound,
  TaskNotFound,
  applyStage,
} from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import { FetchHttpClient } from "effect/http";
import * as Layer from "effect/Layer";
import * as Num from "effect/Number";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import { RpcServer } from "effect/rpc";

import { ApiBaseUrl } from "../api/api-base-url.ts";
import { ApiClient } from "../api/api-client.ts";
import { TokenStore } from "../auth/token-store.ts";
import { testApiHttp } from "./test-api.ts";

export interface ProjectSeed {
  readonly can: ProjectSummary["can"];
  readonly doneTasks: number;
  readonly endsOn: string | null;
  readonly hue: ProjectSummary["hue"];
  readonly id: string;
  readonly invoicesWaiting: number;
  readonly name: string;
  readonly note: string;
  readonly startsOn: string | null;
  readonly totalTasks: number;
}

export const projectSeed = (
  overrides: Partial<ProjectSeed> = {}
): ProjectSeed => ({
  can: { archive: true, invite: true, money: true, update: true },
  doneTasks: 2,
  endsOn: "2027-03-01",
  hue: "violet",
  id: "p1",
  invoicesWaiting: 1,
  name: "Rumah Lestari",
  note: "House renovation",
  startsOn: "2026-12-01",
  totalTasks: 4,
  ...overrides,
});

export const taskSeed = (
  overrides: Partial<Task> & { readonly id: string; readonly title: string }
): Task => ({
  canDelete: true,
  canEdit: true,
  createdAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
  done: false,
  dueAt: null,
  notes: "",
  orgId: "p1",
  priority: "normal",
  startedAt: null,
  tag: "General",
  ...overrides,
});

export const teamSeed = (overrides: Partial<TeamView> = {}): TeamView => ({
  assignableRoles: ["officer", "member"],
  candidates: [
    { email: "new@example.com", name: "New Person", userId: "u-new" },
  ],
  members: [
    {
      inherited: false,
      name: "Sari Wulandari",
      roleKey: "chair",
      userId: "u-chair",
    },
    {
      inherited: true,
      name: "Bima Pratama",
      roleKey: "member",
      userId: "u-member",
    },
  ],
  myRoleKey: "chair",
  ...overrides,
});

export const projectTestApi = (input: {
  readonly failRemoveLastChair?: boolean;
  readonly failTasksList?: boolean;
  readonly failUpdateStage?: boolean;
  readonly projects?: readonly ProjectSeed[];
  readonly tasks?: readonly Task[];
  readonly team?: TeamView;
}) =>
  testApiHttp({
    rpc: RpcServer.layerHttp({
      group: ProjectsRpc,
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        ProjectsRpc.toLayer(
          Effect.gen(function* buildProjects() {
            const projects = yield* Ref.make([
              ...(input.projects ?? [projectSeed()]),
            ]);

            return {
              "projects.archive": ({ id }) =>
                Effect.gen(function* archive() {
                  yield* Ref.update(
                    projects,
                    Arr.filter((p) => p.id !== id)
                  );

                  return true;
                }),
              "projects.create": (payload) =>
                Effect.gen(function* create() {
                  const created: ProjectSeed = {
                    can: {
                      archive: true,
                      invite: true,
                      money: true,
                      update: true,
                    },
                    doneTasks: 0,
                    endsOn: payload.endsOn ?? null,
                    hue: payload.hue ?? null,
                    id: "p-new",
                    invoicesWaiting: 0,
                    name: payload.name,
                    note: payload.note,
                    startsOn: payload.startsOn ?? null,
                    totalTasks: 0,
                  };

                  yield* Ref.update(projects, Arr.prepend(created));

                  return created;
                }),
              "projects.list": () => Ref.get(projects),
              "projects.update": (payload) =>
                Effect.gen(function* update() {
                  const current = yield* Ref.get(projects);

                  const target = Option.getOrUndefined(
                    Arr.findFirst(current, (p) => p.id === payload.id)
                  );

                  if (target === undefined) {
                    return yield* new NotFound({
                      id: payload.id,
                      resourceType: "Project",
                    });
                  }

                  const updated: ProjectSeed = {
                    ...target,
                    endsOn: payload.endsOn ?? target.endsOn,
                    hue: payload.hue ?? target.hue,
                    name: payload.name ?? target.name,
                    note: payload.note ?? target.note,
                    startsOn: payload.startsOn ?? target.startsOn,
                  };

                  yield* Ref.update(
                    projects,
                    Arr.map((p) => (p.id === payload.id ? updated : p))
                  );

                  return updated;
                }),
            };
          })
        )
      )
    ),
  });

export const teamTestApi = (
  input: { readonly team?: TeamView; readonly failRemove?: boolean } = {}
) =>
  testApiHttp({
    rpc: RpcServer.layerHttp({
      group: TeamRpc,
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        TeamRpc.toLayer(
          Effect.gen(function* buildTeam() {
            const view = yield* Ref.make(input.team ?? teamSeed());

            return {
              "team.add": ({ roleKey, userId }) =>
                Effect.gen(function* add() {
                  yield* Ref.update(view, (current) => ({
                    ...current,
                    members: [
                      ...current.members,
                      { inherited: false, name: "New Person", roleKey, userId },
                    ],
                  }));

                  return true;
                }),
              "team.invite": () => Effect.succeed(true),
              "team.list": () => Ref.get(view),
              "team.remove": ({ userId }) =>
                input.failRemove === true
                  ? Effect.fail(
                      new Forbidden({
                        decisionId: "test",
                        message: "The project needs at least one chair",
                        rules: ["last_chair"],
                      })
                    )
                  : Effect.gen(function* remove() {
                      yield* Ref.update(view, (current) => ({
                        ...current,
                        members: Arr.filter(
                          current.members,
                          (m) => m.userId !== userId
                        ),
                      }));

                      return true;
                    }),
              "team.setRole": ({ roleKey, userId }) =>
                Effect.gen(function* setRole() {
                  yield* Ref.update(view, (current) => ({
                    ...current,
                    members: Arr.map(current.members, (m) =>
                      m.userId === userId ? { ...m, roleKey } : m
                    ),
                  }));

                  return true;
                }),
            };
          })
        )
      )
    ),
  });

export const tasksTestApi = (input: {
  readonly failUpdate?: boolean;
  readonly tasks?: readonly Task[];
}) =>
  testApiHttp({
    rpc: RpcServer.layerHttp({
      group: TasksRpc,
      path: "/rpc",
      protocol: "http",
    }).pipe(
      Layer.provide(
        TasksRpc.toLayer(
          Effect.gen(function* buildTasks() {
            const tasks = yield* Ref.make([...(input.tasks ?? [])]);
            const nextId = yield* Ref.make(100);

            return {
              "tasks.create": (payload) =>
                Effect.gen(function* create() {
                  const id = yield* Ref.getAndUpdate(nextId, Num.increment);

                  const created: Task = {
                    canDelete: true,
                    canEdit: true,
                    createdAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
                    done: false,
                    dueAt: payload.dueAt ?? null,
                    id: `task-${id}`,
                    notes: "",
                    orgId: payload.orgId ?? "p1",
                    priority: payload.priority,
                    startedAt: null,
                    tag: payload.tag,
                    title: payload.title,
                  };

                  yield* Ref.update(tasks, Arr.prepend(created));

                  return created;
                }),
              "tasks.delete": () => Effect.void,
              "tasks.list": ({ orgId }) =>
                Effect.map(Ref.get(tasks), (all) =>
                  Arr.filter(
                    all,
                    (task) => orgId === undefined || task.orgId === orgId
                  )
                ),
              "tasks.toggle": ({ id }) =>
                Effect.gen(function* toggle() {
                  const current = yield* Ref.get(tasks);

                  const target = Option.getOrUndefined(
                    Arr.findFirst(current, (t) => t.id === id)
                  );

                  if (target === undefined) {
                    return yield* new TaskNotFound({ id });
                  }

                  const updated = { ...target, done: !target.done };
                  yield* Ref.update(
                    tasks,
                    Arr.map((t) => (t.id === id ? updated : t))
                  );

                  return updated;
                }),
              "tasks.update": (payload) =>
                input.failUpdate === true
                  ? Effect.fail(
                      new Forbidden({
                        decisionId: "test",
                        message: "Refused",
                        rules: ["refused"],
                      })
                    )
                  : Effect.gen(function* update() {
                      const now = yield* DateTime.now;
                      const current = yield* Ref.get(tasks);

                      const target = Option.getOrUndefined(
                        Arr.findFirst(current, (t) => t.id === payload.id)
                      );

                      if (target === undefined) {
                        return yield* new TaskNotFound({ id: payload.id });
                      }

                      const progress =
                        payload.stage === undefined
                          ? { done: target.done, startedAt: target.startedAt }
                          : applyStage(target, payload.stage, now);

                      const updated: Task = {
                        ...target,
                        dueAt: payload.dueAt ?? target.dueAt ?? null,
                        notes: payload.notes ?? target.notes,
                        priority: payload.priority ?? target.priority,
                        tag: payload.tag ?? target.tag,
                        title: payload.title ?? target.title,
                        ...progress,
                      };

                      yield* Ref.update(
                        tasks,
                        Arr.map((t) => (t.id === payload.id ? updated : t))
                      );

                      return updated;
                    }),
            };
          })
        )
      )
    ),
  });

export const clientLayer = (api: Layer.Layer<never>) =>
  ApiClient.layer.pipe(
    Layer.provideMerge(TokenStore.layerMemory),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(api),
    Layer.provide(Layer.succeed(ApiBaseUrl, "http://api.test"))
  );
