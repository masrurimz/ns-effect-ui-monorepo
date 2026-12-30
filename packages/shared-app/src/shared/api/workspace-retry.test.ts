import { assert, describe, it } from "@effect/vitest";
import type { WorkspaceSummary } from "@ns-effect-ui/domain";

import { currentTenantIdFor } from "./workspace-retry.ts";

const member: WorkspaceSummary = {
  hue: null,
  name: "Member workspace",
  roleKey: "member",
  tenantId: "tenant-member",
};

const chair: WorkspaceSummary = {
  hue: null,
  name: "Chair workspace",
  roleKey: "chair",
  tenantId: "tenant-chair",
};

describe("currentTenantIdFor", () => {
  it("keeps a stored workspace the user still belongs to", () => {
    assert.strictEqual(
      currentTenantIdFor([member, chair], "tenant-member"),
      "tenant-member"
    );
  });

  it("replaces a stored workspace the user no longer belongs to", () => {
    assert.strictEqual(
      currentTenantIdFor([member, chair], "tenant-gone"),
      "tenant-chair"
    );
    assert.strictEqual(
      currentTenantIdFor([member], "tenant-gone"),
      "tenant-member"
    );
    assert.strictEqual(currentTenantIdFor([], "tenant-gone"), null);
  });
});
