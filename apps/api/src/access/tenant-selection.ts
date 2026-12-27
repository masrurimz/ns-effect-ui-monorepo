import type { TenantMember } from "@ns-effect-ui/db";
import { TenantSelectionRequired } from "@ns-effect-ui/domain";
import { Effect } from "effect";
import * as Arr from "effect/Array";

export { TenantSelectionRequired } from "@ns-effect-ui/domain";

export const selectTenant = (
  members: readonly TenantMember[],
  requestedTenant: string | undefined
): Effect.Effect<string, TenantSelectionRequired> => {
  const tenants = new Set(Arr.map(members, (member) => member.tenantId));

  if (requestedTenant !== undefined) {
    return tenants.has(requestedTenant)
      ? Effect.succeed(requestedTenant)
      : Effect.fail(new TenantSelectionRequired());
  }

  if (tenants.size > 1) {
    return Effect.fail(new TenantSelectionRequired());
  }

  const [tenantId] = tenants;

  return tenantId === undefined
    ? Effect.fail(new TenantSelectionRequired())
    : Effect.succeed(tenantId);
};
