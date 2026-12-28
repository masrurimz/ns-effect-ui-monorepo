import { expect, it } from "@effect/vitest";

import { cn } from "./cn.ts";

it.each([
  ["rounded-lg", "rounded-modal"],
  ["rounded-sheet", "rounded-full"],
  ["shadow-float", "shadow-sm"],
  ["duration-150", "duration-slow"],
])("lets %s give way to a later %s", (earlier, later) => {
  expect(cn(earlier, later)).toBe(later);
});
