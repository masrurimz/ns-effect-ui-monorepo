import { Data, Match, Predicate, Result } from "effect";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";

export type OperandSource = "resource" | "subject" | "context" | "value";

export type ScalarConditionValue =
  | string
  | number
  | boolean
  | null
  | Date
  | undefined;

export interface ConditionRecord {
  readonly [key: string]: ConditionValue | readonly ConditionValue[];
}

export type ConditionValue =
  | ScalarConditionValue
  | readonly ConditionValue[]
  | ConditionRecord;

export const ConditionValueSchema: Schema.Codec<ConditionValue> =
  Schema.suspend(() =>
    Schema.Union([
      Schema.String,
      Schema.Finite,
      Schema.Boolean,
      Schema.Null,
      Schema.Date,
      Schema.Undefined,
      Schema.Array(ConditionValueSchema),
      Schema.Record(
        Schema.String,
        Schema.Union([ConditionValueSchema, Schema.Array(ConditionValueSchema)])
      ),
    ])
  );

export const FactsSchema = Schema.Record(Schema.String, ConditionValueSchema);

const ResourceOperandSchema = Schema.TaggedStruct("resource", {
  field: Schema.String,
});

const SubjectOperandSchema = Schema.TaggedStruct("subject", {
  field: Schema.String,
});

const ContextOperandSchema = Schema.TaggedStruct("context", {
  field: Schema.String,
});

const ValueOperandSchema = Schema.TaggedStruct("value", {
  value: Schema.Union([
    ConditionValueSchema,
    Schema.Array(ConditionValueSchema),
  ]),
});

export const OperandSchema = Schema.Union([
  ResourceOperandSchema,
  SubjectOperandSchema,
  ContextOperandSchema,
  ValueOperandSchema,
]).pipe(Schema.toTaggedUnion("_tag"));

const EqConditionSchema = Schema.TaggedStruct("eq", {
  left: OperandSchema,
  right: OperandSchema,
});

const NeqConditionSchema = Schema.TaggedStruct("neq", {
  left: OperandSchema,
  right: OperandSchema,
});

const InConditionSchema = Schema.TaggedStruct("in", {
  left: OperandSchema,
  right: OperandSchema,
});

export type Operand = typeof OperandSchema.Type;

export type Condition =
  | { readonly _tag: "eq"; readonly left: Operand; readonly right: Operand }
  | { readonly _tag: "neq"; readonly left: Operand; readonly right: Operand }
  | { readonly _tag: "in"; readonly left: Operand; readonly right: Operand }
  | { readonly _tag: "and"; readonly conditions: readonly Condition[] }
  | { readonly _tag: "or"; readonly conditions: readonly Condition[] }
  | { readonly _tag: "not"; readonly condition: Condition };

const ConditionCase = Data.taggedEnum<Condition>();

export const ConditionSchema: Schema.Codec<Condition> = Schema.suspend(() =>
  Schema.Union([
    EqConditionSchema,
    NeqConditionSchema,
    InConditionSchema,
    Schema.TaggedStruct("and", { conditions: Schema.Array(ConditionSchema) }),
    Schema.TaggedStruct("or", { conditions: Schema.Array(ConditionSchema) }),
    Schema.TaggedStruct("not", { condition: ConditionSchema }),
  ])
);

export const ForbidSchema = Schema.Struct({
  actions: Schema.Array(Schema.String),
  condition: ConditionSchema,
  name: Schema.String,
});

export type Forbid = typeof ForbidSchema.Type;

export type ConditionInput = Condition | ConditionBuilder;

export interface ConditionBuilder {
  readonly condition: Condition;
  and: (...conditions: readonly ConditionInput[]) => ConditionBuilder;
  or: (...conditions: readonly ConditionInput[]) => ConditionBuilder;
  not: () => ConditionBuilder;
}

export interface OperandBuilder {
  readonly operand: Operand;
  eq: (value: ConditionValue | OperandBuilder) => ConditionBuilder;
  neq: (value: ConditionValue | OperandBuilder) => ConditionBuilder;
  in: (values: readonly ConditionValue[]) => ConditionBuilder;
}

export const toCondition = (input: ConditionInput): Condition =>
  "_tag" in input ? input : input.condition;

export const isConditionRecord = (
  value: ConditionValue | readonly ConditionValue[] | OperandBuilder
): value is Readonly<
  Record<string, ConditionValue | readonly ConditionValue[]>
> =>
  Predicate.isObject(value) && !Predicate.isDate(value) && !Arr.isArray(value);

const isValueList = (
  value: ConditionValue | readonly ConditionValue[]
): value is readonly ConditionValue[] => Arr.isArray(value);

const isOperand = Schema.is(OperandSchema);

const isOperandBuilder = (
  value: ConditionValue | readonly ConditionValue[] | OperandBuilder
): value is OperandBuilder =>
  Predicate.hasProperty(value, "operand") && isOperand(value.operand);

