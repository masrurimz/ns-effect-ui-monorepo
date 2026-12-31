import { Access } from "@ns-effect-ui/contracts";
import { AccessRepo, Database, TasksRepo } from "@ns-effect-ui/db";
import type {
  NotFound,
  Priority,
  Task,
  UpdateTask,
} from "@ns-effect-ui/domain";
import {
  CurrentUser,
  DatabaseError,
  defaultPlace,
  Forbidden,
  model,
  TaskNotFound,
  TaskSchema,
} from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

const annotateAccess = (
  access: Access["Service"],
  tasks: readonly Task[]
): Effect.Effect<readonly Task[], DatabaseError, CurrentSubject> =>
  Effect.gen(function* annotate() {
    if (tasks.length === 0) {
      return tasks;
    }

    const items = Arr.flatMap(tasks, (task) => [
      {
        action: "task.update" as const,
        ref: { id: task.id, type: "Task" as const },
      },
      {
        action: "task.delete" as const,
        ref: { id: task.id, type: "Task" as const },
      },
    ]);

    const decisions = yield* access.allowed(items);

    const byAction = new Map<string, boolean>();

    for (const [item, decision] of Arr.zip(items, decisions)) {
      byAction.set(`${item.action}:${item.ref.id}`, decision.allowed);
    }

    return Arr.map(tasks, (task) => ({
      ...task,
      canDelete: byAction.get(`task.delete:${task.id}`) ?? false,
      canEdit: byAction.get(`task.update:${task.id}`) ?? false,
    }));
  }).pipe(Effect.catchTag("DatabaseError", dieDatabaseError));

export const listHandler = Effect.fn("tasks.list")(
  function* listHandler(input?: { readonly orgId?: string }) {
    const access = yield* Access;
    const db = yield* Database;
    const repo = yield* TasksRepo;
    const { tenantId } = yield* CurrentSubject;

    return yield* db
      .withTenant(
        tenantId,
        Effect.gen(function* listScoped() {
          const tasks = yield* repo.listScoped(
            yield* access.filter("task.read"),
            input?.orgId
          );

          return yield* annotateAccess(access, tasks);
        })
      )
      .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));
  }
);

export const createHandler = Effect.fn("tasks.create")(
  function* createHandler(input: {
    readonly dueAt?: DateTime.Utc | null;
    readonly title: string;
    readonly orgId?: string;
    readonly tag: string;
    readonly priority: Priority;
  }) {
    const operation = Effect.gen(function* createInPersonalOrg() {
      const access = yield* Access;
      const accessRepo = yield* AccessRepo;
      const db = yield* Database;
      const repo = yield* TasksRepo;
      const subject = yield* CurrentUser;

      const { tenantId } = yield* CurrentSubject;

      const targetOrgId =
        input.orgId ??
        (yield* db.withTenant(
          tenantId,
          Effect.gen(function* resolveDefaultPlace() {
            const members = yield* accessRepo.loadTenantMembers(subject.id);

            const seated = Arr.flatMap(members, (member) =>
              member.tenantId === tenantId && member.orgId !== null
                ? [{ orgId: member.orgId, roleKey: member.roleKey ?? "" }]
                : []
            );

            const facts = yield* accessRepo.loadFacts(
              Arr.map(seated, (seat) => ({ id: seat.orgId, type: "Org" }))
            );

            const place = defaultPlace(
              Arr.flatMap(seated, (seat) =>
                Arr.map(
                  Arr.filter(
                    facts,
                    (fact) => fact.id === seat.orgId && fact.type === "Org"
                  ),
                  (fact) => {
                    const ledgerPlacement = Option.getOrUndefined(
                      Arr.findFirst(
                        fact.placements,
                        (placement) => placement.hierarchy === "ledger"
                      )
                    );

                    return {
                      ledgerPath: ledgerPlacement?.path ?? null,
                      orgId: seat.orgId,
                      roleKey: seat.roleKey,
                    };
                  }
                )
              )
            );

            return place?.orgId ?? null;
          })
        ));

      if (targetOrgId === null) {
        return yield* new Forbidden({
          decisionId: "task.create",
          message: "no seat in this workspace",
          rules: ["org:no-seat"],
        });
      }

      const [projectFact] = yield* db.withTenant(
        tenantId,
        accessRepo.loadFacts([{ id: targetOrgId, type: "Project" }])
      );

      if (projectFact !== undefined) {
        yield* access.require("project.read", {
          id: targetOrgId,
          type: "Project",
        });
      }

      const { hierarchy } = model.config.actions["task.create"];

      return yield* access.write(
        "task.create",
        { hierarchy, id: targetOrgId, type: "Org" },
        undefined,
        input,
        (resource, payload) =>
          Effect.gen(function* createOnOrg() {
            const placement = Option.getOrUndefined(
              Arr.findFirst(
                resource.placements,
                (item) => item.hierarchy === hierarchy
              )
            );

            if (placement === undefined) {
              return yield* new DatabaseError({
                cause: new Error("task create hierarchy missing"),
              });
            }

            const created = yield* repo.createTask(subject.id, {
              ...payload,
              ledgerPath: placement.path,
              orgId: resource.id,
            });

            const [annotated] = yield* annotateAccess(access, [created]);

            if (annotated === undefined) {
              return yield* new DatabaseError({
                cause: new Error("created task missing after insert"),
              });
            }

            return annotated;
          })
      );
    });

    return yield* operation.pipe(
      Effect.catchTags({
        DatabaseError: dieDatabaseError,
        NotFound: (error: NotFound) => new TaskNotFound({ id: error.id }),
      })
    );
  }
);

