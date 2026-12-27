import * as Schema from "effect/Schema";

export const PrioritySchema = Schema.Literals(["high", "normal", "low"]);

export type Priority = typeof PrioritySchema.Type;

export const TaskSchema = Schema.Struct({
  done: Schema.Boolean,
  dueAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc)),
  id: Schema.String,
  priority: PrioritySchema,
  tag: Schema.String,
  title: Schema.String,
});

export type Task = typeof TaskSchema.Type;

export const initialTasks: readonly Task[] = [
  {
    done: true,
    id: "t-1",
    priority: "high",
    tag: "Core",
    title: "Wire Effect UI Renderer.Host to MasonKit",
  },
  {
    done: true,
    id: "t-2",
    priority: "high",
    tag: "Layout",
    title: "Share CSS Grid & Tailwind v4 across Web and iOS",
  },
  {
    done: false,
    id: "t-3",
    priority: "normal",
    tag: "Overlay",
    title: "Present <dialog> natively via showModal",
  },
  {
    done: false,
    id: "t-4",
    priority: "normal",
    tag: "Platform",
    title: "Trigger native Haptics through Effect Layers",
  },
  {
    done: false,
    id: "t-5",
    priority: "low",
    tag: "Testing",
    title: "Run portable HtmlScene tests in Node Vitest",
  },
];
