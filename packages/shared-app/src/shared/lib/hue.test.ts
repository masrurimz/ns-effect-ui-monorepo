import { describe, expect, it } from "@effect/vitest";

import { hueClassFor } from "./hue.ts";

const tenants = [
  "tenant-a",
  "tenant-b",
  "tenant-c",
  "tenant-d",
  "tenant-e",
  "tenant-f",
  "tenant-g",
  "tenant-h",
];

describe("hueClassFor", () => {
  it("keeps a person's own workspace in the app colour", () => {
    for (const tenantId of tenants) {
      expect(hueClassFor({ roleKey: "chair", tenantId })).toBe("hue-indigo");
    }
  });

  it("gives someone else's workspace another colour that stays with it", () => {
    for (const tenantId of tenants) {
      const hue = hueClassFor({ roleKey: "member", tenantId });

      expect(hue).not.toBe("hue-indigo");

      expect(hueClassFor({ roleKey: "officer", tenantId })).toBe(hue);
    }
  });

  it("shows the app colour until the role is known", () => {
    for (const tenantId of tenants) {
      expect(hueClassFor({ roleKey: null, tenantId })).toBe("hue-indigo");
    }

    expect(hueClassFor({ roleKey: null, tenantId: null })).toBe("hue-indigo");
  });
});
