import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";

import { ForbidSchema } from "./condition.ts";
import type { Forbid } from "./condition.ts";
import { GrantSchema } from "./grants.ts";
import type { Grant, Grants } from "./grants.ts";
import type { ActionName, ModelConfig } from "./model.ts";
import { isWithin, rootOf, subjectUserId } from "./scope.ts";

export const ScopeFilterSchema = Schema.Struct({
  action: Schema.String,
  forbids: Schema.Array(ForbidSchema),
  grants: Schema.Array(GrantSchema),
  ids: Schema.optional(Schema.Array(Schema.String)),
  subjectId: Schema.String,
});

export type ScopeFilter<
  C extends ModelConfig = ModelConfig,
  A extends ActionName<C> = ActionName<C>,
> = Omit<typeof ScopeFilterSchema.Type, "action" | "ids"> & {
  readonly action: A;
  readonly ids?: readonly string[];
};

const coversGrant = (outer: Grant, inner: Grant): boolean => {
  if (outer.anchor.hierarchy !== inner.anchor.hierarchy) {
    return false;
  }

  if (outer.scope === "none") {
    return false;
  }

  if (outer.scope === "tree") {
    return rootOf(outer.anchor.path) === rootOf(inner.anchor.path);
  }

  if (outer.scope === "subtree") {
    return isWithin(outer.anchor.path, inner.anchor.path);
  }

  if (outer.scope === "own_org") {
    return (
      (inner.scope === "self" || inner.scope === "own_org") &&
      outer.anchor.path === inner.anchor.path
    );
  }

  return inner.scope === "self" && outer.anchor.path === inner.anchor.path;
};

const dropCoveredGrants = (grants: readonly Grant[]): readonly Grant[] =>
  Arr.filter(
    grants,
    (grant, index) =>
      !Arr.some(
        grants,
        (other, otherIndex) =>
          otherIndex !== index &&
          coversGrant(other, grant) &&
          (!coversGrant(grant, other) || otherIndex < index)
      )
  );

export const filterGrants = <C extends ModelConfig, A extends ActionName<C>>(
  model: {
    readonly forbids: readonly Forbid[];
  },
  grants: Grants,
  action: A,
  ids?: readonly string[]
): ScopeFilter<C, A> => {
  const matching = Arr.filter(
    grants.grants,
    (grant) => grant.action === action
  );

  const filter: ScopeFilter<C, A> = {
    action,
    forbids: Arr.filter(model.forbids, (forbid) =>
      forbid.actions.includes(action)
    ),
    grants: dropCoveredGrants(matching),
    subjectId: subjectUserId(grants.subject),
  };

  return ids === undefined ? filter : { ...filter, ids };
};
