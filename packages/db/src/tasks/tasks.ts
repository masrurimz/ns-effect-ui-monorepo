import {
  applyStage,
  DatabaseError,
  stageOf,
  TaskNotFound,
  TaskSchema,
} from "@ns-effect-ui/domain";
import type {
  Priority,
  ScopeFilter,
  Task,
  UpdateTask,
} from "@ns-effect-ui/domain";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import * as Arr from "effect/Array";
import { SecureRandom } from "effect/crypto";

import { scopeWhere } from "../access/scope-where.ts";
import { Database, currentTenantId } from "../database.ts";
import { tasks } from "./schema.ts";

const toDatabaseError = (cause: unknown) => new DatabaseError({ cause });

export interface TasksRepoService {
  readonly createTask: (
    ownerId: string,
    input: {
      readonly dueAt?: DateTime.Utc | null;
      readonly notes?: string;
      readonly title: string;
      readonly tag: string;
      readonly priority: Priority;
      readonly orgId: string;
      readonly ledgerPath: string;
    }
  ) => Effect.Effect<Task, TaskNotFound | DatabaseError>;
  readonly deleteTask: (
    ownerId: string,
    id: string
  ) => Effect.Effect<void, TaskNotFound | DatabaseError>;
  readonly listTasks: (
    ownerId: string
  ) => Effect.Effect<readonly Task[], DatabaseError>;
  readonly listScoped: (
    scope: ScopeFilter,
    orgId?: string
  ) => Effect.Effect<readonly Task[], DatabaseError>;
  readonly toggleTask: (
    ownerId: string,
    id: string
  ) => Effect.Effect<Task, TaskNotFound | DatabaseError>;
  readonly toggleLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter
  ) => Effect.Effect<readonly { id: string; after: Task }[], DatabaseError>;
  readonly updateLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter,
    input: UpdateTask
  ) => Effect.Effect<readonly { id: string; after: Task }[], DatabaseError>;
  readonly deleteLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter
  ) => Effect.Effect<readonly { id: string; after: Task }[], DatabaseError>;
}

