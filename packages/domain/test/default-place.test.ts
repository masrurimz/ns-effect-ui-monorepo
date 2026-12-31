import { describe, expect, it } from "@effect/vitest";
import { defaultPlace } from "@ns-effect-ui/domain";

describe("defaultPlace", () => {
  it("a root member who is also a project chair goes to the root", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root.east", orgId: "east", roleKey: "chair" },
        { ledgerPath: "root", orgId: "root", roleKey: "member" },
      ])?.orgId
    ).toBe("root");
  });

  it("a person seated only in a project goes there", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root.west", orgId: "west", roleKey: "member" },
      ])?.orgId
    ).toBe("west");
  });

  it("two seats at equal depth take the stronger role", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root.east", orgId: "east", roleKey: "member" },
        { ledgerPath: "root.west", orgId: "west", roleKey: "chair" },
      ])?.orgId
    ).toBe("west");
  });

  it("two roles in one place take the stronger role", () => {
    expect(
      defaultPlace([
        { ledgerPath: "root", orgId: "root", roleKey: "member" },
        { ledgerPath: "root", orgId: "root", roleKey: "officer" },
      ])?.roleKey
    ).toBe("officer");
  });

  it("a place outside the ledger comes last", () => {
    expect(
      defaultPlace([
        { ledgerPath: null, orgId: "loose", roleKey: "chair" },
        { ledgerPath: "root.west", orgId: "west", roleKey: "member" },
      ])?.orgId
    ).toBe("west");
  });

  it("no seats means no default place", () => {
    expect(defaultPlace([])).toBeNull();
  });
});
