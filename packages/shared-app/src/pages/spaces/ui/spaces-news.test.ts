import { expect, it } from "@effect/vitest";
import type { WorkspaceSummary } from "@ns-effect-ui/domain";

import { spacesNews } from "./spaces-news.ts";

const workspace = (tenantId: string): WorkspaceSummary => ({
  hue: null,
  name: tenantId,
  roleKey: "member",
  tenantId,
});

it("is null while loading and when the empty state says it", () => {
  expect(spacesNews(null)).toBeNull();
  expect(spacesNews([])).toBeNull();
});

it("says one and many workspaces", () => {
  expect(spacesNews([workspace("one")])).toEqual({
    strong: "1 workspace",
    text: "to work in",
  });
  expect(spacesNews([workspace("a"), workspace("b")])).toEqual({
    strong: "2 workspaces",
    text: "to work in",
  });
});
