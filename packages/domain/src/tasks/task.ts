import { DateTime } from "effect";
import * as Schema from "effect/Schema";

import { NameSchema, NoteSchema } from "../projects/project.ts";

export const PrioritySchema = Schema.Literals(["high", "normal", "low"]);

export type Priority = typeof PrioritySchema.Type;

export const TaskStageSchema = Schema.Literals(["todo", "doing", "done"]);

export type TaskStage = typeof TaskStageSchema.Type;

export const TaskSchema = Schema.Struct({
  canDelete: Schema.Boolean,
  canEdit: Schema.Boolean,
  createdAt: Schema.DateTimeUtc,
  done: Schema.Boolean,
  dueAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc)),
  id: Schema.String,
  notes: Schema.String,
  orgId: Schema.String,
  priority: PrioritySchema,
  startedAt: Schema.NullOr(Schema.DateTimeUtc),
  tag: Schema.String,
  title: Schema.String,
});

export const UpdateTaskSchema = Schema.Struct({
  dueAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc)),
  id: Schema.String,
  notes: Schema.optionalKey(NoteSchema),
  priority: Schema.optionalKey(PrioritySchema),
  stage: Schema.optionalKey(TaskStageSchema),
  tag: Schema.optionalKey(NameSchema),
  title: Schema.optionalKey(NameSchema),
});

export type UpdateTask = typeof UpdateTaskSchema.Type;

export type Task = typeof TaskSchema.Type;

export const stageOf = (task: Pick<Task, "done" | "startedAt">): TaskStage => {
  if (task.done) {
    return "done";
  }

  return task.startedAt === null ? "todo" : "doing";
};

export const applyStage = (
  current: Pick<Task, "done" | "startedAt">,
  stage: TaskStage,
  now: DateTime.Utc
): Pick<Task, "done" | "startedAt"> => {
  if (stage === "done") {
    return { done: true, startedAt: current.startedAt };
  }

  if (stage === "doing") {
    return { done: false, startedAt: current.startedAt ?? now };
  }

  return { done: false, startedAt: null };
};

const seedAt: DateTime.Utc = DateTime.makeUnsafe("2026-01-01T00:00:00Z");

export const initialTasks: readonly Task[] = [
  {
    canDelete: false,
    canEdit: false,
    createdAt: seedAt,
    done: true,
    id: "t-1",
    notes: "",
    orgId: "root",
    priority: "high",
    startedAt: null,
    tag: "Core",
    title: "Wire Effect UI Renderer.Host to MasonKit",
  },
  {
    canDelete: false,
    canEdit: false,
    createdAt: seedAt,
    done: true,
    id: "t-2",
    notes: "",
    orgId: "root",
    priority: "high",
    startedAt: null,
    tag: "Layout",
    title: "Share CSS Grid & Tailwind v4 across Web and iOS",
  },
  {
    canDelete: false,
    canEdit: false,
    createdAt: seedAt,
    done: false,
    id: "t-3",
    notes: "",
    orgId: "root",
    priority: "normal",
    startedAt: null,
    tag: "Overlay",
    title: "Present <dialog> natively via showModal",
  },
  {
    canDelete: false,
    canEdit: false,
    createdAt: seedAt,
    done: false,
    id: "t-4",
    notes: "",
    orgId: "root",
    priority: "normal",
    startedAt: null,
    tag: "Platform",
    title: "Trigger native Haptics through Effect Layers",
  },
  {
    canDelete: false,
    canEdit: false,
    createdAt: seedAt,
    done: false,
    id: "t-5",
    notes: "",
    orgId: "root",
    priority: "low",
    startedAt: null,
    tag: "Testing",
    title: "Run portable HtmlScene tests in Node Vitest",
  },
];