export class TasksRepo extends Context.Service<TasksRepo, TasksRepoService>()(
  "db/TasksRepo"
) {
  static readonly layer = Layer.effect(
    TasksRepo,
    Effect.gen(function* makeTasksRepo() {
      const db = yield* Database;
      const random = yield* SecureRandom.SecureRandom;

      const taskColumns = {
        createdAt: tasks.createdAt,
        done: tasks.done,
        dueAt: tasks.dueAt,
        id: tasks.id,
        notes: tasks.notes,
        orgId: tasks.orgId,
        priority: tasks.priority,
        startedAt: tasks.startedAt,
        tag: tasks.tag,
        title: tasks.title,
      };

      type TaskRow = Pick<
        typeof tasks.$inferSelect,
        | "createdAt"
        | "done"
        | "dueAt"
        | "id"
        | "notes"
        | "orgId"
        | "priority"
        | "startedAt"
        | "tag"
        | "title"
      >;

      const decodeTasks = (rows: readonly TaskRow[]) =>
        Schema.decodeUnknownEffect(Schema.Array(TaskSchema))(
          Arr.map(rows, (row) => ({
            canDelete: false,
            canEdit: false,
            createdAt: DateTime.makeUnsafe(row.createdAt),
            done: row.done,
            dueAt: row.dueAt === null ? null : DateTime.makeUnsafe(row.dueAt),
            id: row.id,
            notes: row.notes,
            orgId: row.orgId,
            priority: row.priority,
            startedAt:
              row.startedAt === null
                ? null
                : DateTime.makeUnsafe(row.startedAt),
            tag: row.tag,
            title: row.title,
          }))
        );

      const updateLocked = Effect.fn("db.updateLocked")(function* updateLocked(
        before: readonly { id: string }[],
        scope: ScopeFilter,
        input: UpdateTask
      ) {
        const ids = Arr.map(before, (item) => item.id);

        if (ids.length === 0) {
          return [];
        }

        const now = yield* DateTime.now;

        const rows = yield* db
          .select()
          .from(tasks)
          .where(and(inArray(tasks.id, ids), scopeWhere(tasks, scope)))
          .for("update");

        const changes = Arr.map(rows, (row) => {
          const startedAt =
            row.startedAt === null ? null : DateTime.makeUnsafe(row.startedAt);

          const stage = input.stage ?? stageOf({ done: row.done, startedAt });

          const transition = applyStage(
            { done: row.done, startedAt },
            stage,
            now
          );

          return {
            id: row.id,
            input,
            startedAt: transition.startedAt,
            transition,
          };
        });

        const updated: Task[] = [];

        for (const change of changes) {
          let dueAt: Date | null | undefined;

          if (change.input.dueAt === undefined) {
            dueAt = undefined;
          } else if (change.input.dueAt === null) {
            dueAt = null;
          } else {
            dueAt = DateTime.toDateUtc(change.input.dueAt);
          }

          const taskSet = {
            dueAt,
            done: change.transition.done,
            notes: change.input.notes ?? undefined,
            priority: change.input.priority ?? undefined,
            startedAt:
              change.startedAt === null
                ? null
                : DateTime.toDateUtc(change.startedAt),
            tag: change.input.tag ?? undefined,
            title: change.input.title ?? undefined,
            updatedAt: DateTime.toDateUtc(now),
          };

          const [row] = yield* db
            .update(tasks)
            .set(taskSet)
            .where(eq(tasks.id, change.id))
            .returning(taskColumns);

          if (row !== undefined) {
            const [decoded] = yield* decodeTasks([row]);

            if (decoded !== undefined) {
              updated.push(decoded);
            }
          }
        }

        return Arr.map(updated, (task) => ({ after: task, id: task.id }));
      }, Effect.mapError(toDatabaseError));

      const listTasks = Effect.fn("db.listTasks")(function* listTasks(
        ownerId: string
      ) {
        const rows = yield* db
          .select(taskColumns)
          .from(tasks)
          .where(eq(tasks.ownerId, ownerId))
          .orderBy(asc(tasks.createdAt), asc(tasks.id));

        return yield* decodeTasks(rows);
      }, Effect.mapError(toDatabaseError));

      const listScoped = Effect.fn("db.listScoped")(function* listScoped(
        scope: ScopeFilter,
        orgId?: string
      ) {
        const rows = yield* db
          .select(taskColumns)
          .from(tasks)
          .where(
            orgId === undefined
              ? scopeWhere(tasks, scope)
              : and(eq(tasks.orgId, orgId), scopeWhere(tasks, scope))
          )
          .orderBy(desc(tasks.createdAt), asc(tasks.id));

        return yield* decodeTasks(rows);
      }, Effect.mapError(toDatabaseError));

      const createTask = Effect.fn("db.createTask")(function* createTask(
        ownerId: string,
        input: {
          readonly dueAt?: DateTime.Utc | null;
          readonly notes?: string;
          readonly title: string;
          readonly tag: string;
          readonly priority: Priority;
          readonly orgId: string;
          readonly ledgerPath: string;
        }
      ) {
        const tenantId = yield* currentTenantId(db).pipe(
          Effect.mapError(toDatabaseError)
        );

        if (tenantId === undefined) {
          return yield* new DatabaseError({
            cause: new Error("tenant context missing"),
          });
        }

        const task: Task = {
          canDelete: false,
          canEdit: false,
          createdAt: yield* DateTime.now,
          done: false,
          dueAt: input.dueAt ?? null,
          id: yield* random.uuidV7(),
          notes: input.notes ?? "",
          orgId: input.orgId,
          priority: input.priority,
          startedAt: null,
          tag: input.tag,
          title: input.title,
        };

        yield* db
          .insert(tasks)
          .values({
            createdAt: DateTime.toDateUtc(task.createdAt),
            done: task.done,
            dueAt:
              task.dueAt === null || task.dueAt === undefined
                ? null
                : DateTime.toDateUtc(task.dueAt),
            id: task.id,
            ledgerPath: input.ledgerPath,
            notes: task.notes,
            orgId: input.orgId,
            ownerId,
            priority: task.priority,
            tag: task.tag,
            tenantId,
            title: task.title,
          })
          .pipe(Effect.mapError(toDatabaseError));

        return task;
      });

      const toggleTask = Effect.fn("db.toggleTask")(function* toggleTask(
        ownerId: string,
        id: string
      ) {
        const rows = yield* db
          .update(tasks)
          .set({ done: sql`NOT ${tasks.done}`, updatedAt: sql`NOW()` })
          .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
          .returning(taskColumns)
          .pipe(Effect.mapError(toDatabaseError));

        const [task] = yield* decodeTasks(rows).pipe(
          Effect.mapError(toDatabaseError)
        );

        if (task === undefined) {
          return yield* new TaskNotFound({ id });
        }

        return task;
      });

      const deleteTask = Effect.fn("db.deleteTask")(function* deleteTask(
        ownerId: string,
        id: string
      ) {
        const rows = yield* db
          .delete(tasks)
          .where(and(eq(tasks.id, id), eq(tasks.ownerId, ownerId)))
          .returning({ id: tasks.id })
          .pipe(Effect.mapError(toDatabaseError));

        if (rows.length === 0) {
          return yield* new TaskNotFound({ id });
        }

        return yield* Effect.void;
      });

      const toggleLocked = Effect.fn("db.toggleLocked")(function* toggleLocked(
        before: readonly { id: string }[],
        scope: ScopeFilter
      ) {
        const ids = Arr.map(before, (item) => item.id);

        if (ids.length === 0) {
          return [];
        }

        const rows = yield* db
          .update(tasks)
          .set({ done: sql`NOT ${tasks.done}`, updatedAt: sql`NOW()` })
          .where(and(inArray(tasks.id, ids), scopeWhere(tasks, scope)))
          .returning(taskColumns);

        const decoded = yield* decodeTasks(rows);

        return Arr.map(decoded, (task) => ({ after: task, id: task.id }));
      }, Effect.mapError(toDatabaseError));

      const deleteLocked = Effect.fn("db.deleteLocked")(function* deleteLocked(
        before: readonly { id: string }[],
        scope: ScopeFilter
      ) {
        const ids = Arr.map(before, (item) => item.id);

        if (ids.length === 0) {
          return [];
        }

        const rows = yield* db
          .delete(tasks)
          .where(and(inArray(tasks.id, ids), scopeWhere(tasks, scope)))
          .returning(taskColumns);

        const decoded = yield* decodeTasks(rows);

        return Arr.map(decoded, (task) => ({ after: task, id: task.id }));
      }, Effect.mapError(toDatabaseError));

      return TasksRepo.of({
        createTask,
        deleteLocked,
        deleteTask,
        listScoped,
        listTasks,
        toggleLocked,
        toggleTask,
        updateLocked,
      });
    })
  );
}
