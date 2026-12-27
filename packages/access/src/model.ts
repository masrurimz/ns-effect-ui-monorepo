import { HashSet, Option, Record } from "effect";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import type * as Schema from "effect/Schema";

import {
  context as contextOperand,
  resource as resourceOperand,
  subject as subjectOperand,
  toCondition,
} from "./condition.ts";
import type {
  ConditionInput,
  ConditionValue,
  Forbid,
  OperandBuilder,
} from "./condition.ts";
import {
  canDecision,
  checkDecisions,
  decide as decideWith,
  secondPassDecision,
} from "./decide.ts";
import type { Decision, DecideInput, ResourceValue } from "./decide.ts";
import { compileGrants } from "./grants.ts";
import type {
  CompiledGrants,
  Delegation,
  Grants,
  Override,
  Seat,
} from "./grants.ts";
import { filterGrants } from "./scope-filter.ts";
import type { ScopeFilter } from "./scope-filter.ts";
import type { Scope, Subject } from "./scope.ts";

export { ForbidSchema } from "./condition.ts";

export type { Forbid } from "./condition.ts";

export type ActionKind = "read" | "write" | "create";

export interface ResourceDef<
  Read extends string = string,
  Owner extends boolean = boolean,
  Facts extends readonly string[] = readonly string[],
> {
  readonly read: Read;
  readonly owner?: Owner;
  readonly facts?: Facts;
}

export interface ActionDef<
  On extends string = string,
  Kind extends ActionKind = ActionKind,
  ContextSchema extends Schema.ConstraintDecoder<ConditionValue> =
    Schema.ConstraintDecoder<ConditionValue>,
> {
  readonly on: On;
  readonly kind: Kind;
  readonly hierarchy: string;
  readonly allHierarchies?: boolean;
  readonly context?: ContextSchema;
}

export type HierarchyKinds = Readonly<
  Record<string, Readonly<Record<string, readonly string[]>>>
>;

export const validKindEdge = (
  hierarchies: HierarchyKinds,
  hierarchy: string,
  parent: string,
  child: string
): boolean => hierarchies[hierarchy]?.[child]?.includes(parent) ?? false;

export interface ModelConfig {
  readonly resources: Record<string, Readonly<ResourceDef>>;
  readonly actions: Record<string, Readonly<ActionDef>>;
  readonly subject?: Schema.Schema<unknown>;
  readonly ceiling: string;
  readonly locked?: readonly string[];
  readonly hierarchies?: HierarchyKinds;
}

export type ModelResources<C extends ModelConfig> = C["resources"];

export type ModelActions<C extends ModelConfig> = C["actions"];

export type ResourceName<C extends ModelConfig> = keyof ModelResources<C> &
  string;

export type ActionName<C extends ModelConfig> = keyof ModelActions<C> & string;

export type ActionDefFor<
  C extends ModelConfig,
  A extends ActionName<C>,
> = ModelActions<C>[A];

export type ActionResourceName<C extends ModelConfig, A extends ActionName<C>> =
  A extends ActionName<C>
    ? ActionDefFor<C, A> extends { readonly on: infer R extends string }
      ? R
      : never
    : never;

export type ActionKindFor<C extends ModelConfig, A extends ActionName<C>> =
  A extends ActionName<C>
    ? ActionDefFor<C, A> extends { readonly kind: infer K extends ActionKind }
      ? K
      : never
    : never;

export type ActionContextFor<C extends ModelConfig, A extends ActionName<C>> =
  A extends ActionName<C>
    ? ActionDefFor<C, A> extends { readonly context: infer S }
      ? S extends Schema.Schema<infer T>
        ? T
        : undefined
      : undefined
    : undefined;

export type ResourceDefFor<C extends ModelConfig, R extends ResourceName<C>> =
  R extends ResourceName<C> ? ModelResources<C>[R] : never;

export type ResourceFacts<C extends ModelConfig, R extends ResourceName<C>> =
  R extends ResourceName<C>
    ? ResourceDefFor<C, R> extends { readonly facts: infer F }
      ? F extends readonly (infer Fact extends string)[]
        ? Fact
        : never
      : never
    : never;

export type FactName<C extends ModelConfig> = {
  [R in ResourceName<C>]: ResourceFacts<C, R>;
}[ResourceName<C>];