const toOperand = (
  value: ConditionValue | readonly ConditionValue[] | OperandBuilder
): Operand => {
  if (isOperandBuilder(value)) {
    return value.operand;
  }

  if (isOperand(value)) {
    return value;
  }

  return ValueOperandSchema.make({ value });
};

const makeConditionBuilder = (condition: Condition): ConditionBuilder => ({
  and: (...conditions) =>
    makeConditionBuilder(
      ConditionCase.and({
        conditions: [condition, ...Arr.map(conditions, toCondition)],
      })
    ),
  condition,
  not: () => makeConditionBuilder(ConditionCase.not({ condition })),
  or: (...conditions) =>
    makeConditionBuilder(
      ConditionCase.or({
        conditions: [condition, ...Arr.map(conditions, toCondition)],
      })
    ),
});

const makeOperandBuilder = (operand: Operand): OperandBuilder => ({
  eq: (value) =>
    makeConditionBuilder(
      EqConditionSchema.make({
        left: operand,
        right: toOperand(value),
      })
    ),
  in: (values) =>
    makeConditionBuilder(
      InConditionSchema.make({
        left: operand,
        right: ValueOperandSchema.make({ value: values }),
      })
    ),
  neq: (value) =>
    makeConditionBuilder(
      NeqConditionSchema.make({
        left: operand,
        right: toOperand(value),
      })
    ),
  operand,
});

export const resource = (field: string): OperandBuilder =>
  makeOperandBuilder(ResourceOperandSchema.make({ field }));

export const subject = (field: string): OperandBuilder =>
  makeOperandBuilder(SubjectOperandSchema.make({ field }));

export const context = (field: string): OperandBuilder =>
  makeOperandBuilder(ContextOperandSchema.make({ field }));

export const and = (
  ...conditions: readonly ConditionInput[]
): ConditionBuilder =>
  makeConditionBuilder(
    ConditionCase.and({
      conditions: Arr.map(conditions, toCondition),
    })
  );

export const or = (
  ...conditions: readonly ConditionInput[]
): ConditionBuilder =>
  makeConditionBuilder(
    ConditionCase.or({
      conditions: Arr.map(conditions, toCondition),
    })
  );

export const not = (condition: ConditionInput): ConditionBuilder =>
  makeConditionBuilder(
    ConditionCase.not({ condition: toCondition(condition) })
  );

const encodeUnknownJson = Schema.encodeUnknownResult(
  Schema.fromJsonString(Schema.Unknown)
);

const valuesEqual = (
  left: ConditionValue | readonly ConditionValue[],
  right: ConditionValue | readonly ConditionValue[]
): boolean => {
  if (Object.is(left, right)) {
    return true;
  }

  if (left instanceof Date && right instanceof Date) {
    return left.getTime() === right.getTime();
  }

  if (isValueList(left) && isValueList(right)) {
    return (
      left.length === right.length &&
      Arr.every(left, (item, index) => valuesEqual(item, right[index]))
    );
  }

  if (isConditionRecord(left) && isConditionRecord(right)) {
    const leftJson = encodeUnknownJson(left);
    const rightJson = encodeUnknownJson(right);

    return (
      Result.isSuccess(leftJson) &&
      Result.isSuccess(rightJson) &&
      leftJson.success === rightJson.success
    );
  }

  return false;
};

export const ConditionValuesSchema = Schema.Struct({
  context: ConditionValueSchema,
  resource: FactsSchema,
  subject: Schema.Record(Schema.String, ConditionValueSchema),
});

export type ConditionValues = typeof ConditionValuesSchema.Type;

const resolveOperand = (
  operand: Operand,
  values: ConditionValues
): ConditionValue | readonly ConditionValue[] =>
  Match.valueTags(operand, {
    context: (node) =>
      isConditionRecord(values.context)
        ? values.context[node.field]
        : undefined,
    resource: (node) => values.resource[node.field],
    subject: (node) => values.subject[node.field],
    value: (node) => node.value,
  });

const compare = (
  node: Extract<Condition, { readonly _tag: "eq" | "neq" | "in" }>,
  values: ConditionValues,
  op: "eq" | "neq" | "in"
): boolean => {
  const left = resolveOperand(node.left, values);
  const right = resolveOperand(node.right, values);

  if (left === undefined) {
    return false;
  }

  if (op === "in") {
    return isValueList(right)
      ? Arr.some(right, (item) => valuesEqual(left, item))
      : false;
  }

  if (right === undefined) {
    return false;
  }

  return op === "eq" ? valuesEqual(left, right) : !valuesEqual(left, right);
};

export const evaluateCondition = (
  condition: Condition,
  values: ConditionValues
): boolean =>
  Match.valueTags(condition, {
    and: (node) =>
      Arr.every(node.conditions, (item) => evaluateCondition(item, values)),
    eq: (node) => compare(node, values, "eq"),
    in: (node) => compare(node, values, "in"),
    neq: (node) => compare(node, values, "neq"),
    not: (node) => !evaluateCondition(node.condition, values),
    or: (node) =>
      Arr.some(node.conditions, (item) => evaluateCondition(item, values)),
  });
