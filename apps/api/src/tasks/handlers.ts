import { Access } from "@ns-effect-ui/contracts";
import { AccessRepo, Database, TasksRepo } from "@ns-effect-ui/db";
import type { NotFound, Priority } from "@ns-effect-ui/domain";
import {
  CurrentUser,
  DatabaseError,
  Forbidden,
  model,
  roleRank,
  TaskNotFound,
  TaskSchema,
} from "@ns-effect-ui/domain";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import { CurrentSubject } from "../access/current-subject.ts";

const dieDatabaseError = (error: DatabaseError) => Effect.die(error);

export const listHandler = Effect.fn("tasks.list")(function* listHandler() {
  const access = yield* Access;
  const db = yield* Database;
  const repo = yield* TasksRepo;
  const { tenantId } = yield* CurrentSubject;

  return yield* db
    .withTenant(
      tenantId,
      Effect.gen(function* listScoped() {
        return yield* repo.listScoped(yield* access.filter("task.read"));
      })
    )
    .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));
});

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
      const repo = yield* TasksRepo;
      const subject = yield* CurrentUser;

      const members =
        input.orgId === undefined
          ? yield* accessRepo.loadTenantMembers(subject.id)
          : [];

      const { tenantId } = yield* CurrentSubject;

      const [strongest] = Arr.sort(
        Arr.filter(members, (member) => member.tenantId === tenantId),
        Order.combine(
          Order.mapInput(Order.Number, (member: (typeof members)[number]) =>
            roleRank(member.roleKey ?? "")
          ),
          Order.mapInput(
            Order.make<string>((a, b) => Str.localeCompare(b)(a)),
            (member: (typeof members)[number]) => member.orgId ?? ""
          )
        )
      );

      const targetOrgId = input.orgId ?? strongest?.orgId ?? null;

      if (targetOrgId === null) {
        return yield* new Forbidden({
          decisionId: "task.create",
          message: "no seat in this workspace",
          rules: ["org:no-seat"],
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

            return yield* repo.createTask(subject.id, {
              ...payload,
              ledgerPath: placement.path,
              orgId: resource.id,
            });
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

export const toggleHandler = Effect.fn("tasks.toggle")(function* toggleHandler(
  id: string
) {
  const access = yield* Access;
  const repo = yield* TasksRepo;
  const scope = yield* access.filter("task.toggle");

  const changed = yield* access
    .writeMany("task.toggle", { ids: [id] }, undefined, {}, (before) =>
      repo.toggleLocked(before, scope)
    )
    .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));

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
  ).pipe(
    Effect.mapError((cause) => new DatabaseError({ cause })),
    Effect.catchTag("DatabaseError", dieDatabaseError)
  );

  return parsed;
});

export const deleteHandler = Effect.fn("tasks.delete")(function* deleteHandler(
  id: string
) {
  const access = yield* Access;
  const repo = yield* TasksRepo;
  const scope = yield* access.filter("task.delete");

  const changed = yield* access
    .writeMany("task.delete", { ids: [id] }, undefined, {}, (before) =>
      repo.deleteLocked(before, scope)
    )
    .pipe(Effect.catchTag("DatabaseError", dieDatabaseError));

  if (changed.length === 0) {
    return yield* new Forbidden({
      decisionId: "task.delete",
      message: "Forbidden",
      rules: [`task:${id}`],
    });
  }

  return yield* Effect.void;
});