export type SubjectFor<C extends ModelConfig> =
  C["subject"] extends Schema.Schema<infer T> ? T : { readonly id: string };

export type SubjectField<C extends ModelConfig> = keyof SubjectFor<C> & string;

export type ContextField<C extends ModelConfig, A extends ActionName<C>> =
  A extends ActionName<C>
    ? ActionContextFor<C, A> extends Readonly<Record<string, ConditionValue>>
      ? keyof ActionContextFor<C, A> & string
      : never
    : never;

export type ResourceOwner<C extends ModelConfig, R extends ResourceName<C>> =
  R extends ResourceName<C>
    ? ResourceDefFor<C, R> extends { readonly owner: true }
      ? true
      : false
    : false;

export type ScopeForAction<C extends ModelConfig, A extends ActionName<C>> =
  A extends ActionName<C>
    ? ResourceOwner<C, ActionResourceName<C, A>> extends true
      ? Scope
      : Exclude<Scope, "self">
    : Scope;

export type RoleTableInput<
  C extends ModelConfig,
  T extends Record<string, Partial<Record<ActionName<C>, Scope>>>,
> = T & {
  readonly [Role in keyof T]: {
    readonly [Action in keyof T[Role] & string]: Action extends ActionName<C>
      ? ScopeForAction<C, Action>
      : never;
  };
};

export type RoleTable = Readonly<
  Record<string, Readonly<Record<string, Scope>>>
>;

export type WriteAction<C extends ModelConfig> = {
  [A in ActionName<C>]: ActionKindFor<C, A> extends "write"
    ? ActionContextFor<C, A> extends undefined
      ? A
      : never
    : never;
}[ActionName<C>];

export type ReadActionFor<C extends ModelConfig, R extends ResourceName<C>> =
  ResourceDefFor<C, R> extends { readonly read: infer A extends string }
    ? A
    : never;

export type ReadAction<C extends ModelConfig> = {
  [R in ResourceName<C>]: ReadActionFor<C, R> & ActionName<C>;
}[ResourceName<C>];

export type WriteOrCreateAction<C extends ModelConfig> = {
  [A in ActionName<C>]: ActionKindFor<C, A> extends "write" | "create"
    ? A
    : never;
}[ActionName<C>];

export type ContextAction<C extends ModelConfig> = {
  [A in ActionName<C>]: ActionContextFor<C, A> extends undefined ? never : A;
}[ActionName<C>];

export type NoContextAction<C extends ModelConfig> = {
  [A in ActionName<C>]: ActionContextFor<C, A> extends undefined ? A : never;
}[ActionName<C>];

export interface ForbidBuilder {
  named: (name: string) => NamedForbidBuilder;
}

export interface NamedForbidBuilder {
  when: (condition: ConditionInput) => Forbid;
}

export interface PolicyBuilders<C extends ModelConfig> {
  forbid: (...actions: [ActionName<C>, ...ActionName<C>[]]) => ForbidBuilder;
  resource: (field: FactName<C>) => OperandBuilder;
  subject: (field: SubjectField<C>) => OperandBuilder;
  context: (field: ContextField<C, ActionName<C>>) => OperandBuilder;
}

export interface Policy<
  C extends ModelConfig,
  T extends Record<string, Partial<Record<ActionName<C>, Scope>>>,
> {
  readonly roles: RoleTableInput<C, T>;
  readonly forbids?: readonly Forbid[];
}

export interface AccessModel<C extends ModelConfig = ModelConfig> {
  readonly config: C;
  readonly resources: ModelResources<C>;
  readonly actions: ModelActions<C>;
  readonly ceiling: string;
  readonly locked: HashSet.HashSet<string>;
  readonly roles: RoleTable;
  readonly forbids: readonly Forbid[];
  readonly hierarchies: HierarchyKinds;
  readonly validKindEdge: (
    hierarchy: string,
    parent: string,
    child: string
  ) => boolean;
  compileGrants: (
    seats: readonly Seat[],
    overrides: readonly Override[],
    now: DateTime.Utc,
    subject?: Subject,
    delegation?: Delegation
  ) => CompiledGrants;
  decide: <A extends ActionName<C>>(
    grants: Grants,
    input: DecideInput<C, A>
  ) => Decision;
  can: <A extends ActionName<C>>(
    grants: Grants,
    action: A,
    resource: ResourceValue,
    context?: ActionContextFor<C, A>
  ) => boolean;
  canWithContext: <A extends ActionName<C>>(
    grants: Grants,
    input: DecideInput<C, A>
  ) => boolean;
  scopeFilter: <A extends NoContextAction<C>>(
    grants: Grants,
    action: A
  ) => ScopeFilter<C, A>;
  check: (
    grants: Grants,
    items: readonly {
      readonly action: ActionName<C>;
      readonly resource: ResourceValue;
      readonly context?: ConditionValue;
    }[]
  ) => readonly Decision[];
  secondPass: <A extends ActionName<C>>(
    grants: Grants,
    input: DecideInput<C, A>
  ) => Decision;
  readActionFor: (resource: string) => ActionName<C> | undefined;
}

