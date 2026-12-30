import { expect, it } from "@effect/vitest";

import { hueClassFor } from "./hue.ts";

it("gives the app workspace the app colour", () => {
  expect(hueClassFor("")).toBe("hue-violet");
});

it("hashes other workspaces over the remaining hues, deterministically", () => {
  const pool = ["hue-blue", "hue-honey", "hue-indigo", "hue-plum", "hue-slate"];

  for (const id of ["ws-1", "ws-2", "studio-ruang", "events-2026"]) {
    expect(pool).toContain(hueClassFor(id));
    expect(hueClassFor(id)).toBe(hueClassFor(id));
  }
});
