import { expect, it } from "@effect/vitest";

import { cn } from "./cn.ts";

it.each([
  ["rounded-lg", "rounded-modal"],
  ["rounded-sheet", "rounded-full"],
  ["rounded-xl", "rounded-panel"],
  ["shadow-float", "shadow-sm"],
  ["duration-150", "duration-slow"],
  ["text-title", "text-body"],
  ["text-caption", "text-detail"],
])("lets %s give way to a later %s", (earlier, later) => {
  expect(cn(earlier, later)).toBe(later);
});

it.each([
  ["text-title", "text-muted-foreground"],
  ["text-muted-foreground", "text-caption"],
  ["text-body", "text-foreground"],
])("keeps a type size next to a text colour: %s and %s", (size, color) => {
  const actual = cn(size, color);
  expect(actual).toContain(size);
  expect(actual).toContain(color);
});
