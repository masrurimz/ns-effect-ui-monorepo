import { Match, Result } from "effect";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { FactsSchema, evaluateCondition } from "./condition.ts";
import type { ConditionValue } from "./condition.ts";
import type { Grant, Grants } from "./grants.ts";
import type {
  AccessModel,
  ActionContextFor,
  ActionName,
  ModelConfig,
} from "./model.ts";
import {
  HierarchyNameSchema,
  PlacementSchema,
  isWithin,
  rootOf,
  subjectUserId,
} from "./scope.ts";
import type { Placement, Subject } from "./scope.ts";

export const ResourceValueSchema = Schema.Struct({
  facts: Schema.optional(FactsSchema),
  hierarchy: Schema.optional(HierarchyNameSchema),
  id: Schema.String,
  ownerId: Schema.optional(Schema.String),
  placements: Schema.Array(PlacementSchema),
  type: Schema.String,
});

export type ResourceValue = typeof ResourceValueSchema.Type;

export { SubjectSchema as SubjectValueSchema } from "./scope.ts";

export type SubjectValue = Subject;

export type DecideInput<C extends ModelConfig, A extends ActionName<C>> = {
  readonly subject: SubjectValue;
  readonly action: A;
  readonly resource: ResourceValue;
} & (ActionContextFor<C, A> extends undefined
  ? { readonly context?: undefined }
  : { readonly context: ActionContextFor<C, A> });

export const DeniedReasonSchema = Schema.Union([
  Schema.Literal("no_grant"),
  Schema.Literal("missing_context"),
  Schema.TemplateLiteral(["forbid:", Schema.String]),
]);

export const AllowedSchema = Schema.TaggedStruct("Allowed", {
  allowed: Schema.Literal(true),
  decision: Schema.Literal(true),
  reasons: Schema.Array(Schema.String),
});

export type Allowed = typeof AllowedSchema.Type;

export const DeniedSchema = Schema.TaggedStruct("Denied", {
  allowed: Schema.Literal(false),
  decision: Schema.Literal(false),
  reasons: Schema.Array(DeniedReasonSchema),
});

export type Denied = typeof DeniedSchema.Type;

export const DecisionSchema = Schema.Union([AllowedSchema, DeniedSchema]);

export type Decision = typeof DecisionSchema.Type;

const deny = (reasons: Denied["reasons"]): Decision =>
  DeniedSchema.make({ allowed: false, decision: false, reasons });

const allow = (grant: {
  readonly seatId: string;
  readonly source: string;
}): Decision =>
  AllowedSchema.make({
    allowed: true,
    decision: true,
    reasons: [`grant:${grant.seatId}:${grant.source}`],
  });

const conditionFacts = (resource: ResourceValue) => ({
  id: resource.id,
  ownerId: resource.ownerId,
  placements: resource.placements,
  type: resource.type,
  ...resource.facts,
});

const grantCoversPlacement = (
  grant: Grant,
  subject: Subject,
  placement: Placement,
  resource: ResourceValue
): boolean => {
  if (grant.scope === "none") {
    return false;
  }

  if (grant.anchor.hierarchy !== placement.hierarchy) {
    return false;
  }

  if (grant.scope === "self") {
    return (
      placement.path === grant.anchor.path &&
      resource.ownerId === subjectUserId(subject)
    );
  }

  if (grant.scope === "own_org") {
    return placement.path === grant.anchor.path;
  }

  if (grant.scope === "subtree") {
    return isWithin(grant.anchor.path, placement.path);
  }

  return rootOf(placement.path) === rootOf(grant.anchor.path);
};

const grantsCover = (
  grants: readonly Grant[],
  subject: Subject,
  action: string,
  allHierarchies: boolean,
  resource: ResourceValue,
  hierarchy: string | undefined
): Grant | undefined => {
  const matching = Arr.filter(grants, (grant) => grant.action === action);

  if (allHierarchies) {
    if (resource.placements.length === 0) {
      return undefined;
    }

    const covering = Arr.map(resource.placements, (placement) =>
      Option.getOrUndefined(
        Arr.findFirst(matching, (grant) =>
          grantCoversPlacement(grant, subject, placement, resource)
        )
      )
    );

    return Arr.every(covering, (grant) => grant !== undefined)
      ? Option.getOrUndefined(
          Arr.findFirst(covering, (grant) => grant !== undefined)
        )
      : undefined;
  }

  const placement =
    hierarchy === undefined
      ? undefined
      : Option.getOrUndefined(
          Arr.findFirst(
            resource.placements,
            (candidate) => candidate.hierarchy === hierarchy
          )
        );

  if (placement === undefined) {
    return undefined;
  }

  return Option.getOrUndefined(
    Arr.findFirst(matching, (grant) =>
      grantCoversPlacement(grant, subject, placement, resource)
    )
  );
};