export const updateHandler = Effect.fn("tasks.update")(
  function* updateHandler(input: UpdateTask) {
    const access = yield* Access;
    const repo = yield* TasksRepo;
    const scope = yield* access.filter("task.update");

    yield* access
      .require("task.read", { id: input.id, type: "Task" })
      .pipe(
        Effect.catchTag(
          "NotFound",
          (error) => new TaskNotFound({ id: error.id })
        )
      );

    const changed = yield* access.writeMany(
      "task.update",
      { ids: [input.id] },
      undefined,
      input,
      (before, payload) => repo.updateLocked(before, scope, payload)
    );

    const [first] = changed;

    if (first === undefined) {
      return yield* new TaskNotFound({ id: input.id });
    }

    const parsed = yield* Schema.decodeUnknownEffect(TaskSchema)(
      first.after
    ).pipe(Effect.orDie);

    const [annotated] = yield* annotateAccess(access, [parsed]);

    return annotated ?? parsed;
  },
  Effect.catchTag("DatabaseError", Effect.die)
);

export const toggleHandler = Effect.fn("tasks.toggle")(
  function* toggleHandler(id: string) {
    const access = yield* Access;
    const repo = yield* TasksRepo;
    const scope = yield* access.filter("task.toggle");

    yield* access
      .require("task.read", { id, type: "Task" })
      .pipe(
        Effect.catchTag(
          "NotFound",
          (error) => new TaskNotFound({ id: error.id })
        )
      );

    const changed = yield* access.writeMany(
      "task.toggle",
      { ids: [id] },
      undefined,
      {},
      (before) => repo.toggleLocked(before, scope)
    );

    const [first] = changed;

    if (first === undefined) {
      return yield* new Forbidden({
        decisionId: "task.toggle",
        message: "Forbidden",
        rules: [`task:${id}`],
      });
    }

    const parsed = yield* Schema.decodeUnknownEffect(TaskSchema)(
      first.after
    ).pipe(Effect.orDie);

    const [annotated] = yield* annotateAccess(access, [parsed]);

    return annotated ?? parsed;
  },
  Effect.catchTag("DatabaseError", Effect.die)
);

export const deleteHandler = Effect.fn("tasks.delete")(
  function* deleteHandler(id: string) {
    const access = yield* Access;
    const repo = yield* TasksRepo;
    const scope = yield* access.filter("task.delete");

    yield* access
      .require("task.read", { id, type: "Task" })
      .pipe(
        Effect.catchTag(
          "NotFound",
          (error) => new TaskNotFound({ id: error.id })
        )
      );

    const changed = yield* access.writeMany(
      "task.delete",
      { ids: [id] },
      undefined,
      {},
      (before) => repo.deleteLocked(before, scope)
    );

    if (changed.length === 0) {
      return yield* new Forbidden({
        decisionId: "task.delete",
        message: "Forbidden",
        rules: [`task:${id}`],
      });
    }

    return yield* Effect.void;
  },
  Effect.catchTag("DatabaseError", Effect.die)
);
