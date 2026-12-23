import { Schema } from "effect";

export const Target = Schema.Struct({
  label: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
});

export const Step = Schema.Union([
  Schema.Struct({ do: Schema.Literal("goto"), path: Schema.String }),
  Schema.Struct({ do: Schema.Literal("reload") }),
  Schema.Struct({ do: Schema.Literal("back") }),
  Schema.Struct({ do: Schema.Literal("dismiss") }),
  Schema.Struct({ do: Schema.Literal("foreground") }),
  Schema.Struct({ do: Schema.Literal("expectComposerDialog") }),
  Schema.Struct({ do: Schema.Literal("url"), path: Schema.String }),
  Schema.Struct({ ...Target.fields, do: Schema.Literal("click") }),
  Schema.Struct({
    ...Target.fields,
    do: Schema.Literal("fill"),
    value: Schema.String,
  }),
  Schema.Struct({
    ...Target.fields,
    do: Schema.Literal("expect"),
    gone: Schema.optional(Schema.Boolean),
    has: Schema.optional(Schema.String),
  }),
  Schema.Struct({ ...Target.fields, do: Schema.Literal("expectFullWidth") }),
  Schema.Struct({
    ...Target.fields,
    do: Schema.Literal("expectMinHeight"),
    dp: Schema.Number,
  }),
  Schema.Struct({ ...Target.fields, do: Schema.Literal("expectThumbInside") }),
  Schema.Struct({ ...Target.fields, do: Schema.Literal("expectCentered") }),
  Schema.Struct({ do: Schema.Literal("expectCalendarColumns") }),
  Schema.Struct({
    do: Schema.Literal("sql"),
    equals: Schema.String,
    query: Schema.String,
  }),
  Schema.Struct({ do: Schema.Literal("shot"), name: Schema.String }),
]);

export type TargetValue = typeof Target.Type;

export type StepValue = typeof Step.Type;

export interface RunPorts {
  readonly apiPort: number;
  readonly webPort: number;
}

export interface Driver {
  readonly back: () => Promise<string>;
  readonly dismiss: () => Promise<string>;
  readonly foreground: () => Promise<string>;
  readonly expectComposerDialog: () => Promise<string>;
  readonly url: (path: string) => Promise<string>;
  readonly goto: (path: string) => Promise<void>;
  readonly reload: () => Promise<void>;
  readonly click: (target: TargetValue) => Promise<void>;
  readonly fill: (target: TargetValue, value: string) => Promise<void>;
  readonly expect: (
    target: TargetValue,
    has: string | undefined
  ) => Promise<string>;
  readonly expectGone: (target: TargetValue) => Promise<void>;
  readonly expectFullWidth: (target: TargetValue) => Promise<string>;
  readonly expectMinHeight: (
    target: TargetValue,
    dp: number
  ) => Promise<string>;
  readonly expectThumbInside: (target: TargetValue) => Promise<string>;
  readonly expectCentered: (target: TargetValue) => Promise<string>;
  readonly expectCalendarColumns: () => Promise<string>;
  readonly shot: (file: string) => Promise<void>;
  readonly errors: () => Promise<readonly string[]>;
  readonly close: () => Promise<void>;
}
