import { describe, expect, it } from "@effect/vitest";
import { defaultPlace } from "@ns-effect-ui/domain";

describe("defaultPlace", () => {
  it("a root member who is also a project chair goes to the root", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root.east", orgId: "east", roleKey: "chair" },
        { ledgerPath: "root", orgId: "root", roleKey: "member" },
      ])
    ).toBe("root");
  });

  it("a person seated only in a project goes there", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root.west", orgId: "west", roleKey: "member" },
      ])
    ).toBe("west");
  });

  it("two seats at equal depth take the stronger role", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root.east", orgId: "east", roleKey: "member" },
        { ledgerPath: "root.west", orgId: "west", roleKey: "chair" },
      ])
    ).toBe("west");
  });

  it("no seats means no default place", () => {
    expect(defaultPlace([])).toBeNull();
  });
});