export type AnyAccessModel = AccessModel;

const readAction = <C extends ModelConfig>(
  config: C,
  resource: string
): ActionName<C> | undefined => {
  const read = Option.map(
    Record.get(config.resources, resource),
    (entry) => entry.read
  );

  return Option.getOrUndefined(
    read.pipe(
      Option.flatMap((readActionName) =>
        Option.fromUndefinedOr(
          Option.getOrUndefined(
            Arr.findFirst(
              Record.keys(config.actions),
              (name): name is ActionName<C> => name === readActionName
            )
          )
        )
      )
    )
  );
};

const normalizeRoles = <C extends ModelConfig>(
  config: C,
  table: Readonly<Record<string, Partial<Record<ActionName<C>, Scope>>>>
): RoleTable => {
  const actionNames = Arr.filter(
    Record.keys(config.actions),
    (action): action is ActionName<C> => Record.has(config.actions, action)
  );

  const normalizeRow = Record.map(
    (
      row: Partial<Record<ActionName<C>, Scope>>
    ): Readonly<Record<string, Scope>> =>
      Record.fromEntries(
        Arr.map(actionNames, (action): readonly [string, Scope] => [
          action,
          row[action] ?? "none",
        ])
      )
  );

  return normalizeRow(table);
};

const builders = <C extends ModelConfig>(): PolicyBuilders<C> => ({
  context: (field) => contextOperand(field),
  forbid: (...actions) => ({
    named: (name) => ({
      when: (conditionInput) => ({
        actions,
        condition: toCondition(conditionInput),
        name,
      }),
    }),
  }),
  resource: (field) => resourceOperand(field),
  subject: (field) => subjectOperand(field),
});

export const model = <
  const C extends ModelConfig,
  const T extends Record<string, Partial<Record<ActionName<C>, Scope>>>,
>(
  config: C,
  policy: (builder: PolicyBuilders<C>) => Policy<C, T>
): AccessModel<C> => {
  const { forbids = [], roles: table } = policy(builders<C>());
  const roles = normalizeRoles(config, table);

  const self: AccessModel<C> = {
    actions: config.actions,
    can: (grants, action, resource, context) =>
      canDecision(self, grants, action, resource, context),
    canWithContext: (grants, input) => decideWith(self, grants, input).allowed,
    ceiling: config.ceiling,
    check: (grants, items) => checkDecisions(self, grants, items),
    compileGrants: (seats, overrides, now, subject, delegation) =>
      compileGrants(self, roles, seats, overrides, now, subject, delegation),
    config,
    decide: (grants, input) => decideWith(self, grants, input),
    forbids,
    hierarchies: config.hierarchies ?? {},
    locked: HashSet.fromIterable(config.locked ?? []),
    readActionFor: (resource) => readAction(config, resource),
    resources: config.resources,
    roles,
    scopeFilter: (grants, action) => filterGrants(self, grants, action),
    secondPass: (grants, input) => secondPassDecision(self, grants, input),
    validKindEdge: (hierarchy, parent, child) =>
      validKindEdge(config.hierarchies ?? {}, hierarchy, parent, child),
  };

  return self;
};

export const Access = {
  model,
} as const;

export { canDecision as can } from "./decide.ts";

export { decide } from "./decide.ts";

export { formatTrace } from "./decide.ts";

export { secondPassDecision as secondPassDecisionForModel } from "./decide.ts";

export type { SubjectValue } from "./decide.ts";
