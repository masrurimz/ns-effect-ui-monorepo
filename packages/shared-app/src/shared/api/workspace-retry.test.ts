import { assert, describe, it } from "@effect/vitest";

import { currentTenantIdFor } from "./workspace-retry.ts";

const member = {
  name: "Member workspace",
  roleKey: "member",
  tenantId: "tenant-member",
};

const chair = {
  name: "Chair workspace",
  roleKey: "chair",
  tenantId: "tenant-chair",
};

const other = {
  name: "Other workspace",
  roleKey: "member",
  tenantId: "tenant-other",
};

describe("currentTenantIdFor", () => {
  it("keeps a stored workspace the user still belongs to", () => {
    assert.strictEqual(
      currentTenantIdFor([member, chair], "tenant-member"),
      "tenant-member"
    );
  });

  it("picks the chair workspace with several workspaces and none stored", () => {
    assert.strictEqual(
      currentTenantIdFor([member, chair], undefined),
      "tenant-chair"
    );
  });

  it("picks the first workspace when none is chaired", () => {
    assert.strictEqual(
      currentTenantIdFor([member, other], undefined),
      "tenant-member"
    );
  });

  it("picks the only workspace", () => {
    assert.strictEqual(
      currentTenantIdFor([member], undefined),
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
  });

  it("returns null with no workspaces", () => {
    assert.strictEqual(currentTenantIdFor([], undefined), null);
    assert.strictEqual(currentTenantIdFor([], "tenant-gone"), null);
  });
});