const selectedHierarchy = (
  actionHierarchy: string,
  resource: ResourceValue
): string | undefined =>
  actionHierarchy === "ref" ? resource.hierarchy : actionHierarchy;

const findActionDef = <C extends ModelConfig>(
  model: AccessModel<C>,
  action: ActionName<C>
) => model.config.actions[action];

const decideInternal = <C extends ModelConfig>(
  model: AccessModel<C>,
  grants: Grants,
  subject: SubjectValue,
  action: ActionName<C>,
  resource: ResourceValue,
  context: ConditionValue | undefined
): Decision => {
  const actionDef = findActionDef(model, action);

  if (actionDef === undefined) {
    return deny(["no_grant"]);
  }

  if (resource.type !== actionDef.on) {
    return deny(["no_grant"]);
  }

  if (
    grants.subject.id !== subject.id ||
    grants.subject.type !== subject.type
  ) {
    return deny(["no_grant"]);
  }

  let contextValue = context;
  const contextSchema = actionDef.context;

  if (contextSchema !== undefined) {
    if (context === undefined) {
      return deny(["missing_context"]);
    }

    const decoded = Result.try(() => Schema.decodeSync(contextSchema)(context));

    if (Result.isFailure(decoded)) {
      return deny(["missing_context"]);
    }

    contextValue = decoded.success;
  }

  const conditionSubject = { id: subjectUserId(subject) };

  const matchingForbids = Arr.filter(
    model.forbids,
    (forbid) =>
      forbid.actions.includes(action) &&
      evaluateCondition(forbid.condition, {
        context: contextValue,
        resource: conditionFacts(resource),
        subject: conditionSubject,
      })
  );

  if (matchingForbids.length > 0) {
    return deny(
      Arr.map(
        matchingForbids,
        (forbid): Denied["reasons"][number] => `forbid:${forbid.name}`
      )
    );
  }

  const grant = grantsCover(
    grants.grants,
    subject,
    action,
    actionDef.allHierarchies === true,
    resource,
    selectedHierarchy(actionDef.hierarchy, resource)
  );

  if (grant === undefined) {
    return deny(["no_grant"]);
  }

  return allow(grant);
};

export const decide = <C extends ModelConfig, A extends ActionName<C>>(
  model: AccessModel<C>,
  grants: Grants,
  input: DecideInput<C, A>
): Decision =>
  decideInternal(
    model,
    grants,
    input.subject,
    input.action,
    input.resource,
    "context" in input ? input.context : undefined
  );

export const canDecision = <C extends ModelConfig, A extends ActionName<C>>(
  model: AccessModel<C>,
  grants: Grants,
  action: A,
  resource: ResourceValue,
  context?: ActionContextFor<C, A>
): boolean =>
  decideInternal(model, grants, grants.subject, action, resource, context)
    .allowed;

export const checkDecisions = <C extends ModelConfig>(
  model: AccessModel<C>,
  grants: Grants,
  items: readonly {
    readonly action: ActionName<C>;
    readonly resource: ResourceValue;
    readonly context?: ConditionValue;
  }[]
): readonly Decision[] =>
  Arr.map(items, (item) =>
    decideInternal(
      model,
      grants,
      grants.subject,
      item.action,
      item.resource,
      item.context
    )
  );

export const secondPassDecision = <
  C extends ModelConfig,
  A extends ActionName<C>,
>(
  model: AccessModel<C>,
  grants: Grants,
  input: DecideInput<C, A>
): Decision => {
  const readAction = model.readActionFor(input.resource.type);

  if (readAction === undefined) {
    return deny(["no_grant"]);
  }

  return decideInternal(
    model,
    grants,
    input.subject,
    readAction,
    input.resource,
    "context" in input ? input.context : undefined
  );
};

export const formatTrace = (decision: Decision): string =>
  Match.valueTags(decision, {
    Allowed: (result) => `allow ${Arr.join(result.reasons, " ")}`,
    Denied: (result) => `deny ${Arr.join(result.reasons, " ")}`,
  });
