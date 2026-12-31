import type { InvitePlace } from "@ns-effect-ui/contracts";
import { assignActionForRole } from "@ns-effect-ui/domain";
import type { Grants, ResourceValue } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";

import { evaluate } from "./access-decision.ts";

export const mayInviteTo = (grants: Grants, place: ResourceValue): boolean =>
  evaluate(grants, "org.invite", place).allowed;

export const assignableRolesAt = (
  grants: Grants,
  place: ResourceValue
): readonly string[] =>
  Arr.filter(["chair", "officer", "member"], (roleKey) => {
    const action = assignActionForRole(roleKey);

    return (
      action !== null &&
      evaluate(grants, action, place, { targetUserId: "pending-invite" })
        .allowed
    );
  });

export const invitePlacesFor = (input: {
  readonly defaultOrgId: string | null;
  readonly facts: readonly ResourceValue[];
  readonly grants: Grants;
  readonly open: readonly { readonly name: string; readonly orgId: string }[];
}): readonly InvitePlace[] => {
  const places = Arr.flatMap(input.open, ({ name, orgId }) =>
    Arr.map(
      Arr.filter(
        input.facts,
        (fact) => fact.id === orgId && mayInviteTo(input.grants, fact)
      ),
      (fact) => ({
        assignableRoles: assignableRolesAt(input.grants, fact),
        name,
        orgId,
      })
    )
  );

  const isDefault = (place: InvitePlace) => place.orgId === input.defaultOrgId;

  return [
    ...Arr.filter(places, isDefault),
    ...Arr.filter(places, (place) => !isDefault(place)),
  ];
};
