import { DatabaseError, TaskNotFound, TaskSchema } from "@ns-effect-ui/domain";
import type { Priority, ScopeFilter, Task } from "@ns-effect-ui/domain";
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
    scope: ScopeFilter
  ) => Effect.Effect<readonly Task[], DatabaseError>;
  readonly toggleTask: (
    ownerId: string,
    id: string
  ) => Effect.Effect<Task, TaskNotFound | DatabaseError>;
  readonly toggleLocked: (
    before: readonly { id: string }[],
    scope: ScopeFilter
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
        done: tasks.done,
        dueAt: tasks.dueAt,
        id: tasks.id,
        priority: tasks.priority,
        tag: tasks.tag,
        title: tasks.title,
      };

      type TaskRow = Pick<
        typeof tasks.$inferSelect,
        "done" | "dueAt" | "id" | "priority" | "tag" | "title"
      >;

      const decodeTasks = (rows: readonly TaskRow[]) =>
        Schema.decodeUnknownEffect(Schema.Array(TaskSchema))(
          Arr.map(rows, (row) => ({
            ...row,
            dueAt: row.dueAt === null ? null : DateTime.makeUnsafe(row.dueAt),
          }))
        );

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
        scope: ScopeFilter
      ) {
        const rows = yield* db
          .select(taskColumns)
          .from(tasks)
          .where(scopeWhere(tasks, scope))
          .orderBy(desc(tasks.createdAt), asc(tasks.id));

        return yield* decodeTasks(rows);
      }, Effect.mapError(toDatabaseError));

      const createTask = Effect.fn("db.createTask")(function* createTask(
        ownerId: string,
        input: {
          readonly dueAt?: DateTime.Utc | null;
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
          done: false,
          dueAt: input.dueAt ?? null,
          id: yield* random.uuidV7(),
          priority: input.priority,
          tag: input.tag,
          title: input.title,
        };

        yield* db
          .insert(tasks)
          .values({
            done: task.done,
            dueAt:
              task.dueAt === null || task.dueAt === undefined
                ? null
                : DateTime.toDateUtc(task.dueAt),
            id: task.id,
            ledgerPath: input.ledgerPath,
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
      });
    })
  );
}
